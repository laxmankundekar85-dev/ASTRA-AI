-- Production PostgreSQL + PostGIS Schema for ASTRA AI
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS geographic_locations_geo (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    region VARCHAR(100),
    country VARCHAR(100),
    geom GEOGRAPHY(POINT, 4326) NOT NULL,
    elevation_m DOUBLE PRECISION DEFAULT 0.0
);

CREATE INDEX IF NOT EXISTS idx_geographic_locations_geom
    ON geographic_locations_geo USING GIST (geom);

CREATE TABLE IF NOT EXISTS disaster_events_geo (
    id SERIAL PRIMARY KEY,
    external_id VARCHAR(100),
    event_type VARCHAR(50) NOT NULL,
    title VARCHAR(200) NOT NULL,
    severity VARCHAR(32) NOT NULL,
    geom GEOGRAPHY(POINT, 4326) NOT NULL,
    affected_area_km2 DOUBLE PRECISION DEFAULT 0.0,
    confidence DOUBLE PRECISION DEFAULT 0.8,
    data_mode VARCHAR(32) NOT NULL DEFAULT 'DEMO',
    detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_disaster_events_geom
    ON disaster_events_geo USING GIST (geom);
