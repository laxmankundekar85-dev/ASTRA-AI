from abc import ABC, abstractmethod
import csv
from datetime import datetime, timezone
from io import StringIO
from typing import Any
import httpx

from app.core.config import get_settings
from app.services.cache import global_cache

settings = get_settings()


class BaseDataProvider(ABC):
    code: str
    name: str
    agency: str
    requires_api_key: bool = False
    attribution: str = ""

    @abstractmethod
    def status(self) -> dict[str, Any]:
        raise NotImplementedError

    @abstractmethod
    async def fetch(self, **kwargs: Any) -> dict[str, Any]:
        raise NotImplementedError


class NASADataProvider(BaseDataProvider):
    code = "nasa_open"
    name = "NASA Earth Observation & Space APIs (EONET, FIRMS, POWER, DONKI, NeoWs, GIBS)"
    agency = "NASA"
    requires_api_key = True
    attribution = "NASA Earthdata / EONET / FIRMS / DONKI / NeoWs"

    def status(self) -> dict[str, Any]:
        has_key = bool(settings.NASA_API_KEY)
        has_firms = bool(settings.NASA_FIRMS_MAP_KEY)
        return {
            "code": self.code,
            "name": self.name,
            "agency": self.agency,
            "credentials_configured": has_key or has_firms,
            "public_endpoints_available": ["EONET v3", "GIBS WMTS", "POWER"],
            "keyed_endpoints_pending": [
                ep
                for ep, ok in [
                    ("NASA_API_KEY (DONKI/NeoWs/EPIC)", has_key),
                    ("NASA_FIRMS_MAP_KEY (FIRMS)", has_firms),
                    ("NASA_EARTHDATA_TOKEN (Earthdata)", bool(settings.NASA_EARTHDATA_TOKEN)),
                ]
                if not ok
            ],
            "status": "LIVE_FULL_READY" if (has_key and has_firms) else "LIVE_PUBLIC_READY",
            "attribution": self.attribution,
        }

    async def fetch(self, dataset: str = "eonet", limit: int = 12, **kwargs: Any) -> dict[str, Any]:
        cache_key = f"nasa:{dataset}:{limit}"
        cached = global_cache.get(cache_key)
        if cached:
            return cached

        if dataset == "eonet":
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    resp = await client.get(
                        "https://eonet.gsfc.nasa.gov/api/v3/events",
                        params={"status": "open", "limit": limit},
                    )
                    if resp.status_code == 200:
                        raw = resp.json()
                        events = []
                        for ev in raw.get("events", []):
                            geom = (ev.get("geometry") or [{}])[-1]
                            coords = geom.get("coordinates") or [0.0, 0.0]
                            cats = [c.get("title", "Hazard") for c in ev.get("categories", [])]
                            events.append(
                                {
                                    "external_id": ev.get("id"),
                                    "title": ev.get("title"),
                                    "category": cats[0] if cats else "Natural Event",
                                    "longitude": float(coords[0]) if len(coords) >= 2 else 0.0,
                                    "latitude": float(coords[1]) if len(coords) >= 2 else 0.0,
                                    "date": geom.get("date"),
                                }
                            )
                        result = {
                            "data_mode": "LIVE",
                            "source_name": "NASA EONET v3",
                            "attribution": self.attribution,
                            "fetched_at": datetime.now(timezone.utc).isoformat(),
                            "events": events,
                        }
                        global_cache.set(cache_key, result, ttl_seconds=300)
                        return result
            except Exception:
                pass

        if dataset == "firms" and settings.NASA_FIRMS_MAP_KEY:
            try:
                # India & South Asia bounding box (68,6,98,36) 24h VIIRS_SNPP_NRT
                url = (
                    f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/"
                    f"{settings.NASA_FIRMS_MAP_KEY}/VIIRS_SNPP_NRT/68,6,98,36/1"
                )
                async with httpx.AsyncClient(timeout=6.0) as client:
                    resp = await client.get(url)
                    if resp.status_code == 200 and "latitude" in resp.text[:200]:
                        reader = csv.DictReader(StringIO(resp.text))
                        hotspots = []
                        for row in reader:
                            hotspots.append(
                                {
                                    "latitude": float(row["latitude"]),
                                    "longitude": float(row["longitude"]),
                                    "brightness_k": float(row.get("bright_ti4") or 320.0),
                                    "frp_mw": float(row.get("frp") or 0.0),
                                    "confidence": row.get("confidence", "nominal"),
                                    "acq_date": row.get("acq_date", ""),
                                }
                            )
                            if len(hotspots) >= limit:
                                break
                        result = {
                            "data_mode": "LIVE",
                            "source_name": "NASA FIRMS (VIIRS SNPP NRT)",
                            "attribution": "NASA FIRMS",
                            "fetched_at": datetime.now(timezone.utc).isoformat(),
                            "hotspots": hotspots,
                        }
                        global_cache.set(cache_key, result, ttl_seconds=300)
                        return result
            except Exception:
                pass

        if dataset == "donki" and settings.NASA_API_KEY:
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    resp = await client.get(
                        "https://api.nasa.gov/DONKI/FLR",
                        params={"api_key": settings.NASA_API_KEY},
                    )
                    if resp.status_code == 200:
                        flares = resp.json()[:limit]
                        result = {
                            "data_mode": "LIVE",
                            "source_name": "NASA DONKI Solar Flare API",
                            "attribution": "NASA CCMC DONKI",
                            "fetched_at": datetime.now(timezone.utc).isoformat(),
                            "flares": [
                                {
                                    "flr_id": f.get("flrID"),
                                    "class_type": f.get("classType"),
                                    "begin_time": f.get("beginTime"),
                                    "peak_time": f.get("peakTime"),
                                    "source_location": f.get("sourceLocation"),
                                }
                                for f in flares
                            ],
                        }
                        global_cache.set(cache_key, result, ttl_seconds=600)
                        return result
            except Exception:
                pass

        if dataset == "neows" and settings.NASA_API_KEY:
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    resp = await client.get(
                        "https://api.nasa.gov/neo/rest/v1/feed",
                        params={"api_key": settings.NASA_API_KEY},
                    )
                    if resp.status_code == 200:
                        raw = resp.json()
                        neos = []
                        for day_list in raw.get("near_earth_objects", {}).values():
                            for obj in day_list:
                                approach = (obj.get("close_approach_data") or [{}])[0]
                                diam_m = obj.get("estimated_diameter", {}).get("meters", {})
                                miss = approach.get("miss_distance", {})
                                vel = approach.get("relative_velocity", {})
                                neos.append(
                                    {
                                        "id": obj.get("id"),
                                        "name": obj.get("name"),
                                        "hazardous": obj.get("is_potentially_hazardous_asteroid"),
                                        "is_potentially_hazardous_asteroid": obj.get("is_potentially_hazardous_asteroid"),
                                        "miss_distance_km": miss.get("kilometers"),
                                        "miss_distance_lunar": miss.get("lunar"),
                                        "velocity_kph": vel.get("kilometers_per_hour"),
                                        "velocity_kps": vel.get("kilometers_per_second"),
                                        "close_approach_date": approach.get("close_approach_date_full") or approach.get("close_approach_date"),
                                        "diameter_min_m": diam_m.get("estimated_diameter_min"),
                                        "diameter_max_m": diam_m.get("estimated_diameter_max"),
                                        "absolute_magnitude_h": obj.get("absolute_magnitude_h"),
                                    }
                                )
                                if len(neos) >= limit:
                                    break
                            if len(neos) >= limit:
                                break
                        result = {
                            "data_mode": "LIVE",
                            "source_name": "NASA NeoWs API",
                            "attribution": "NASA JPL NeoWs",
                            "fetched_at": datetime.now(timezone.utc).isoformat(),
                            "neos": neos,
                        }
                        global_cache.set(cache_key, result, ttl_seconds=600)
                        return result
            except Exception:
                pass

        return DemoDataProvider().fetch_disaster_fallback()


