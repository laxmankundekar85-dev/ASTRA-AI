from datetime import datetime, timezone
import math
from typing import Any
import cv2
import httpx
import numpy as np
from sklearn.ensemble import IsolationForest

from app.services.cache import global_cache


# ---------------------------------------------------------------------------
# 1. EARTH DIGITAL TWIN & FUTURE SCENARIO ENGINE
# ---------------------------------------------------------------------------
def simulate_earth_digital_twin(
    region_name: str,
    target_year: int = 2035,
    emissions_scenario: str = "SSP2-4.5",
) -> dict[str, Any]:
    years_ahead = max(0, target_year - 2026)
    factor = {"SSP1-2.6": 0.65, "SSP2-4.5": 1.0, "SSP5-8.5": 1.55}.get(emissions_scenario, 1.0)

    temp_delta_c = round(0.032 * years_ahead * factor, 2)
    precip_extreme_pct = round(1.8 * years_ahead * factor, 1)
    ndvi_delta = round(-0.004 * years_ahead * factor, 4)
    aqi_stress_pct = round(1.4 * years_ahead * factor, 1)
    sea_level_cm = round(0.45 * years_ahead * factor, 1)

    timeline = []
    for yr in range(2020, 2051, 5):
        dy = max(0, yr - 2026)
        mode = "HISTORICAL" if yr < 2026 else "OBSERVED" if yr == 2026 else "SIMULATED_SCENARIO"
        timeline.append(
            {
                "year": yr,
                "mode": mode,
                "temp_anomaly_c": round(0.95 + 0.032 * dy * factor - (0.04 if yr < 2026 else 0.0), 2),
                "vegetation_index": round(max(0.25, 0.62 - 0.004 * dy * factor), 3),
                "extreme_flood_index": round(100 + 1.8 * dy * factor, 1),
            }
        )

    return {
        "region": region_name,
        "target_year": target_year,
        "emissions_scenario": emissions_scenario,
        "data_mode": "SIMULATED" if target_year > 2026 else "HISTORICAL",
        "projections": {
            "temperature_delta_c": temp_delta_c,
            "extreme_precip_change_pct": precip_extreme_pct,
            "ndvi_vegetation_shift": ndvi_delta,
            "aqi_episode_risk_pct": aqi_stress_pct,
            "sea_level_rise_cm": sea_level_cm,
        },
        "timeline": timeline,
        "disclaimer": (
            "Hypothetical IPCC-inspired scenario projection (SIMULATED). "
            "Never represent simulated future scenarios as actual satellite observations."
        ),
    }


# ---------------------------------------------------------------------------
# 2. LUNAR INTELLIGENCE & LANDING SITE SELECTION
# ---------------------------------------------------------------------------
LUNAR_REGIONS = [
    {"id": "shiv_shakti", "name": "Shiv Shakti Point (South Pole)", "lat": -69.37, "lon": 32.35, "seed": 19, "mission": "Chandrayaan-3 Reference"},
    {"id": "shackleton", "name": "Shackleton Crater Rim", "lat": -89.65, "lon": 129.8, "seed": 42, "mission": "Artemis / LROC Reference"},
    {"id": "tranquillitatis", "name": "Mare Tranquillitatis", "lat": 0.67, "lon": 23.47, "seed": 7, "mission": "Apollo 11 Reference"},
    {"id": "aristarchus", "name": "Aristarchus Plateau", "lat": 23.7, "lon": -47.4, "seed": 63, "mission": "LROC / Pyroclastic Study"},
]


