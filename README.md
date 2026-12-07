# ASTRA AI — Unified Satellite Intelligence & Earth Observation Platform

> **Intelligence Beyond Earth. Insights for Our Planet.**

ASTRA AI is a **100% live**, fail-closed orbital intelligence and Earth-observation platform combining real-time space telemetry, 3D Earth & Solar System digital twins, satellite imagery overlays, and browser-side SGP4 astrodynamics—with **zero mock data**.

---

## 10 Core Live Modules (3 Sections)

### 1. Earth & Space
- **Overview (`/`)** — Live Mission Control aggregating global hazards (**NASA EONET v3 + USGS Seismic**), atmospheric AQI (**Open-Meteo CAMS**), solar/ocean telemetry (**Open-Meteo Solar + Marine**), space weather (**NOAA SWPC**), a 3D Earth Observation Preview globe, Cross-Domain Cascade Intelligence, and scrollable **Active Intelligence Alerts** (linked from the top-navbar bell).
- **3D Earth Digital Twin (`/earth-3d`)** — CesiumJS 3D globe with real-time **ISS** tracking (`api.wheretheiss.at`, 15s polling), live NASA EONET + USGS hazard pins, today-first **NASA GIBS** satellite layers, click/search **Open-Meteo + OSM Nominatim** point telemetry, and downscaled **CMIP6 HighResMIP (`EC_Earth3P_HR`)** climate projections (`2026–2050` vs. `2025` baseline).
- **Space Explorer (`/explorer`)** — Interactive Three.js / React Three Fiber 3D Solar System featuring a 680-body instanced **Main Asteroid Belt**, live **NASA NeoWs** Near-Earth Asteroid flyby trajectories (color-coded `PHA` vs. `Nominal`), interactive camera & time-warp controls (`1x`, `10x`, `100x`), planetary/NEO telemetry inspector, and live **NASA APOD** with automatic **NASA Image & Video Library** fallback.

### 2. Earth Intelligence
- **Atmosphere AI (`/atmosphere`)** — Live **Open-Meteo CAMS** AQI/PM2.5/AOD, **NASA GIBS** aerosol & cloud overlays, **Draw Air-Shed Boundary** polygon tool, 40 km **Upwind Plume Corridor** with Nominatim reverse-geocoded origin, and **NASA POWER** 30-day atmospheric stagnation/inversion detection.
- **Disaster AI (`/disaster`)** — Live **NASA EONET v3** + **USGS** seismic feeds, **NASA GIBS** pre/post-event imagery comparator, and pixel-level damage estimation.
- **Agriculture AI (`/agriculture`)** — Live agrometeorology, vegetation/soil health indices, NASA GIBS overlays, 7-day operational scheduling, and **Draw Farm Boundary** polygon crop-suitability analysis.
- **Ocean Intelligence (`/ocean`)** — Live **Open-Meteo Marine** sea-surface temperature, wave height, and swell telemetry, **NASA GIBS MUR SST** ocean overlays, offshore basin presets, and **Draw Marine Zone** polygon analysis.
- **Solar & Energy AI (`/energy`)** — Live **Open-Meteo** irradiance (`GTI`/`GHI`), **NASA POWER** 30-day Clear-Sky Index (`CSI`), BESS dispatch & grid tariff optimization, VIIRS/cloud GIBS overlays, and **Draw Solar Park / Rooftop** PV sizing.

### 3. Orbital Operations
- **Space Weather (`/space-weather`)** — 100% live **NOAA SWPC** Planetary K-Index, **DSCOVR L1** Real-Time Solar Wind & IMF (`rtsw_wind_1m.json` / `rtsw_mag_1m.json` + summary fallbacks), NOAA `R/S/G` Space Weather Scales, **GOES** X-Ray flare class, official SWPC alert bulletins, live **NASA SDO** Sun Monitor (`AIA 193 Å`, `AIA 131 Å`, `HMI Magnetogram`), **NOAA OVATION** Aurora Oval viewer, and Operational Impact Matrix.
- **Space Debris Intelligence (`/debris`)** — Live **CelesTrak GP OMM** ingestion (`GROUP=stations`, `COSMOS 2251 DEB`, `FENGYUN 1C DEB`, `SPECIAL=DECAYING`), browser-side **SGP4 propagation** via `satellite.js`, 90-minute conjunction screening & `Δv` avoidance-burn simulator, antimeridian-split **MapLibre GL** ground tracks over Esri World Imagery with pulsing TCA markers, and live Atmospheric Re-Entry Watch table.

---

## Cross-Cutting Platform Capabilities

- **Strict Fail-Closed Live Mode:** Every module fetches live public telemetry directly and displays clean `"Live Feed Unavailable — Retry"` states on network failures instead of synthetic/mock data.
- **Public Explorer vs. Authenticated Operator (`operatorAuth.ts`):** All 10 live dashboards work out-of-the-box in Public Explorer mode; signing in (or registering) as an Operator in `localStorage` unlocks **Save Drawn Zone** (`SavedZonesBar.tsx`) across Agriculture, Atmosphere, Ocean, and Solar AI, custom threshold/key persistence in Settings, and operator-stamped executive PDFs.
- **Executive PDF Briefings (`generateAstraReport.js`):** Branded multi-section PDF reports with KPIs, tables, and `Prepared for: {Operator Name} ({Email})` stamping.
- **Mission Control Settings (`/settings`):** Live 8-provider HTTP latency diagnostics matrix, persistent `localStorage` preferences (language `EN/MR/HI`, GPS/home coordinates, units, 3D quality, custom AQI/Magnitude/Wave/Kp alert sliders, push notifications, webhook tester), WebGL/runtime diagnostics, and JSON/PDF export.
- **Today-First NASA GIBS & Stale-Chunk Recovery:** Satellite date pickers default to today's local date (`getTodayLocalISO()`) using GIBS `default` time segments to avoid blank tiles, while `lazyWithRetry.js` automatically recovers from stale deployment chunks.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, CesiumJS, Three.js / React Three Fiber / Drei, MapLibre GL, Recharts, `satellite.js`, `jspdf`, TensorFlow.js
- **Backend:** FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PostGIS / SQLite (`astra_ai.db`), `sgp4`, `scikit-learn`, `xgboost`, `opencv-python-headless`, `httpx`
- **Live Data Sources:** NASA (EONET v3, GIBS WMTS, POWER, NeoWs, APOD, Image & Video Library, SDO), NOAA SWPC (Kp, DSCOVR RTSW, GOES X-Ray, Scales, Alerts, OVATION), USGS Seismic, Open-Meteo (Weather, CAMS Air Quality, Marine, Climate CMIP6 `EC_Earth3P_HR`), CelesTrak GP OMM, `wheretheiss.at`, OpenStreetMap Nominatim, Esri World Imagery

---

## Quick Start (Local Development)

### Frontend
```powershell
cd frontend
npm install
npm run dev
```

### Production Build Check
```powershell
cd frontend
npm run build
```

### Backend & Tests
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
pytest
```
