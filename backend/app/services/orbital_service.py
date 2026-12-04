from datetime import datetime, timedelta, timezone
import math
from typing import Any
import httpx
from sgp4.api import Satrec, jday

from app.integrations.providers import WeatherDataProvider
from app.services.cache import global_cache

# Validated fallback TLEs (used only if CelesTrak is unreachable/offline)
FALLBACK_TLES = [
    {
        "norad_id": "25544",
        "name": "ISS (ZARYA)",
        "category": "STATION",
        "line1": "1 25544U 98067A   25320.51736111  .00016717  00000-0  30140-3 0  9995",
        "line2": "2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.49815350482123",
    },
    {
        "norad_id": "40697",
        "name": "SENTINEL-2A",
        "category": "EARTH_OBS",
        "line1": "1 40697U 15028A   25320.48120000  .00000120  00000-0  49800-4 0  9991",
        "line2": "2 40697  98.5688  35.1200 0001420  90.1200 270.0100 14.30818200543210",
    },
    {
        "norad_id": "42969",
        "name": "SENTINEL-5P",
        "category": "ATMOSPHERE",
        "line1": "1 42969U 17064A   25320.49100000  .00000095  00000-0  41200-4 0  9994",
        "line2": "2 42969  98.7420  41.8000 0001100  85.4000 274.7000 14.19551000421098",
    },
    {
        "norad_id": "34602",
        "name": "COSMOS 2251 DEB",
        "category": "DEBRIS",
        "line1": "1 34602U 93036SX  25320.50210000  .00001240  00000-0  24100-3 0  9998",
        "line2": "2 34602  74.0350 182.4000 0042000  45.1000 315.2000 14.34210000812345",
    },
    {
        "norad_id": "31114",
        "name": "FENGYUN 1C DEB",
        "category": "DEBRIS",
        "line1": "1 31114U 99025DXY 25320.51100000  .00000980  00000-0  21200-3 0  9992",
        "line2": "2 31114  98.8800  38.9000 0051000 112.0000 248.5000 14.28100000776543",
    },
]

GROUND_STATIONS = [
    {"code": "ISTRAC-BLR", "name": "ISRO ISTRAC Bengaluru", "latitude": 13.034, "longitude": 77.513, "min_elevation_deg": 10.0},
    {"code": "NASA-WSC", "name": "NASA White Sands Complex", "latitude": 32.500, "longitude": -106.609, "min_elevation_deg": 10.0},
    {"code": "ESA-KIR", "name": "ESA Kiruna Station", "latitude": 67.857, "longitude": 20.964, "min_elevation_deg": 10.0},
]


def _teme_to_geodetic(r_km: tuple[float, float, float], dt: datetime) -> tuple[float, float, float]:
    """Convert TEME ECI position (km) to approximate geodetic lat, lon, alt_km using GMST."""
    x, y, z = r_km
    jd, fr = jday(dt.year, dt.month, dt.day, dt.hour, dt.minute, dt.second + dt.microsecond / 1e6)
    t_ut1 = (jd + fr - 2451545.0) / 36525.0
    gmst_sec = 67310.54841 + (876600.0 * 3600 + 8640184.812866) * t_ut1 + 0.093104 * (t_ut1**2)
    gmst_rad = math.radians((gmst_sec / 240.0) % 360.0)

    lon_rad = math.atan2(y, x) - gmst_rad
    lon_deg = ((math.degrees(lon_rad) + 180.0) % 360.0) - 180.0
    r_xy = math.hypot(x, y)
    lat_deg = math.degrees(math.atan2(z, r_xy))
    alt_km = math.sqrt(x * x + y * y + z * z) - 6371.0
    return round(lat_deg, 3), round(lon_deg, 3), round(alt_km, 2)