def analyze_lunar_region(region_id: str = "shiv_shakti") -> dict[str, Any]:
    reg = next((r for r in LUNAR_REGIONS if r["id"] == region_id), LUNAR_REGIONS[0])
    rng = np.random.default_rng(reg["seed"])

    dem = rng.normal(110, 14, (128, 128)).clip(0, 255).astype(np.uint8)
    n_craters = 4 if reg["id"] == "shackleton" else 2
    for _ in range(n_craters):
        cx, cy = int(rng.integers(24, 104)), int(rng.integers(24, 104))
        r = int(rng.integers(10, 24))
        cv2.circle(dem, (cx, cy), r, 60, -1)
        cv2.circle(dem, (cx, cy), r, 185, 2)

    n_boulders = 9 if reg["id"] == "shackleton" else 5
    for _ in range(n_boulders):
        bx, by = int(rng.integers(14, 114)), int(rng.integers(14, 114))
        cv2.circle(dem, (bx, by), int(rng.integers(2, 5)), 235, -1)

    gx = cv2.Sobel(dem, cv2.CV_64F, 1, 0, ksize=3)
    gy = cv2.Sobel(dem, cv2.CV_64F, 0, 1, ksize=3)
    grad = np.sqrt(gx**2 + gy**2)
    mean_slope_deg = round(float(np.clip(np.mean(grad) * 0.14, 2.5, 24.0)), 2)

    _, b_thresh = cv2.threshold(dem, 195, 255, cv2.THRESH_BINARY)
    b_cnts, _ = cv2.findContours(b_thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    boulder_count = len([c for c in b_cnts if cv2.contourArea(c) >= 2])

    _, c_thresh = cv2.threshold(dem, 75, 255, cv2.THRESH_BINARY_INV)
    c_cnts, _ = cv2.findContours(c_thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    crater_count = len([c for c in c_cnts if cv2.contourArea(c) >= 35])

    suitability = round(max(22.0, min(94.0, 100.0 - mean_slope_deg * 2.8 - boulder_count * 1.4 - crater_count * 3.2)), 1)
    hazard_class = "SAFE_CANDIDATE" if suitability >= 70 else "MODERATE_HAZARD" if suitability >= 50 else "HIGH_SLOPE_HAZARD"

    return {
        **reg,
        "mean_slope_deg": mean_slope_deg,
        "boulder_count": boulder_count,
        "crater_count": crater_count,
        "suitability_score": suitability,
        "hazard_class": hazard_class,
        "illumination_pct": 86 if "shackleton" in reg["id"] else 52,
        "data_mode": "SIMULATED",
        "disclaimer": "Educational CV terrain hazard assessment on synthetic LROC/Chandrayaan-scale tiles. Not operationally certified.",
    }


# ---------------------------------------------------------------------------
# 3. OCEAN & COASTAL INTELLIGENCE
# ---------------------------------------------------------------------------
OCEAN_BASINS = [
    {"id": "arabian_sea", "name": "Arabian Sea (West India)", "lat": 16.5, "lon": 67.8, "sst_c": 29.4, "chl": 1.42, "erosion_m_yr": 1.8, "anomaly": "WARMING_WATCH"},
    {"id": "bay_of_bengal", "name": "Bay of Bengal", "lat": 14.2, "lon": 87.5, "sst_c": 30.1, "chl": 0.95, "erosion_m_yr": 2.4, "anomaly": "CYCLOGENESIS_WARM_POOL"},
    {"id": "great_barrier", "name": "Coral Sea / Great Barrier", "lat": -18.2, "lon": 147.7, "sst_c": 28.9, "chl": 0.38, "erosion_m_yr": 0.9, "anomaly": "MARINE_HEATWAVE"},
    {"id": "north_atlantic", "name": "North Atlantic Gulf Stream", "lat": 36.8, "lon": -68.4, "sst_c": 23.1, "chl": 2.85, "erosion_m_yr": 1.2, "anomaly": "ALGAL_BLOOM_ELEVATED"},
    {"id": "gulf_mexico", "name": "Gulf of Mexico Shelf", "lat": 27.4, "lon": -90.2, "sst_c": 27.8, "chl": 3.20, "erosion_m_yr": 3.1, "anomaly": "COASTAL_HYPOXIA_WATCH"},
]


def get_ocean_intelligence(basin_id: str | None = None) -> dict[str, Any]:
    selected = next((b for b in OCEAN_BASINS if b["id"] == basin_id), OCEAN_BASINS[0])
    return {
        "basins": OCEAN_BASINS,
        "selected": selected,
        "data_mode": "DEMO",
        "source_name": "ASTRA OceanColor / Copernicus Marine Baseline",
        "note": "Reference ocean color & SST indicators; connect Copernicus Marine credentials for live L3/L4 granules.",
    }


# ---------------------------------------------------------------------------
# 4. SPACE WEATHER & GEOMAGNETIC INTELLIGENCE (NOAA SWPC + NASA DONKI)
# ---------------------------------------------------------------------------
async def fetch_space_weather_live() -> dict[str, Any]:
    cached = global_cache.get("swpc:kp")
    if cached:
        return cached

    kp_series = []
    data_mode = "DEMO"
    source_name = "SWPC Fallback Baseline"
    try:
        async with httpx.AsyncClient(timeout=4.5) as client:
            resp = await client.get("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json")
            if resp.status_code == 200:
                rows = resp.json()
                # Header is rows[0], last 12 entries
                for r in rows[-12:]:
                    if len(r) >= 2 and r[0] != "time_tag":
                        kp_series.append({"time": r[0][:16], "kp": float(r[1])})
                if kp_series:
                    data_mode = "LIVE"
                    source_name = "NOAA Space Weather Prediction Center (SWPC)"
    except Exception:
        pass

    if not kp_series:
        kp_series = [
            {"time": "T-12h", "kp": 2.3},
            {"time": "T-9h", "kp": 3.0},
            {"time": "T-6h", "kp": 3.7},
            {"time": "T-3h", "kp": 4.0},
            {"time": "Now", "kp": 3.3},
        ]

    latest_kp = kp_series[-1]["kp"]
    storm_scale = "G2 Moderate" if latest_kp >= 6 else "G1 Minor" if latest_kp >= 5 else "G0 Quiet/Unsettled"
    aurora_lat = max(45, round(67 - latest_kp * 2.4))
    sat_drag_risk = "ELEVATED" if latest_kp >= 5 else "NOMINAL"

    result = {
        "data_mode": data_mode,
        "source_name": source_name,
        "latest_kp": latest_kp,
        "storm_scale": storm_scale,
        "aurora_equatorward_lat_deg": aurora_lat,
        "leo_drag_and_comms_risk": sat_drag_risk,
        "solar_wind_kms": 445.0,
        "kp_series": kp_series,
    }
    global_cache.set("swpc:kp", result, ttl_seconds=300)
    return result


# ---------------------------------------------------------------------------
# 5. SATELLITE HEALTH & ANOMALY INTELLIGENCE (IsolationForest)
# ---------------------------------------------------------------------------
_iso_forest: IsolationForest | None = None


def _get_health_detector() -> IsolationForest:
    global _iso_forest
    if _iso_forest is None:
        rng = np.random.default_rng(505)
        normal = np.column_stack([
            rng.normal(28.2, 0.35, 300),   # battery_v
            rng.normal(24.0, 4.5, 300),    # bus_temp_c
            rng.normal(410.0, 22.0, 300),  # power_w
            rng.normal(16.5, 1.4, 300),    # comms_snr_db
        ])
        _iso_forest = IsolationForest(contamination=0.04, random_state=505)
        _iso_forest.fit(normal)
    return _iso_forest


def analyze_satellite_health(
    satellite_name: str,
    battery_v: float,
    bus_temp_c: float,
    power_w: float,
    comms_snr_db: float,
) -> dict[str, Any]:
    clf = _get_health_detector()
    x = np.array([[battery_v, bus_temp_c, power_w, comms_snr_db]], dtype=float)
    pred = int(clf.predict(x)[0])  # -1 anomaly, 1 normal
    score = float(clf.decision_function(x)[0])
    health_score = round(float(np.clip(75.0 + score * 120.0, 12.0, 99.0)), 1)
    is_anomaly = pred == -1 or battery_v < 26.2 or bus_temp_c > 52.0 or comms_snr_db < 9.0

    causes = []
    if battery_v < 26.5:
        causes.append("EPS Under-Voltage / Cell Degradation")
    if bus_temp_c > 48.0 or bus_temp_c < -10.0:
        causes.append("Thermal Bus Excursion")
    if comms_snr_db < 10.5:
        causes.append("RF Downlink SNR Attenuation")
    if power_w > 520.0:
        causes.append("Payload Over-Current Draw")

    return {
        "satellite_name": satellite_name,
        "health_score": health_score,
        "is_anomaly": is_anomaly,
        "status": "ANOMALY_DETECTED" if is_anomaly else "NOMINAL",
        "suspected_subsystems": causes or ["All subsystems within nominal bounds"],
        "model_name": "ASTRA-SatHealth-IsolationForest",
        "data_mode": "SIMULATED",
        "disclaimer": "Synthetic bus telemetry evaluated via Scikit-learn IsolationForest.",
    }


# ---------------------------------------------------------------------------
# 6. CROSS-DOMAIN CASCADE INTELLIGENCE 2.0 & AUTONOMOUS COMMANDER
# ---------------------------------------------------------------------------
def build_cascade_graph(trigger_event: str = "wildfire_central_india") -> dict[str, Any]:
    if trigger_event == "solar_storm":
        nodes = [
            {"id": "sw", "domain": "Space Weather", "label": "G2 Geomagnetic Storm (Kp 6)", "severity": "HIGH", "impact_pct": 100},
            {"id": "orb", "domain": "Orbital Ops", "label": "LEO Atmospheric Drag +18%", "severity": "MODERATE", "impact_pct": 64},
            {"id": "sat", "domain": "Sat Health", "label": "RF Downlink SNR Drop (-4.2 dB)", "severity": "MODERATE", "impact_pct": 52},
            {"id": "grid", "domain": "Solar & Energy", "label": "Transformer GIC Watch", "severity": "LOW", "impact_pct": 28},
        ]
        edges = [
            {"from": "sw", "to": "orb", "mechanism": "Thermospheric heating increases LEO drag"},
            {"from": "sw", "to": "sat", "mechanism": "Ionospheric scintillation degrades S/X-band SNR"},
            {"from": "sw", "to": "grid", "mechanism": "Geomagnetically induced current advisory"},
        ]
    elif trigger_event == "monsoon_flood":
        nodes = [
            {"id": "dis", "domain": "Disaster AI", "label": "Brahmaputra Flood (318 km²)", "severity": "CRITICAL", "impact_pct": 100},
            {"id": "agri", "domain": "Agriculture AI", "label": "Waterlogged Root Stress (NDWI > 0.35)", "severity": "HIGH", "impact_pct": 82},
            {"id": "ocean", "domain": "Ocean AI", "label": "Estuary Sediment & Chlorophyll Plume", "severity": "MODERATE", "impact_pct": 58},
            {"id": "pop", "domain": "Infrastructure", "label": "2 Hospitals & 3 Substations Exposed", "severity": "CRITICAL", "impact_pct": 91},
        ]
        edges = [
            {"from": "dis", "to": "agri", "mechanism": "Inundation saturates adjacent cropland belts"},
            {"from": "dis", "to": "ocean", "mechanism": "Riverine runoff drives coastal turbidity"},
            {"from": "dis", "to": "pop", "mechanism": "Flood footprint overlaps NH-27 & power feeders"},
        ]
    else:
        nodes = [
            {"id": "dis", "domain": "Disaster AI", "label": "Central India Wildfire Anomaly", "severity": "HIGH", "impact_pct": 100},
            {"id": "atm", "domain": "Atmosphere AI", "label": "+42% Downwind PM2.5 / AOD Spike", "severity": "HIGH", "impact_pct": 84},
            {"id": "agri", "domain": "Agriculture AI", "label": "Canopy Thermal Stress (+3.2°C LST)", "severity": "MODERATE", "impact_pct": 48},
            {"id": "sol", "domain": "Solar & Energy", "label": "-18% Direct Solar Irradiance", "severity": "MODERATE", "impact_pct": 62},
        ]
        edges = [
            {"from": "dis", "to": "atm", "mechanism": "Biomass smoke plume advects downwind"},
            {"from": "atm", "to": "sol", "mechanism": "Elevated AOD attenuates PV irradiance"},
            {"from": "dis", "to": "agri", "mechanism": "Radiative heat & smoke reduce canopy vigor"},
        ]

    return {
        "trigger_event": trigger_event,
        "nodes": nodes,
        "edges": edges,
        "composite_risk_score": round(sum(n["impact_pct"] for n in nodes) / len(nodes), 1),
        "data_mode": "AI_PREDICTION",
    }