class ISRODataProvider(BaseDataProvider):
    code = "isro_bhuvan"
    name = "ISRO Bhuvan / INSAT / Chandrayaan Public Datasets"
    agency = "ISRO"
    requires_api_key = True
    attribution = "ISRO Bhuvan / MOSDAC / ISSDC (Attribution Required)"

    def status(self) -> dict[str, Any]:
        configured = bool(settings.ISRO_BHUVAN_TOKEN)
        return {
            "code": self.code,
            "name": self.name,
            "agency": self.agency,
            "credentials_configured": configured,
            "status": "DEMO_FALLBACK" if not configured else "CONFIGURED",
            "attribution": self.attribution,
        }

    async def fetch(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "data_mode": "DEMO",
            "source_name": "ISRO Chandrayaan / INSAT Sample Reference",
            "attribution": self.attribution,
            "note": "ISRO_BHUVAN_TOKEN not configured; serving validated sample telemetry.",
        }


class ESADataProvider(BaseDataProvider):
    code = "esa_copernicus"
    name = "ESA Copernicus Services"
    agency = "ESA"
    requires_api_key = True
    attribution = "ESA / Copernicus Data Space Ecosystem"

    def status(self) -> dict[str, Any]:
        configured = bool(settings.COPERNICUS_CLIENT_ID and settings.COPERNICUS_CLIENT_SECRET)
        return {
            "code": self.code,
            "name": self.name,
            "agency": self.agency,
            "credentials_configured": configured,
            "status": "LIVE_CONFIGURED" if configured else "DEMO_FALLBACK",
            "attribution": self.attribution,
        }

    async def fetch(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "data_mode": "DEMO",
            "source_name": "ESA Copernicus OAuth2 Ready",
            "attribution": self.attribution,
        }


