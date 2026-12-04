from dataclasses import asdict
import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import get_db
from app.integrations.providers import NASADataProvider, SentinelDataProvider, WeatherDataProvider
from app.models.models import (
    AgriculturalObservation,
    AirQualityObservation,
    DisasterEvent,
    ModelPrediction,
    SolarPlant,
    SpaceEvent,
    SpaceObject,
)
from app.services.ai_registry import get_ai_registry

router = APIRouter(prefix="/modules", tags=["Intelligence Modules"])


# ---------------------------------------------------------------------------
# MODULE 1: ATMOSPHERE INTELLIGENCE
# ---------------------------------------------------------------------------
class AtmospherePredictRequest(BaseModel):
    location_name: str = "Mumbai Metropolitan"
    latitude: float = 19.076
    longitude: float = 72.8777
    no2_ug_m3: float = Field(default=42.0, ge=0, le=500)
    so2_ug_m3: float = Field(default=16.0, ge=0, le=500)
    hcho_ug_m3: float = Field(default=10.5, ge=0, le=200)
    aod_550: float = Field(default=0.52, ge=0, le=5.0)
    temperature_c: float = Field(default=29.0, ge=-40, le=60)
    humidity_pct: float = Field(default=58.0, ge=0, le=100)
    wind_speed_ms: float = Field(default=3.8, ge=0, le=50)


@router.get("/atmosphere/observations")
def list_atmosphere_observations(db: Session = Depends(get_db)):
    rows = db.query(AirQualityObservation).order_by(AirQualityObservation.id.desc()).all()
    return {
        "observations": [
            {
                "id": r.id,
                "location_name": r.location_name,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "no2_ug_m3": r.no2_ug_m3,
                "so2_ug_m3": r.so2_ug_m3,
                "hcho_ug_m3": r.hcho_ug_m3,
                "aod_550": r.aod_550,
                "estimated_pm25": r.estimated_pm25,
                "estimated_aqi": r.estimated_aqi,
                "uncertainty_pm25": r.uncertainty_pm25,
                "data_mode": r.data_mode,
            }
            for r in rows
        ]
    }


@router.get("/atmosphere/live")
async def get_live_atmosphere(latitude: float = 19.076, longitude: float = 72.8777, city: str = "Mumbai"):
    """Fetch live Open-Meteo Air Quality & Weather for any global coordinate."""
    aq_data: dict = {}
    wx_data = await WeatherDataProvider().fetch(latitude=latitude, longitude=longitude)
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(
                "https://air-quality-api.open-meteo.com/v1/air-quality",
                params={
                    "latitude": latitude,
                    "longitude": longitude,
                    "current": "pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,us_aqi",
                    "hourly": "pm2_5,us_aqi,nitrogen_dioxide",
                    "forecast_days": 1,
                },
            )
            if resp.status_code == 200:
                aq_data = resp.json()
    except Exception:
        pass

    current_aq = aq_data.get("current", {})
    current_wx = wx_data.get("current", {})
    return {
        "city": city,
        "latitude": latitude,
        "longitude": longitude,
        "data_mode": "LIVE" if current_aq else "DEMO",
        "source_name": "Open-Meteo Air Quality + Weather API" if current_aq else "Offline Fallback",
        "current": {
            "pm2_5": current_aq.get("pm2_5", 42.0),
            "pm10": current_aq.get("pm10", 68.0),
            "no2": current_aq.get("nitrogen_dioxide", 34.0),
            "so2": current_aq.get("sulphur_dioxide", 12.0),
            "ozone": current_aq.get("ozone", 48.0),
            "us_aqi": current_aq.get("us_aqi", 118),
            "temperature_c": current_wx.get("temperature_2m", 29.0),
            "humidity_pct": current_wx.get("relative_humidity_2m", 58.0),
            "wind_speed_ms": round(float(current_wx.get("wind_speed_10m", 12.0)) / 3.6, 2),
        },
        "hourly": aq_data.get("hourly", {}),
    }


