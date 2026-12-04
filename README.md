# ASTRA AI — Unified Satellite Intelligence & Earth Observation Platform

> **Intelligence Beyond Earth. Insights for Our Planet.**

ASTRA AI is a unified, modular satellite intelligence and Earth observation platform that integrates atmospheric monitoring, disaster detection, agricultural analytics, penalty-aware solar energy forecasting, space situational awareness, and an interactive 3D Earth & Solar System Explorer.

## Architecture Overview

```text
ASTRA AI/
├── frontend/          # React 19 + TypeScript + Vite + Tailwind CSS + Three.js / R3F + MapLibre GL
├── backend/           # FastAPI + Pydantic v2 + SQLAlchemy 2.0 + PostGIS/SQLite + Auth + RBAC
├── ai-engine/         # Shared ML/CV pipelines (Atmosphere, Disaster, Agriculture, Energy, Space)
├── database/          # PostgreSQL + PostGIS schemas & Alembic migrations
├── infrastructure/    # Dockerfiles & deployment configs
└── docs/              # Architecture, API, AI models, and Data source documentation
```

## Core Intelligence Modules

1. **Atmosphere Intelligence**: Satellite NO2/SO2/HCHO/AOD-informed AQI estimation, spatial interpolation for unmonitored regions, 24h forecasting, and uncertainty bounds.
2. **Disaster Intelligence**: Wildfire, flood, and landslide detection, severity classification, before/after comparison, and geographic risk mapping.
3. **Agriculture Intelligence**: NDVI/EVI/NDWI vegetation health indices, crop stress classification, soil moisture estimation, and uncertainty-aware irrigation recommendations.
4. **Solar & Energy Intelligence**: Optical-flow cloud motion tracking, Random Forest / XGBoost 2-hour solar generation forecasting, and a **penalty-aware grid commitment optimizer** with configurable regulatory rules.
5. **Space Intelligence & V2 Orbital Operations**: SGP4 TLE orbital propagation (CelesTrak GP catalog + fallback), 72h conjunction screening & avoidance simulation (`/api/v1/v2/orbital/*`), autonomous satellite mission & acquisition planner, live NOAA SWPC space weather, and `IsolationForest` satellite telemetry anomaly detection.
6. **Earth Digital Twin, Lunar & Ocean Intelligence (V2)**: Interactive 3D Earth Digital Twin (CesiumJS + SSP1-2.6/SSP2-4.5/SSP5-8.5 scenario projection 2020–2050), Lunar surface crater/boulder/slope landing-safety analyzer, Ocean & Coastal SST/chlorophyll/bleaching monitor, Cross-Domain Cascade Intelligence 2.0 graph, and Autonomous Mission Commander.
7. **3D Space Explorer**: Interactive CesiumJS 3D Earth and Three.js / React Three Fiber Solar System Explorer.

## Data Integrity & Provenance

Every observation and prediction in ASTRA AI is explicitly tagged with its provenance:
- `LIVE` — Live public API feed (e.g. NASA EONET, NASA DONKI, Open-Meteo when reachable)
- `HISTORICAL` — Validated historical dataset records
- `DEMO` — Clearly labeled demonstration dataset for offline/unkeyed environments
- `AI_PREDICTION` — Model inference output with confidence & uncertainty metrics
- `SIMULATED` — Educational orbital/3D simulation

## Quick Start (Local Development)

### Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend
```powershell
cd frontend
npm install
npm run dev
```

### Tests
```powershell
cd backend
pytest
```
