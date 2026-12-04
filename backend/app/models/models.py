from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class RolePermission(Base):
    __tablename__ = "role_permissions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    role_name: Mapped[str] = mapped_column(String(50), unique=True, index=True)
    permissions: Mapped[list] = mapped_column(JSON, default=list)
    description: Mapped[str] = mapped_column(String(255), default="")


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    hashed_password: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(50), default="analyst", index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    sessions: Mapped[list["UserSession"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class UserSession(Base):
    __tablename__ = "user_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_jti: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    ip_address: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)

    user: Mapped["User"] = relationship(back_populates="sessions")


class SatelliteDataSource(Base):
    __tablename__ = "satellite_data_sources"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(150))
    agency: Mapped[str] = mapped_column(String(64))
    status: Mapped[str] = mapped_column(String(32), default="READY")
    requires_api_key: Mapped[bool] = mapped_column(Boolean, default=False)
    attribution: Mapped[str] = mapped_column(String(255), default="")
    last_synced_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class GeographicLocation(Base):
    __tablename__ = "geographic_locations"
    __table_args__ = (Index("ix_geo_lat_lon", "latitude", "longitude"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(150), index=True)
    region: Mapped[str] = mapped_column(String(100), default="")
    country: Mapped[str] = mapped_column(String(100), default="")
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    elevation_m: Mapped[float] = mapped_column(Float, default=0.0)


class SatelliteObservation(Base):
    __tablename__ = "satellite_observations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("satellite_data_sources.id"), index=True)
    location_id: Mapped[Optional[int]] = mapped_column(ForeignKey("geographic_locations.id"), nullable=True)
    module: Mapped[str] = mapped_column(String(50), index=True)
    data_mode: Mapped[str] = mapped_column(String(32), default="DEMO", index=True)
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    payload: Mapped[dict] = mapped_column(JSON, default=dict)


class AirQualityObservation(Base):
    __tablename__ = "air_quality_observations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    location_name: Mapped[str] = mapped_column(String(150), index=True)
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    no2_ug_m3: Mapped[float] = mapped_column(Float)
    so2_ug_m3: Mapped[float] = mapped_column(Float)
    hcho_ug_m3: Mapped[float] = mapped_column(Float)
    aod_550: Mapped[float] = mapped_column(Float, default=0.35)
    estimated_pm25: Mapped[float] = mapped_column(Float)
    estimated_aqi: Mapped[int] = mapped_column(Integer)
    uncertainty_pm25: Mapped[float] = mapped_column(Float, default=5.0)
    data_mode: Mapped[str] = mapped_column(String(32), default="AI_PREDICTION")
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class DisasterEvent(Base):
    __tablename__ = "disaster_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    external_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True, index=True)
    event_type: Mapped[str] = mapped_column(String(50), index=True)  # wildfire, flood, landslide
    title: Mapped[str] = mapped_column(String(200))
    severity: Mapped[str] = mapped_column(String(32), index=True)  # LOW, MODERATE, HIGH, CRITICAL
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    affected_area_km2: Mapped[float] = mapped_column(Float, default=0.0)
    confidence: Mapped[float] = mapped_column(Float, default=0.8)
    data_mode: Mapped[str] = mapped_column(String(32), default="DEMO")
    source_name: Mapped[str] = mapped_column(String(100), default="NASA EONET / Demo")
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class AgriculturalObservation(Base):
    __tablename__ = "agricultural_observations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    zone_name: Mapped[str] = mapped_column(String(150), index=True)
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    crop_type: Mapped[str] = mapped_column(String(80))
    ndvi: Mapped[float] = mapped_column(Float)
    evi: Mapped[float] = mapped_column(Float)
    ndwi: Mapped[float] = mapped_column(Float)
    soil_moisture_pct: Mapped[float] = mapped_column(Float)
    health_status: Mapped[str] = mapped_column(String(40))
    irrigation_recommendation: Mapped[str] = mapped_column(String(255))
    uncertainty_note: Mapped[str] = mapped_column(String(255), default="")
    data_mode: Mapped[str] = mapped_column(String(32), default="DEMO")
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SolarPlant(Base):
    __tablename__ = "solar_plants"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(150), unique=True)
    region: Mapped[str] = mapped_column(String(100))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    capacity_mw: Mapped[float] = mapped_column(Float)
    tilt_deg: Mapped[float] = mapped_column(Float, default=20.0)
    efficiency: Mapped[float] = mapped_column(Float, default=0.84)


class SolarProductionRecord(Base):
    __tablename__ = "solar_production_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    plant_id: Mapped[int] = mapped_column(ForeignKey("solar_plants.id", ondelete="CASCADE"), index=True)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    ghi_w_m2: Mapped[float] = mapped_column(Float)
    cloud_cover_pct: Mapped[float] = mapped_column(Float)
    actual_mw: Mapped[float] = mapped_column(Float)
    data_mode: Mapped[str] = mapped_column(String(32), default="HISTORICAL")


class SolarForecast(Base):
    __tablename__ = "solar_forecasts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    plant_id: Mapped[int] = mapped_column(ForeignKey("solar_plants.id", ondelete="CASCADE"), index=True)
    horizon_minutes: Mapped[int] = mapped_column(Integer)
    predicted_mw: Mapped[float] = mapped_column(Float)
    p10_mw: Mapped[float] = mapped_column(Float)
    p90_mw: Mapped[float] = mapped_column(Float)
    confidence: Mapped[float] = mapped_column(Float)
    model_version: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SolarSchedulingRecommendation(Base):
    __tablename__ = "solar_scheduling_recommendations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    plant_id: Mapped[int] = mapped_column(ForeignKey("solar_plants.id", ondelete="CASCADE"), index=True)
    recommended_commitment_mw: Mapped[float] = mapped_column(Float)
    naive_forecast_mw: Mapped[float] = mapped_column(Float)
    expected_penalty_recommended: Mapped[float] = mapped_column(Float)
    expected_penalty_naive: Mapped[float] = mapped_column(Float)
    penalty_rule_summary: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SpaceObject(Base):
    __tablename__ = "space_objects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    norad_id: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120), index=True)
    object_type: Mapped[str] = mapped_column(String(40))  # SATELLITE, DEBRIS, STATION
    altitude_km: Mapped[float] = mapped_column(Float)
    inclination_deg: Mapped[float] = mapped_column(Float)
    velocity_kms: Mapped[float] = mapped_column(Float)
    data_mode: Mapped[str] = mapped_column(String(32), default="SIMULATED")


class SpaceEvent(Base):
    __tablename__ = "space_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    event_type: Mapped[str] = mapped_column(String(60), index=True)  # SOLAR_FLARE, GEOMAGNETIC, NEO
    title: Mapped[str] = mapped_column(String(200))
    severity: Mapped[str] = mapped_column(String(32))
    details: Mapped[dict] = mapped_column(JSON, default=dict)
    data_mode: Mapped[str] = mapped_column(String(32), default="DEMO")
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AIModel(Base):
    __tablename__ = "ai_models"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)
    module: Mapped[str] = mapped_column(String(50), index=True)
    task_type: Mapped[str] = mapped_column(String(60))
    version: Mapped[str] = mapped_column(String(32))
    framework: Mapped[str] = mapped_column(String(50))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ModelPrediction(Base):
    __tablename__ = "model_predictions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    model_name: Mapped[str] = mapped_column(String(100), index=True)
    module: Mapped[str] = mapped_column(String(50), index=True)
    input_summary: Mapped[dict] = mapped_column(JSON, default=dict)
    output_summary: Mapped[dict] = mapped_column(JSON, default=dict)
    confidence: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class ModelEvaluationRecord(Base):
    __tablename__ = "model_evaluation_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    model_name: Mapped[str] = mapped_column(String(100), index=True)
    dataset_name: Mapped[str] = mapped_column(String(120))
    metrics: Mapped[dict] = mapped_column(JSON, default=dict)
    evaluated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    module: Mapped[str] = mapped_column(String(50), index=True)
    severity: Mapped[str] = mapped_column(String(32), index=True)
    title: Mapped[str] = mapped_column(String(200))
    message: Mapped[str] = mapped_column(Text)
    latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    data_mode: Mapped[str] = mapped_column(String(32), default="AI_PREDICTION")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class UserNotification(Base):
    __tablename__ = "user_notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    alert_id: Mapped[int] = mapped_column(ForeignKey("alerts.id", ondelete="CASCADE"))
    is_read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class HistoricalAnalysisRecord(Base):
    __tablename__ = "historical_analysis_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    module: Mapped[str] = mapped_column(String(50), index=True)
    location_name: Mapped[str] = mapped_column(String(150))
    summary: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    actor_email: Mapped[str] = mapped_column(String(255), default="system", index=True)
    action: Mapped[str] = mapped_column(String(100), index=True)
    resource: Mapped[str] = mapped_column(String(150))
    details: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


