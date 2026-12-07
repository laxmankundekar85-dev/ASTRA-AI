# ASTRA AI — Unified Satellite Intelligence & Earth Observation Platform

> **Intelligence Beyond Earth. Insights for Our Planet.**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-R3F-000000?logo=threedotjs&logoColor=white)
![CesiumJS](https://img.shields.io/badge/CesiumJS-3D%20Globe-6CADDF)
![MapLibre GL](https://img.shields.io/badge/MapLibre%20GL-5.2-396CB2)

ASTRA AI is a **100% live**, fail-closed orbital intelligence and Earth-observation platform combining real-time space telemetry, 3D Earth & Solar System digital twins, satellite imagery overlays, and browser-side SGP4 astrodynamics—with **zero mock data**.

---

## Key Engineering Highlights

- **Strict Fail-Closed Live Mode:** Every module fetches live public telemetry directly and displays clean `"Live Feed Unavailable — Retry"` states on upstream failures instead of synthetic or mock fallbacks.
- **Browser-Side SGP4 Astrodynamics:** Real-time orbital propagation via `satellite.js` (`json2satrec`) over live CelesTrak OMM feeds, including 90-minute conjunction screening, `Δv` avoidance-burn simulation, and antimeridian-split ground tracks.
- **Multi-Engine 3D & Geospatial Stack:** CesiumJS 3D Earth Digital Twin, Three.js / React Three Fiber 3D Solar System, and MapLibre GL domain maps layering today-first NASA GIBS WMTS tiles over Esri World Imagery.
- **Operator Role Separation & Executive Reporting:** Public Explorer mode (all 10 live dashboards accessible read-only) vs. Authenticated Operator mode (`operatorAuth.ts`) unlocking **Save Drawn Zone** polygons (`SavedZonesBar.tsx`), custom alert threshold persistence, and operator-stamped `jsPDF` executive briefings (`generateAstraReport.js`).

---

## 10 Core Live Modules (3 Sections)

### 1. Earth & Space
- **Overview (`/`)** — Live Mission Control aggregating global hazards (**NASA EONET v3 + USGS Seismic**), atmospheric AQI (**Open-Meteo CAMS**), solar/ocean telemetry (**Open-Meteo Solar + Marine**), space weather (**NOAA SWPC**), a 3D Earth Observation Preview globe, Cross-Domain Cascade Intelligence, and scrollable **Active Intelligence Alerts** (linked from the top-navbar bell).
- **3D Earth Digital Twin (`/earth-3d`)** — CesiumJS 3D globe with real-time **ISS** tracking (`api.wheretheiss.at`, 15s polling), live NASA EONET + USGS hazard pins, today-first **NASA GIBS** satellite layers, click/search **Open-Meteo + OSM Nominatim** point telemetry, and downscaled **CMIP6 HighResMIP (`EC_Earth3P_HR`)** climate projections (`2026–2050` vs. `2025` baseline).
- **Space Explorer (`/explorer`)** — Interactive Three.js / React Three Fiber 3D Solar System featuring a 680-body instanced **Main Asteroid Belt**, top 6 live **NASA NeoWs** Near-Earth Asteroid flyby trajectories (color-coded `PHA` vs. `Nominal`), interactive camera & time-warp controls (`1x`, `10x`, `100x`), planetary/NEO telemetry inspector, and live **NASA APOD** with automatic **NASA Image & Video Library** fallback.

### 2. Earth Intelligence
- **Atmosphere AI (`/atmosphere`)** — Live **Open-Meteo CAMS** AQI/PM2.5/AOD, **NASA GIBS** aerosol & cloud overlays, **Draw Air-Shed Boundary** polygon tool, 40 km **Upwind Plume Corridor** with Nominatim reverse-geocoded origin, and **NASA POWER** 30-day atmospheric stagnation/inversion detection.
- **Disaster AI (`/disaster`)** — Live **NASA EONET v3** + **USGS** seismic feeds, **NASA GIBS** pre/post-event imagery comparator, and pixel-level damage estimation.
- **Agriculture AI (`/agriculture`)** — Live agrometeorology, vegetation/soil health indices, NASA GIBS overlays, 7-day operational scheduling, and **Draw Farm Boundary** polygon crop-suitability analysis.
- **Ocean Intelligence (`/ocean`)** — Live **Open-Meteo Marine** sea-surface temperature, wave height, and swell telemetry, **NASA GIBS MUR SST** ocean overlays, offshore basin presets, and **Draw Marine Zone** polygon analysis.
- **Solar & Energy AI (`/energy`)** — Live **Open-Meteo** irradiance (`GTI`/`GHI`), **NASA POWER** 30-day Clear-Sky Index (`CSI`), BESS dispatch & grid tariff optimization, VIIRS/cloud GIBS overlays, and **Draw Solar Park / Rooftop** PV sizing.

### 3. Orbital Operations
- **Space Weather (`/space-weather`)** — 100% live **NOAA SWPC** Planetary K-Index, **DSCOVR L1** Real-Time Solar Wind & IMF (`rtsw_wind_1m.json` / `rtsw_mag_1m.json` + summary fallbacks), NOAA `R/S/G` Space Weather Scales, **GOES** X-Ray flare class, official SWPC alert bulletins, live **NASA SDO** Sun Monitor (`AIA 193 Å`, `AIA 131 Å`, `HMI Magnetogram`), **NOAA OVATION** Aurora Oval viewer, and Operational Impact Matrix.
- **Space Debris Intelligence (`/debris`)** — Live **CelesTrak GP OMM** ingestion (`GROUP=stations`, `COSMOS 2251 DEB`, `FENGYUN 1C DEB`, `SPECIAL=DECAYING`), browser-side **SGP4 propagation** via `satellite.js`, 90-minute conjunction screening & `Δv` avoidance-burn simulator, antimeridian-split **MapLibre GL** ground tracks over Esri World Imagery with pulsing TCA markers, and live Atmospheric Re-Entry Watch table.

### Mission Control & Settings (`/settings`)
- Live 8-provider HTTP latency diagnostics matrix (`NASA EONET v3`, `USGS Seismic`, `Open-Meteo CAMS`, `Open-Meteo Marine`, `Open-Meteo Solar`, `NASA POWER`, `NOAA SWPC`, `wheretheiss.at`).
- Persistent `localStorage` preferences: briefing/voice language (`English`, `मराठी`, `हिंदी`), GPS/home coordinates, units, auto-refresh interval, 3D graphics quality, custom alert threshold sliders (`AQI`, `Magnitude`, `Wave Height`, `Kp`), browser push notifications, webhook tester, WebGL/runtime diagnostics, and JSON/PDF export.

---

## Project Structure & Documentation

```text
ASTRA AI/
├── frontend/          # React 19 + TypeScript + Vite 6 + Tailwind v4 SPA (Vercel-ready)
├── backend/           # FastAPI + Pydantic v2 + SQLAlchemy 2.0 + Alembic + sgp4
├── ai-engine/         # Domain ML/CV pipelines (Atmosphere, Disaster, Agriculture, Energy, Space)
├── database/          # PostgreSQL + PostGIS schemas & migrations
├── infrastructure/    # Dockerfiles & deployment configs
└── docs/              # Architecture & Earth imagery documentation
```

- [Architecture Overview](docs/architecture/ARCHITECTURE.md)
- [Satellite Imagery & GIBS Providers](docs/data-sources/EARTH_IMAGERY.md)
- [Implementation Status](IMPLEMENTATION_STATUS.md)

---

## Tech Stack

- **Frontend:** React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, CesiumJS, Three.js / React Three Fiber / Drei, MapLibre GL, Recharts, `satellite.js`, `jspdf`, TensorFlow.js
- **Backend:** FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PostGIS / SQLite (`astra_ai.db`), `sgp4`, `scikit-learn`, `xgboost`, `opencv-python-headless`, `httpx`
- **Live Public APIs:** NASA (EONET v3, GIBS WMTS, POWER, NeoWs, APOD, Image & Video Library, SDO), NOAA SWPC (Kp, DSCOVR RTSW, GOES X-Ray, Scales, Alerts, OVATION), USGS Seismic, Open-Meteo (Weather, CAMS Air Quality, Marine, Climate CMIP6 `EC_Earth3P_HR`), CelesTrak GP OMM, `wheretheiss.at`, OpenStreetMap Nominatim, Esri World Imagery

---

## Quick Start (Local Development)

### 1. Environment Configuration
All core live public telemetry feeds work with **zero API keys required**. For optional backend overrides (`NASA_API_KEY`, `NASA_FIRMS_MAP_KEY`, database URL), copy the template:
```powershell
Copy-Item .env.example backend\.env
```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev
```
Production build verification:
```powershell
cd frontend
npm run build
```

### 3. Backend & Tests
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
pytest
```

### 4. Docker Compose (Optional Full Stack + PostGIS)
```powershell
docker compose up --build
```

### 5. Operator Mode Quick Credentials
Public Explorer mode works immediately without login. To test Authenticated Operator features (**Save Drawn Zone**, saving custom Settings thresholds, and Operator-stamped PDFs), click **Sign In** in the top-right navbar and use **Quick Fill Operator Credentials** (or create a new operator account):
- **Email:** `commander@astra-ai.org`
- **Password:** `Astra@2026`

---

## Author
- **Laxman Kundekar** — [GitHub (@laxmankundekar85-dev)](https://github.com/laxmankundekar85-dev/ASTRA-AI)