@router.post("/atmosphere/predict")
def predict_atmosphere(payload: AtmospherePredictRequest, db: Session = Depends(get_db)):
    registry = get_ai_registry()
    out = registry.atmosphere.predict(payload.model_dump())

    # Spatial IDW interpolation using existing observations as reference stations
    stations = [
        {"latitude": r.latitude, "longitude": r.longitude, "pm25": r.estimated_pm25}
        for r in db.query(AirQualityObservation).all()
    ]
    spatial_interp = registry.atmosphere.idw_interpolate(payload.latitude, payload.longitude, stations)

    db.add(
        ModelPrediction(
            model_name=out.model_name,
            module="atmosphere",
            input_summary={"location": payload.location_name, "aod_550": payload.aod_550},
            output_summary={
                "estimated_pm25": out.prediction["estimated_pm25"],
                "estimated_aqi": out.prediction["estimated_aqi"],
            },
            confidence=out.confidence,
        )
    )
    db.commit()

    res = asdict(out)
    res["spatial_interpolation"] = spatial_interp
    return res


# ---------------------------------------------------------------------------
# MODULE 2: DISASTER INTELLIGENCE
# ---------------------------------------------------------------------------
class DisasterPredictRequest(BaseModel):
    dnbr: float = Field(default=0.52, ge=-1.0, le=1.5)
    mndwi: float = Field(default=-0.22, ge=-1.0, le=1.0)
    ndvi_drop: float = Field(default=0.34, ge=-1.0, le=1.0)
    thermal_k: float = Field(default=336.0, ge=240.0, le=450.0)
    slope_deg: float = Field(default=14.0, ge=0.0, le=89.0)
    rain_72h_mm: float = Field(default=6.0, ge=0.0, le=1000.0)


@router.get("/disaster/events")
async def list_disaster_events(live: bool = False, db: Session = Depends(get_db)):
    db_events = [
        {
            "id": d.id,
            "external_id": d.external_id,
            "event_type": d.event_type,
            "title": d.title,
            "severity": d.severity,
            "latitude": d.latitude,
            "longitude": d.longitude,
            "affected_area_km2": d.affected_area_km2,
            "confidence": d.confidence,
            "data_mode": d.data_mode,
            "source_name": d.source_name,
        }
        for d in db.query(DisasterEvent).order_by(DisasterEvent.id.desc()).all()
    ]
    live_feed = None
    firms_feed = None
    if live:
        nasa = NASADataProvider()
        live_feed = await nasa.fetch(dataset="eonet", limit=8)
        firms_feed = await nasa.fetch(dataset="firms", limit=15)
    return {"events": db_events, "nasa_eonet_feed": live_feed, "nasa_firms_feed": firms_feed}


@router.post("/disaster/analyze")
def analyze_disaster(payload: DisasterPredictRequest, db: Session = Depends(get_db)):
    out = get_ai_registry().disaster.predict(payload.model_dump())
    db.add(
        ModelPrediction(
            model_name=out.model_name,
            module="disaster",
            input_summary=payload.model_dump(),
            output_summary={"hazard_class": out.prediction["hazard_class"], "severity": out.prediction["severity"]},
            confidence=out.confidence,
        )
    )
    db.commit()
    return asdict(out)


# ---------------------------------------------------------------------------
# MODULE 3: AGRICULTURE INTELLIGENCE
# ---------------------------------------------------------------------------
class AgricultureAnalyzeRequest(BaseModel):
    zone_name: str = "Nashik Cropland Belt"
    ndvi: float = Field(default=0.48, ge=-1.0, le=1.0)
    evi: float = Field(default=0.35, ge=-1.0, le=1.0)
    ndwi: float = Field(default=-0.04, ge=-1.0, le=1.0)
    soil_moisture_pct: float = Field(default=24.0, ge=0.0, le=100.0)
    lst_c: float = Field(default=33.5, ge=-10.0, le=65.0)