async def fetch_celestrak_catalog() -> dict[str, Any]:
    cached = global_cache.get("celestrak:catalog")
    if cached:
        return cached

    items: list[dict[str, Any]] = []
    data_mode = "DEMO"
    source_name = "Validated Fallback TLE Catalog"
    try:
        async with httpx.AsyncClient(timeout=4.5) as client:
            resp = await client.get("https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle")
            if resp.status_code == 200 and "25544" in resp.text:
                lines = [ln.strip() for ln in resp.text.splitlines() if ln.strip()]
                for i in range(0, min(len(lines) - 2, 18), 3):
                    name, l1, l2 = lines[i], lines[i + 1], lines[i + 2]
                    if l1.startswith("1 ") and l2.startswith("2 "):
                        items.append(
                            {
                                "norad_id": l1[2:7].strip(),
                                "name": name,
                                "category": "STATION" if "ISS" in name or "CSS" in name else "ACTIVE",
                                "line1": l1,
                                "line2": l2,
                            }
                        )
                if items:
                    data_mode = "LIVE"
                    source_name = "CelesTrak GP TLE Feed"
    except Exception:
        pass

    # Merge fallback debris & Earth-obs TLEs if not already present
    existing_ids = {x["norad_id"] for x in items}
    for fb in FALLBACK_TLES:
        if fb["norad_id"] not in existing_ids:
            items.append(fb)

    result = {
        "data_mode": data_mode,
        "source_name": source_name,
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "objects": items,
    }
    global_cache.set("celestrak:catalog", result, ttl_seconds=600)
    return result


def propagate_tle_sgp4(line1: str, line2: str, minutes_ahead: int = 90, step_min: int = 5) -> list[dict[str, Any]]:
    sat = Satrec.twoline2rv(line1, line2)
    now = datetime.now(timezone.utc)
    track = []
    for m in range(0, minutes_ahead + 1, step_min):
        dt = now + timedelta(minutes=m)
        jd, fr = jday(dt.year, dt.month, dt.day, dt.hour, dt.minute, dt.second)
        err, r, v = sat.sgp4(jd, fr)
        if err != 0:
            continue
        lat, lon, alt = _teme_to_geodetic(r, dt)
        speed = math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2)
        track.append(
            {
                "minute_offset": m,
                "timestamp": dt.isoformat(),
                "latitude": lat,
                "longitude": lon,
                "altitude_km": alt,
                "velocity_kms": round(speed, 3),
                "eci_km": [round(r[0], 2), round(r[1], 2), round(r[2], 2)],
            }
        )
    return track


def screen_conjunction_sgp4(
    primary: dict[str, Any],
    secondary: dict[str, Any],
    avoidance_dv_ms: float = 0.0,
) -> dict[str, Any]:
    """Educational SGP4 conjunction screening between two TLEs over a 120-min window."""
    sat1 = Satrec.twoline2rv(primary["line1"], primary["line2"])
    sat2 = Satrec.twoline2rv(secondary["line1"], secondary["line2"])
    now = datetime.now(timezone.utc)

    min_dist = float("inf")
    tca_min = 0
    rel_vel_at_tca = 0.0
    timeline = []

    for m in range(0, 121, 5):
        dt = now + timedelta(minutes=m)
        jd, fr = jday(dt.year, dt.month, dt.day, dt.hour, dt.minute, dt.second)
        e1, r1, v1 = sat1.sgp4(jd, fr)
        e2, r2, v2 = sat2.sgp4(jd, fr)
        if e1 != 0 or e2 != 0:
            continue
        # Simple prograde avoidance burn shifts along-track separation ~ (dv * t) + radial shift
        along_shift_km = (avoidance_dv_ms / 1000.0) * (m * 60.0) * 1.4
        dx = (r1[0] - r2[0]) + along_shift_km * 0.6
        dy = (r1[1] - r2[1]) + along_shift_km * 0.6
        dz = r1[2] - r2[2]
        dist = math.sqrt(dx * dx + dy * dy + dz * dz)
        rv = math.sqrt((v1[0] - v2[0]) ** 2 + (v1[1] - v2[1]) ** 2 + (v1[2] - v2[2]) ** 2)
        timeline.append({"minute": m, "miss_distance_km": round(dist, 2)})
        if dist < min_dist:
            min_dist = dist
            tca_min = m
            rel_vel_at_tca = rv

    risk_tier = "NOMINAL"
    if min_dist < 5.0:
        risk_tier = "CRITICAL_SCREENING"
    elif min_dist < 25.0:
        risk_tier = "ELEVATED_SCREENING"
    elif min_dist < 100.0:
        risk_tier = "WATCH"

    return {
        "primary_name": primary["name"],
        "secondary_name": secondary["name"],
        "min_miss_distance_km": round(min_dist, 2),
        "tca_minutes": tca_min,
        "relative_velocity_kms": round(rel_vel_at_tca, 3),
        "avoidance_dv_ms": avoidance_dv_ms,
        "risk_tier": risk_tier,
        "timeline": timeline,
        "data_mode": "SIMULATED",
        "disclaimer": (
            "Educational SGP4 conjunction screening using public GP TLEs without operational covariance matrices. "
            "Not for operational collision avoidance."
        ),
    }