# ---------------------------------------------------------------------------
# ASTRA AI V2 ORM MODELS
# ---------------------------------------------------------------------------
class GroundStation(Base):
    __tablename__ = "ground_stations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    min_elevation_deg: Mapped[float] = mapped_column(Float, default=10.0)


class ConjunctionScreeningRecord(Base):
    __tablename__ = "conjunction_screening_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    primary_norad: Mapped[str] = mapped_column(String(32), index=True)
    secondary_norad: Mapped[str] = mapped_column(String(32), index=True)
    min_miss_distance_km: Mapped[float] = mapped_column(Float)
    relative_velocity_kms: Mapped[float] = mapped_column(Float)
    risk_tier: Mapped[str] = mapped_column(String(40))
    data_mode: Mapped[str] = mapped_column(String(32), default="SIMULATED")
    screened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MissionPlanRecord(Base):
    __tablename__ = "mission_plan_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    satellite_name: Mapped[str] = mapped_column(String(100))
    target_name: Mapped[str] = mapped_column(String(120))
    target_lat: Mapped[float] = mapped_column(Float)
    target_lon: Mapped[float] = mapped_column(Float)
    feasibility_score: Mapped[float] = mapped_column(Float)
    cloud_cover_pct: Mapped[float] = mapped_column(Float)
    schedule_summary: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class LunarAnalysisRecord(Base):
    __tablename__ = "lunar_analysis_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    region_name: Mapped[str] = mapped_column(String(120))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    suitability_score: Mapped[float] = mapped_column(Float)
    mean_slope_deg: Mapped[float] = mapped_column(Float)
    boulder_count: Mapped[int] = mapped_column(Integer)
    crater_count: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class OceanObservationRecord(Base):
    __tablename__ = "ocean_observation_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    basin_name: Mapped[str] = mapped_column(String(120), index=True)
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    sst_c: Mapped[float] = mapped_column(Float)
    chlorophyll_mg_m3: Mapped[float] = mapped_column(Float)
    anomaly_flag: Mapped[str] = mapped_column(String(60))
    data_mode: Mapped[str] = mapped_column(String(32), default="DEMO")
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SatelliteTelemetryRecord(Base):
    __tablename__ = "satellite_telemetry_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    satellite_name: Mapped[str] = mapped_column(String(100), index=True)
    battery_v: Mapped[float] = mapped_column(Float)
    bus_temp_c: Mapped[float] = mapped_column(Float)
    power_w: Mapped[float] = mapped_column(Float)
    comms_snr_db: Mapped[float] = mapped_column(Float)
    health_score: Mapped[float] = mapped_column(Float)
    is_anomaly: Mapped[bool] = mapped_column(Boolean, default=False)
    data_mode: Mapped[str] = mapped_column(String(32), default="SIMULATED")
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