@router.get("/agriculture/zones")
def list_agriculture_zones(db: Session = Depends(get_db)):
    rows = db.query(AgriculturalObservation).all()
    return {
        "zones": [
            {
                "id": r.id,
                "zone_name": r.zone_name,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "crop_type": r.crop_type,
                "ndvi": r.ndvi,
                "evi": r.evi,
                "ndwi": r.ndwi,
                "soil_moisture_pct": r.soil_moisture_pct,
                "health_status": r.health_status,
                "irrigation_recommendation": r.irrigation_recommendation,
                "uncertainty_note": r.uncertainty_note,
                "data_mode": r.data_mode,
            }
            for r in rows
        ]
    }


@router.post("/agriculture/analyze")
def analyze_agriculture(payload: AgricultureAnalyzeRequest, db: Session = Depends(get_db)):
    out = get_ai_registry().agriculture.predict(payload.model_dump())
    db.add(
        ModelPrediction(
            model_name=out.model_name,
            module="agriculture",
            input_summary={"zone": payload.zone_name, "ndvi": payload.ndvi},
            output_summary={"health_status": out.prediction["health_status"]},
            confidence=out.confidence,
        )
    )
    db.commit()
    return asdict(out)


# ---------------------------------------------------------------------------
# MODULE 4: SOLAR & ENERGY INTELLIGENCE
# ---------------------------------------------------------------------------
class SolarForecastRequest(BaseModel):
    plant_id: int = 1
    clear_sky_ghi_w_m2: float = Field(default=820.0, ge=0.0, le=1300.0)
    cloud_cover_pct: float = Field(default=28.0, ge=0.0, le=100.0)
    cloud_drift_speed_ms: float = Field(default=7.2, ge=0.0, le=40.0)
    ambient_temp_c: float = Field(default=32.0, ge=-20.0, le=55.0)
    humidity_pct: float = Field(default=48.0, ge=0.0, le=100.0)
    solar_zenith_deg: float = Field(default=24.0, ge=0.0, le=89.0)
    under_gen_penalty_per_mwh: float = Field(default=120.0, ge=0.0)
    over_gen_penalty_per_mwh: float = Field(default=45.0, ge=0.0)
    tolerance_band_pct: float = Field(default=10.0, ge=0.0, le=50.0)


@router.get("/energy/plants")
async def list_solar_plants(db: Session = Depends(get_db)):
    plants = db.query(SolarPlant).all()
    weather = await WeatherDataProvider().fetch(latitude=27.54, longitude=71.92)
    return {
        "plants": [
            {
                "id": p.id,
                "name": p.name,
                "region": p.region,
                "latitude": p.latitude,
                "longitude": p.longitude,
                "capacity_mw": p.capacity_mw,
                "tilt_deg": p.tilt_deg,
                "efficiency": p.efficiency,
            }
            for p in plants
        ],
        "weather_feed": weather,
    }


@router.post("/energy/forecast-optimize")
def forecast_and_optimize_solar(payload: SolarForecastRequest, db: Session = Depends(get_db)):
    plant = db.query(SolarPlant).filter(SolarPlant.id == payload.plant_id).first()
    if not plant:
        raise HTTPException(status_code=404, detail="Solar plant not found")

    inputs = payload.model_dump()
    inputs["capacity_mw"] = plant.capacity_mw
    out = get_ai_registry().energy.predict(inputs)

    db.add(
        ModelPrediction(
            model_name=out.model_name,
            module="energy",
            input_summary={"plant": plant.name, "cloud_cover_pct": payload.cloud_cover_pct},
            output_summary={
                "recommended_commitment_mw": out.prediction["schedule_optimization"]["recommended_commitment_mw"],
                "expected_loss_reduction": out.prediction["schedule_optimization"]["expected_loss_reduction"],
            },
            confidence=out.confidence,
        )
    )
    db.commit()
    res = asdict(out)
    res["plant"] = {"id": plant.id, "name": plant.name, "region": plant.region, "capacity_mw": plant.capacity_mw}
    return res


