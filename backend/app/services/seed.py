from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.models.models import (
    AgriculturalObservation,
    AIModel,
    AirQualityObservation,
    Alert,
    DisasterEvent,
    GeographicLocation,
    RolePermission,
    SatelliteDataSource,
    SolarPlant,
    SpaceEvent,
    SpaceObject,
    User,
)


def seed_initial_data(db: Session) -> None:
    if not db.query(RolePermission).first():
        db.add_all([
            RolePermission(role_name="admin", permissions=["read", "analyze", "configure", "admin"], description="Platform administrator"),
            RolePermission(role_name="analyst", permissions=["read", "analyze", "export"], description="Earth observation & AI analyst"),
            RolePermission(role_name="viewer", permissions=["read"], description="Read-only observer"),
        ])

    settings = get_settings()
    seed_pw = settings.ADMIN_SEED_PASSWORD or ("AstraMission2026!" if settings.APP_ENV == "development" else "")
    if seed_pw and not db.query(User).filter(User.email == settings.ADMIN_SEED_EMAIL).first():
        db.add(
            User(
                email=settings.ADMIN_SEED_EMAIL,
                full_name="ASTRA Mission Commander",
                hashed_password=hash_password(seed_pw),
                role="admin",
            )
        )

    if not db.query(SatelliteDataSource).first():
        db.add_all([
            SatelliteDataSource(code="nasa_open", name="NASA EONET / FIRMS / POWER / DONKI", agency="NASA", status="LIVE_PUBLIC_READY", requires_api_key=True, attribution="NASA Earthdata"),
            SatelliteDataSource(code="isro_bhuvan", name="ISRO Bhuvan / INSAT / Chandrayaan", agency="ISRO", status="DEMO_FALLBACK", requires_api_key=True, attribution="ISRO Bhuvan / ISSDC"),
            SatelliteDataSource(code="esa_copernicus", name="ESA Sentinel-1 / 2 / 5P", agency="ESA", status="DEMO_FALLBACK", requires_api_key=True, attribution="Copernicus Sentinel Data"),
            SatelliteDataSource(code="open_meteo", name="Open-Meteo Radiation & Weather", agency="Open-Meteo", status="LIVE_PUBLIC_READY", requires_api_key=False, attribution="Open-Meteo.com"),
        ])

    if not db.query(GeographicLocation).first():
        db.add_all([
            GeographicLocation(name="Mumbai Metropolitan", region="Maharashtra", country="India", latitude=19.076, longitude=72.8777, elevation_m=14),
            GeographicLocation(name="Pune Solar Corridor", region="Maharashtra", country="India", latitude=18.5204, longitude=73.8567, elevation_m=560),
            GeographicLocation(name="Bhadla Solar Park", region="Rajasthan", country="India", latitude=27.5396, longitude=71.9153, elevation_m=225),
            GeographicLocation(name="Nashik Vineyards & Cropland", region="Maharashtra", country="India", latitude=19.9975, longitude=73.7898, elevation_m=584),
            GeographicLocation(name="California Central Valley", region="California", country="USA", latitude=36.7378, longitude=-119.7871, elevation_m=90),
        ])

    if not db.query(AirQualityObservation).first():
        db.add_all([
            AirQualityObservation(location_name="Mumbai Metropolitan", latitude=19.076, longitude=72.8777, no2_ug_m3=46.2, so2_ug_m3=18.4, hcho_ug_m3=11.2, aod_550=0.58, estimated_pm25=54.6, estimated_aqi=148, uncertainty_pm25=6.1, data_mode="DEMO"),
            AirQualityObservation(location_name="Pune Solar Corridor", latitude=18.5204, longitude=73.8567, no2_ug_m3=28.5, so2_ug_m3=9.2, hcho_ug_m3=7.4, aod_550=0.36, estimated_pm25=33.2, estimated_aqi=95, uncertainty_pm25=4.8, data_mode="DEMO"),
            AirQualityObservation(location_name="Delhi NCR", latitude=28.6139, longitude=77.209, no2_ug_m3=78.4, so2_ug_m3=26.1, hcho_ug_m3=16.8, aod_550=0.92, estimated_pm25=112.4, estimated_aqi=180, uncertainty_pm25=8.9, data_mode="HISTORICAL"),
        ])

    if not db.query(DisasterEvent).first():
        db.add_all([
            DisasterEvent(external_id="DEMO-WF-01", event_type="wildfire", title="Central India Dry-Season Thermal Anomaly", severity="HIGH", latitude=21.14, longitude=79.08, affected_area_km2=42.5, confidence=0.87, data_mode="DEMO", source_name="ASTRA Thermal Demo"),
            DisasterEvent(external_id="DEMO-FL-02", event_type="flood", title="Brahmaputra Basin Monsoon Inundation", severity="CRITICAL", latitude=26.14, longitude=91.73, affected_area_km2=318.0, confidence=0.91, data_mode="DEMO", source_name="ASTRA SAR Demo"),
            DisasterEvent(external_id="DEMO-LS-03", event_type="landslide", title="Western Ghats Slope Saturation Event", severity="MODERATE", latitude=17.92, longitude=73.68, affected_area_km2=6.4, confidence=0.79, data_mode="DEMO", source_name="ASTRA Terrain Demo"),
        ])

    if not db.query(AgriculturalObservation).first():
        db.add_all([
            AgriculturalObservation(zone_name="Nashik Cropland Belt", latitude=19.9975, longitude=73.7898, crop_type="Grapes / Onion", ndvi=0.68, evi=0.51, ndwi=0.16, soil_moisture_pct=36.0, health_status="HEALTHY", irrigation_recommendation="Maintain standard irrigation schedule.", uncertainty_note="±6.5% optical moisture uncertainty", data_mode="DEMO"),
            AgriculturalObservation(zone_name="Marathwada Dryland Zone", latitude=19.8762, longitude=75.3433, crop_type="Cotton / Sorghum", ndvi=0.38, evi=0.27, ndwi=-0.09, soil_moisture_pct=18.5, health_status="MODERATE_STRESS", irrigation_recommendation="Schedule targeted irrigation (15-20 mm) within 48 hours.", uncertainty_note="±6.5% optical moisture uncertainty", data_mode="DEMO"),
        ])

    if not db.query(SolarPlant).first():
        db.add_all([
            SolarPlant(name="Bhadla Solar Park Unit-A", region="Rajasthan, India", latitude=27.5396, longitude=71.9153, capacity_mw=120.0, tilt_deg=26.0, efficiency=0.86),
            SolarPlant(name="Pavagada Solar Array-2", region="Karnataka, India", latitude=14.1011, longitude=77.2797, capacity_mw=80.0, tilt_deg=15.0, efficiency=0.84),
            SolarPlant(name="Mojave Desert PV-4", region="California, USA", latitude=35.0110, longitude=-115.4734, capacity_mw=150.0, tilt_deg=30.0, efficiency=0.87),
        ])

    if not db.query(SpaceObject).first():
        db.add_all([
            SpaceObject(norad_id="25544", name="ISS (ZARYA)", object_type="STATION", altitude_km=418.0, inclination_deg=51.64, velocity_kms=7.66, data_mode="SIMULATED"),
            SpaceObject(norad_id="40697", name="SENTINEL-2A", object_type="SATELLITE", altitude_km=786.0, inclination_deg=98.57, velocity_kms=7.46, data_mode="SIMULATED"),
            SpaceObject(norad_id="42969", name="SENTINEL-5P", object_type="SATELLITE", altitude_km=824.0, inclination_deg=98.74, velocity_kms=7.44, data_mode="SIMULATED"),
            SpaceObject(norad_id="44441", name="CHANDRAYAAN-2 ORBITER", object_type="LUNAR_ORBITER", altitude_km=100.0, inclination_deg=90.0, velocity_kms=1.63, data_mode="SIMULATED"),
            SpaceObject(norad_id="DEB-8812", name="COSMOS-2251 DEB", object_type="DEBRIS", altitude_km=790.0, inclination_deg=74.0, velocity_kms=7.45, data_mode="SIMULATED"),
        ])

    if not db.query(SpaceEvent).first():
        db.add_all([
            SpaceEvent(event_type="SOLAR_FLARE", title="M2.4 Solar Flare (Active Region AR3912)", severity="MODERATE", details={"xray_class": "M2.4", "kp_forecast": 4}, data_mode="DEMO"),
            SpaceEvent(event_type="NEO", title="2026 XR4 Near-Earth Asteroid Flyby", severity="LOW", details={"miss_distance_ld": 8.4, "diameter_m": 140}, data_mode="DEMO"),
        ])

    if not db.query(AIModel).first():
        db.add_all([
            AIModel(name="ASTRA-Atmos-Ensemble-RF-XGB", module="atmosphere", task_type="regression", version="1.0.0", framework="scikit-learn + xgboost"),
            AIModel(name="ASTRA-Disaster-SpectralCV-RF", module="disaster", task_type="classification_and_change_detection", version="1.0.0", framework="scikit-learn + opencv"),
            AIModel(name="ASTRA-Agri-Spectral-RF", module="agriculture", task_type="spectral_classification", version="1.0.0", framework="scikit-learn"),
            AIModel(name="ASTRA-SolarCast-OpticalFlow-RF-XGB", module="energy", task_type="forecasting_and_optimization", version="1.0.0", framework="scikit-learn + xgboost + opencv"),
            AIModel(name="ASTRA-Space-Orbital-LunarCV", module="space", task_type="orbital_analysis_and_lunar_cv", version="1.0.0", framework="numpy + opencv"),
        ])

    if not db.query(Alert).first():
        db.add_all([
            Alert(module="atmosphere", severity="HIGH", title="Elevated PM2.5 Proxy in Delhi NCR", message="Satellite AOD (0.92) & TROPOMI NO2 indicate AQI ~180 (DEMO/HISTORICAL baseline).", latitude=28.61, longitude=77.21, data_mode="HISTORICAL"),
            Alert(module="disaster", severity="CRITICAL", title="Flood Extent Expansion — Brahmaputra Basin", message="SAR/MNDWI water-mask anomaly detected across 318 km² (DEMO).", latitude=26.14, longitude=91.73, data_mode="DEMO"),
            Alert(module="energy", severity="MODERATE", title="Cloud Advection Ramp Warning — Bhadla Unit-A", message="Optical flow indicates 28% cloud cover drift; penalty-aware commitment reduced below P50.", latitude=27.54, longitude=71.92, data_mode="AI_PREDICTION"),
        ])

    db.commit()
