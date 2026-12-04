# ASTRA AI Architecture Decisions

1. **Unified Modular Monolith + Shared AI Engine**:
   - `backend/` exposes a versioned REST API (`/api/v1/*`) with shared auth, RBAC, audit logging, and caching.
   - `ai-engine/` houses domain-specific ML/CV pipelines (Atmosphere, Disaster, Agriculture, Energy, Space) with a shared `BaseModelPipeline` contract returning prediction, confidence, uncertainty bounds, feature importance, and evaluation metrics.
2. **Dual Database Strategy (PostGIS + SQLite)**:
   - Production `docker-compose.yml` provisions `postgis/postgis:16-3.4` with geospatial indexing.
   - Local development defaults to SQLite (`astra_ai.db`) with clean SQLAlchemy 2.0 ORM models so all features and tests run out-of-the-box without requiring Docker or PostgreSQL locally.
3. **Strict Data Provenance**:
   - All API responses include `data_mode` (`LIVE`, `HISTORICAL`, `DEMO`, `AI_PREDICTION`, `SIMULATED`), `source_name`, `attribution`, and `limitations`.
   - NASA/ISRO/ESA providers support public unauthenticated endpoints (e.g., NASA EONET, CelesTrak/public orbital elements, Open-Meteo) with graceful fallback to `HISTORICAL` or `DEMO` datasets when keys are unset or offline.