# ---------------------------------------------------------------------------
# MODULE 5: SPACE INTELLIGENCE & 3D EXPLORER DATA
# ---------------------------------------------------------------------------
class SpaceAnalyzeRequest(BaseModel):
    altitude_km: float = Field(default=550.0, ge=160.0, le=42000.0)
    inclination_deg: float = Field(default=53.2, ge=0.0, le=180.0)
    miss_distance_km: float = Field(default=1.8, ge=0.01, le=500.0)
    position_uncertainty_km: float = Field(default=0.9, ge=0.05, le=50.0)
    relative_velocity_kms: float = Field(default=11.4, ge=0.1, le=20.0)
    lunar_seed: int = Field(default=19, ge=1, le=1000)


@router.get("/space/catalog")
def get_space_catalog(db: Session = Depends(get_db)):
    objects = db.query(SpaceObject).all()
    events = db.query(SpaceEvent).all()
    return {
        "objects": [
            {
                "norad_id": o.norad_id,
                "name": o.name,
                "object_type": o.object_type,
                "altitude_km": o.altitude_km,
                "inclination_deg": o.inclination_deg,
                "velocity_kms": o.velocity_kms,
                "data_mode": o.data_mode,
            }
            for o in objects
        ],
        "events": [
            {
                "id": e.id,
                "event_type": e.event_type,
                "title": e.title,
                "severity": e.severity,
                "details": e.details,
                "data_mode": e.data_mode,
            }
            for e in events
        ],
    }


@router.post("/space/analyze")
def analyze_space(payload: SpaceAnalyzeRequest, db: Session = Depends(get_db)):
    out = get_ai_registry().space.predict(payload.model_dump())
    db.add(
        ModelPrediction(
            model_name=out.model_name,
            module="space",
            input_summary={"altitude_km": payload.altitude_km, "miss_distance_km": payload.miss_distance_km},
            output_summary={"risk_tier": out.prediction["conjunction_risk"]["risk_tier"]},
            confidence=out.confidence,
        )
    )
    db.commit()
    return asdict(out)


@router.get("/space/live")
async def get_live_space_feeds():
    """Fetch live ISS position, NASA DONKI flares, NeoWs asteroids, and NASA APOD."""
    settings = get_settings()
    nasa = NASADataProvider()
    donki = await nasa.fetch(dataset="donki", limit=6)
    neows = await nasa.fetch(dataset="neows", limit=8)

    iss = None
    try:
        async with httpx.AsyncClient(timeout=4.5) as client:
            r = await client.get("https://api.wheretheiss.at/v1/satellites/25544")
            if r.status_code == 200:
                d = r.json()
                iss = {
                    "latitude": round(float(d.get("latitude", 0)), 4),
                    "longitude": round(float(d.get("longitude", 0)), 4),
                    "altitude_km": round(float(d.get("altitude", 418)), 2),
                    "velocity_kmh": round(float(d.get("velocity", 27580)), 1),
                    "visibility": d.get("visibility", "daylight"),
                    "data_mode": "LIVE",
                    "source_name": "WhereTheISS.at Telemetry",
                }
    except Exception:
        pass

    apod = None
    if settings.NASA_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                r = await client.get(
                    "https://api.nasa.gov/planetary/apod",
                    params={"api_key": settings.NASA_API_KEY},
                )
                if r.status_code == 200:
                    a = r.json()
                    apod = {
                        "title": a.get("title"),
                        "date": a.get("date"),
                        "explanation": a.get("explanation"),
                        "url": a.get("url"),
                        "media_type": a.get("media_type"),
                        "data_mode": "LIVE",
                    }
        except Exception:
            pass

    sentinel_auth = await SentinelDataProvider().fetch(mission="sentinel-2")
    return {
        "iss": iss,
        "donki": donki,
        "neows": neows,
        "apod": apod,
        "sentinel_oauth": sentinel_auth,
    }