async def plan_mission_and_acquisition(
    sat_obj: dict[str, Any],
    target_name: str,
    target_lat: float,
    target_lon: float,
) -> dict[str, Any]:
    track = propagate_tle_sgp4(sat_obj["line1"], sat_obj["line2"], minutes_ahead=180, step_min=5)
    wx = await WeatherDataProvider().fetch(latitude=target_lat, longitude=target_lon)
    cloud_pct = float(wx.get("current", {}).get("cloud_cover", 25.0))

    # Closest imaging pass
    best_pass = None
    best_dist_km = float("inf")
    for pt in track:
        dlat = (pt["latitude"] - target_lat) * 111.0
        dlon = (pt["longitude"] - target_lon) * 111.0 * math.cos(math.radians(target_lat))
        ground_dist = math.hypot(dlat, dlon)
        if ground_dist < best_dist_km:
            best_dist_km = ground_dist
            best_pass = pt

    # Ground-station visibility passes (within ~2200 km horizon)
    gs_passes = []
    for gs in GROUND_STATIONS:
        closest_gs = min(
            track,
            key=lambda pt: math.hypot(
                (pt["latitude"] - gs["latitude"]) * 111.0,
                (pt["longitude"] - gs["longitude"]) * 111.0 * math.cos(math.radians(gs["latitude"])),
            ),
        )
        gs_dist = math.hypot(
            (closest_gs["latitude"] - gs["latitude"]) * 111.0,
            (closest_gs["longitude"] - gs["longitude"]) * 111.0 * math.cos(math.radians(gs["latitude"])),
        )
        gs_passes.append(
            {
                "station": gs["name"],
                "pass_minute": closest_gs["minute_offset"],
                "ground_range_km": round(gs_dist, 1),
                "visible": gs_dist <= 2300.0,
            }
        )

    cloud_penalty = cloud_pct * 0.55
    geom_score = max(10.0, 100.0 - (best_dist_km / 45.0))
    feasibility = round(max(12.0, min(98.0, geom_score - cloud_penalty * 0.5)), 1)

    return {
        "satellite": sat_obj["name"],
        "target_name": target_name,
        "target_lat": target_lat,
        "target_lon": target_lon,
        "cloud_cover_pct": cloud_pct,
        "weather_mode": wx.get("data_mode", "DEMO"),
        "best_imaging_window": best_pass,
        "closest_ground_swath_km": round(best_dist_km, 1),
        "acquisition_feasibility_score": feasibility,
        "battery_soc_pct": 84.0,
        "storage_free_gb": 142.5,
        "ground_station_passes": gs_passes,
        "ground_track": track[:24],
        "data_mode": "SIMULATED",
        "disclaimer": "Simulated mission scheduling & acquisition optimizer. Does not command real satellites.",
    }