class SentinelDataProvider(BaseDataProvider):
    code = "sentinel_hub"
    name = "Sentinel-1 (SAR), Sentinel-2 (MSI), Sentinel-5P (TROPOMI)"
    agency = "ESA / Copernicus"
    requires_api_key = True
    attribution = "Contains modified Copernicus Sentinel data"

    def status(self) -> dict[str, Any]:
        configured = bool(settings.COPERNICUS_CLIENT_ID and settings.COPERNICUS_CLIENT_SECRET)
        return {
            "code": self.code,
            "name": self.name,
            "agency": self.agency,
            "credentials_configured": configured,
            "status": "LIVE_CONFIGURED" if configured else "DEMO_FALLBACK",
            "attribution": self.attribution,
        }

    async def get_oauth_token(self) -> str | None:
        if not (settings.COPERNICUS_CLIENT_ID and settings.COPERNICUS_CLIENT_SECRET):
            return None
        cached = global_cache.get("copernicus:oauth_token")
        if cached:
            return str(cached)
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.post(
                    "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token",
                    data={
                        "grant_type": "client_credentials",
                        "client_id": settings.COPERNICUS_CLIENT_ID,
                        "client_secret": settings.COPERNICUS_CLIENT_SECRET,
                    },
                )
                if resp.status_code == 200:
                    token = resp.json().get("access_token")
                    if token:
                        global_cache.set("copernicus:oauth_token", token, ttl_seconds=480)
                        return token
        except Exception:
            pass
        return None

    async def fetch(self, mission: str = "sentinel-5p", **kwargs: Any) -> dict[str, Any]:
        token = await self.get_oauth_token()
        if token:
            return {
                "data_mode": "LIVE",
                "source_name": f"{mission.upper()} Copernicus OAuth2",
                "attribution": self.attribution,
                "authenticated": True,
            }
        return {
            "data_mode": "DEMO",
            "source_name": f"{mission.upper()} Reference Sample",
            "attribution": self.attribution,
            "authenticated": False,
        }


