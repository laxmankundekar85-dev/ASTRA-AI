# ASTRA AI Architecture Decisions

## 1. Unified Modular Monolith & Live Browser Telemetry
```text
ASTRA AI/
├── frontend/          # React 19 + TypeScript + Vite 6 + Tailwind v4
│   ├── src/layouts/   # MissionLayout (3-section 10-module sidebar, Ctrl+K, Top Navbar)
│   ├── src/pages/     # OverviewPage, Earth3DPage, SettingsPage
│   ├── src/modules/   # atmosphere, disaster, agriculture, energy, explorer, v2 (ocean, space-weather, debris)
│   ├── src/globe/     # EarthGlobe3D (CesiumJS), SolarSystem3D (Three.js / R3F)
│   └── src/utils/     # operatorAuth.ts, missionSettings.ts, generateAstraReport.js, dateHelpers.js, lazyWithRetry.js
├── backend/           # FastAPI + Pydantic v2 + SQLAlchemy 2.0 + Alembic + sgp4
├── ai-engine/         # Domain ML/CV pipelines (Atmosphere, Disaster, Agriculture, Energy, Space)
├── database/          # PostgreSQL + PostGIS schemas & migrations
├── infrastructure/    # Dockerfiles & deployment configs
└── docs/              # Architecture & Earth imagery documentation
```

## 2. Streamlined 10-Module Navigation & Safe Routing
- **Earth & Space:** `Overview` (`/`), `3D Earth Digital Twin` (`/earth-3d`), `Space Explorer` (`/explorer`)
- **Earth Intelligence:** `Atmosphere AI` (`/atmosphere`), `Disaster AI` (`/disaster`), `Agriculture AI` (`/agriculture`), `Ocean Intelligence` (`/ocean`), `Solar & Energy AI` (`/energy`)
- **Orbital Operations:** `Space Weather` (`/space-weather`), `Space Debris Intelligence` (`/debris`)
- **Mission Control:** `Settings` (`/settings`, accessible from sidebar and top navbar) and `ASTRA Mission Commander` drawer. Legacy/removed routes redirect cleanly to `/`.

## 3. Strict Fail-Closed Live Mode & External Integrations
ASTRA AI operates in **Strict Fail-Closed Live Mode** without synthetic/mock fallbacks. On network or upstream errors, modules render explicit `"Live Feed Unavailable — Retry"` states:
- **NASA:** EONET v3 (global hazards), GIBS WMTS (today-first `default` time segment via `dateHelpers.js`), POWER (30-day baselines & CSI), NeoWs (asteroid close approaches), APOD & Image/Video Library (`images-api.nasa.gov`), SDO (`AIA 193/131 Å`, `HMI Magnetogram`).
- **NOAA SWPC:** Planetary K-Index, DSCOVR Real-Time Solar Wind (`rtsw_wind_1m.json`, `rtsw_mag_1m.json` + summary fallbacks), NOAA `R/S/G` Scales, GOES X-Ray Flux, official SWPC Bulletins, OVATION Aurora Oval.
- **Open-Meteo:** Weather Forecast, CAMS Air Quality, Marine Waves/SST, CMIP6 HighResMIP Climate (`EC_Earth3P_HR`).
- **Orbital & Geolocation:** CelesTrak GP OMM (`stations`, `COSMOS 2251 DEB`, `FENGYUN 1C DEB`, `SPECIAL=DECAYING`) propagated in-browser with `satellite.js` SGP4, `api.wheretheiss.at` (ISS live telemetry), USGS Seismic (`4.5_day.geojson`), OSM Nominatim geocoding, and Esri World Imagery basemaps.

## 4. Client Persistence: Operator Auth, Saved Zones & Settings
- **Operator Auth (`operatorAuth.ts`):** `localStorage`-backed session and account store (with pre-seeded `commander@astra-ai.org`) separating read-only **Public Explorer** mode from **Authenticated Operator** mode.
- **Saved Drawn Zones (`SavedZonesBar.tsx`):** Operators can save and reload custom GeoJSON/polygon boundaries across Agriculture, Atmosphere, Ocean, and Solar AI.
- **Mission Control Settings (`missionSettings.ts`):** Persists briefing language (`en`/`mr`/`hi`), home/GPS coordinates, units, refresh interval, 3D graphics quality, custom alert thresholds (AQI, Magnitude, Wave Height, Kp), webhook URLs, and optional API key overrides, paired with live 8-provider HTTP latency diagnostics.
- **Executive Reporting (`generateAstraReport.js`):** Client-side `jsPDF` + `autoTable` briefings stamped with the active operator's name and email when signed in.

## 5. Dual Database Strategy (PostGIS + SQLite)
- Production `docker-compose.yml` provisions `postgis/postgis:16-3.4` with geospatial indexing.
- Local backend development defaults to SQLite (`astra_ai.db`) with SQLAlchemy 2.0 ORM models and Alembic migrations.