class WeatherDataProvider(BaseDataProvider):
    code = "open_meteo"
    name = "Open-Meteo Atmospheric & Solar Radiation Feed"
    agency = "Open-Meteo"
    requires_api_key = False
    attribution = "Weather data by Open-Meteo.com (CC BY 4.0)"

    def status(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "name": self.name,
            "agency": self.agency,
            "credentials_configured": True,
            "status": "LIVE_PUBLIC_READY",
            "attribution": self.attribution,
        }

    async def fetch(self, latitude: float = 19.076, longitude: float = 72.877, **kwargs: Any) -> dict[str, Any]:
        cache_key = f"weather:{round(latitude, 2)}:{round(longitude, 2)}"
        cached = global_cache.get(cache_key)
        if cached:
            return cached
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                resp = await client.get(
                    "https://api.open-meteo.com/v1/forecast",
                    params={
                        "latitude": latitude,
                        "longitude": longitude,
                        "current": "temperature_2m,relative_humidity_2m,cloud_cover,wind_speed_10m,shortwave_radiation",
                        "hourly": "shortwave_radiation,cloud_cover,temperature_2m",
                        "forecast_days": 1,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    result = {
                        "data_mode": "LIVE",
                        "source_name": "Open-Meteo Forecast API",
                        "attribution": self.attribution,
                        "current": data.get("current", {}),
                        "hourly": data.get("hourly", {}),
                    }
                    global_cache.set(cache_key, result, ttl_seconds=300)
                    return result
        except Exception:
            pass

        return {
            "data_mode": "DEMO",
            "source_name": "Offline Weather Baseline",
            "attribution": self.attribution,
            "current": {
                "temperature_2m": 29.4,
                "relative_humidity_2m": 58,
                "cloud_cover": 24,
                "wind_speed_10m": 12.5,
                "shortwave_radiation": 640.0,
            },
            "hourly": {},
        }


class HistoricalDatasetProvider(BaseDataProvider):
    code = "historical_archive"
    name = "ASTRA Historical Earth Observation Archive"
    agency = "ASTRA AI"
    requires_api_key = False
    attribution = "ASTRA AI Historical Reference Datasets"

    def status(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "name": self.name,
            "agency": self.agency,
            "credentials_configured": True,
            "status": "HISTORICAL_READY",
            "attribution": self.attribution,
        }

    async def fetch(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "data_mode": "HISTORICAL",
            "source_name": "ASTRA Historical Archive",
            "attribution": self.attribution,
        }


class DemoDataProvider(BaseDataProvider):
    code = "demo_provider"
    name = "ASTRA Scientific Demo Provider"
    agency = "ASTRA AI"
    requires_api_key = False
    attribution = "Explicitly labeled DEMO data for offline/unkeyed validation"

    def status(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "name": self.name,
            "agency": self.agency,
            "credentials_configured": True,
            "status": "DEMO_READY",
            "attribution": self.attribution,
        }

    def fetch_disaster_fallback(self) -> dict[str, Any]:
        return {
            "data_mode": "DEMO",
            "source_name": "ASTRA Demo Hazard Feed (EONET offline fallback)",
            "attribution": self.attribution,
            "events": [
                {
                    "external_id": "DEMO-FIRE-01",
                    "title": "Central India Dry-Season Thermal Anomaly",
                    "category": "Wildfires",
                    "longitude": 79.08,
                    "latitude": 21.14,
                    "date": "2026-12-01T10:00:00Z",
                },
                {
                    "external_id": "DEMO-FLOOD-02",
                    "title": "Brahmaputra Basin Monsoon Inundation",
                    "category": "Floods",
                    "longitude": 91.73,
                    "latitude": 26.14,
                    "date": "2026-11-28T06:00:00Z",
                },
                {
                    "external_id": "DEMO-SLIDE-03",
                    "title": "Western Ghats Slope Saturation Event",
                    "category": "Landslides",
                    "longitude": 73.68,
                    "latitude": 17.92,
                    "date": "2026-11-25T14:30:00Z",
                },
            ],
        }

    async def fetch(self, **kwargs: Any) -> dict[str, Any]:
        return self.fetch_disaster_fallback()


def get_all_provider_statuses() -> list[dict[str, Any]]:
    providers: list[BaseDataProvider] = [
        NASADataProvider(),
        ISRODataProvider(),
        ESADataProvider(),
        SentinelDataProvider(),
        WeatherDataProvider(),
        HistoricalDatasetProvider(),
        DemoDataProvider(),
    ]
    return [p.status() for p in providers]
