from fastapi.testclient import TestClient
from app.main import app


def test_health_and_dashboard():
    with TestClient(app) as client:
        r = client.get("/health")
        assert r.status_code == 200
        assert r.json()["status"] == "healthy"

        dash = client.get("/api/v1/overview/dashboard")
        assert dash.status_code == 200
        data = dash.json()
        assert "data_sources" in data
        assert "summary" in data
        assert len(data["summary"]["solar_plants"]) >= 1

        cross = client.get("/api/v1/overview/cross-module")
        assert cross.status_code == 200
        assert len(cross.json()["correlations"]) >= 3

        metrics = client.get("/api/v1/overview/ai-analytics")
        assert metrics.status_code == 200
        assert len(metrics.json()["models"]) == 5


def test_auth_flow():
    with TestClient(app) as client:
        reg = client.post(
            "/api/v1/auth/register",
            json={
                "email": "pytest.analyst@astra-ai.org",
                "full_name": "Pytest Analyst",
                "password": "SecurePassword123!",
            },
        )
        assert reg.status_code in (201, 400)

        login = client.post(
            "/api/v1/auth/login",
            json={"email": "commander@astra-ai.org", "password": "AstraMission2026!"},
        )
        assert login.status_code == 200
        token = login.json()["access_token"]

        me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.json()["role"] == "admin"


def test_ai_module_pipelines():
    with TestClient(app) as client:
        atmos = client.post(
            "/api/v1/modules/atmosphere/predict",
            json={"location_name": "Mumbai", "no2_ug_m3": 48, "aod_550": 0.62},
        )
        assert atmos.status_code == 200
        assert atmos.json()["prediction"]["estimated_aqi"] > 0
        assert len(atmos.json()["prediction"]["forecast_24h"]) == 24

        dis = client.post(
            "/api/v1/modules/disaster/analyze",
            json={"dnbr": 0.62, "thermal_k": 342.0, "ndvi_drop": 0.4},
        )
        assert dis.status_code == 200
        assert dis.json()["prediction"]["hazard_class"] == "WILDFIRE"

        agri = client.post(
            "/api/v1/modules/agriculture/analyze",
            json={"ndvi": 0.28, "evi": 0.18, "ndwi": -0.2, "soil_moisture_pct": 12.0, "lst_c": 39.0},
        )
        assert agri.status_code == 200
        assert agri.json()["prediction"]["health_status"] == "SEVERE_STRESS"

        energy = client.post(
            "/api/v1/modules/energy/forecast-optimize",
            json={
                "plant_id": 1,
                "cloud_cover_pct": 35.0,
                "under_gen_penalty_per_mwh": 150.0,
                "over_gen_penalty_per_mwh": 40.0,
                "tolerance_band_pct": 8.0,
            },
        )
        assert energy.status_code == 200
        ep = energy.json()["prediction"]
        assert len(ep["forecast_2h"]) == 8
        assert ep["schedule_optimization"]["recommended_commitment_mw"] > 0

        space = client.post(
            "/api/v1/modules/space/analyze",
            json={"altitude_km": 550.0, "inclination_deg": 53.2, "miss_distance_km": 1.2},
        )
        assert space.status_code == 200
        assert space.json()["data_mode"] == "SIMULATED"
        assert space.json()["prediction"]["lunar_analysis"]["detected_boulder_candidates"] >= 1


def test_pdf_export():
    with TestClient(app) as client:
        pdf = client.post("/api/v1/reports/export-pdf", json={"location": "Pune", "module": "energy"})
        assert pdf.status_code == 200
        assert pdf.headers["content-type"] == "application/pdf"


def test_v2_orbital_and_science_endpoints():
    with TestClient(app) as client:
        cat = client.get("/api/v1/v2/orbital/catalog")
        assert cat.status_code == 200
        assert len(cat.json()["objects"]) >= 3

        conj = client.post(
            "/api/v1/v2/orbital/conjunction-screen",
            json={"primary_norad": "25544", "secondary_norad": "34602", "avoidance_dv_ms": 1.5},
        )
        assert conj.status_code == 200
        assert conj.json()["min_miss_distance_km"] > 0

        plan = client.post(
            "/api/v1/v2/orbital/mission-plan",
            json={"norad_id": "40697", "target_name": "Mumbai", "target_lat": 19.076, "target_lon": 72.8777},
        )
        assert plan.status_code == 200
        assert 0 <= plan.json()["acquisition_feasibility_score"] <= 100

        twin = client.post(
            "/api/v1/v2/digital-twin/simulate",
            json={"region_name": "India", "target_year": 2040, "emissions_scenario": "SSP2-4.5"},
        )
        assert twin.status_code == 200
        assert twin.json()["data_mode"] == "SIMULATED"

        lunar = client.post("/api/v1/v2/lunar/analyze?region_id=shiv_shakti")
        assert lunar.status_code == 200
        assert lunar.json()["suitability_score"] > 0

        ocean = client.get("/api/v1/v2/ocean/intelligence?basin_id=arabian_sea")
        assert ocean.status_code == 200
        assert ocean.json()["selected"]["sst_c"] > 0

        sw = client.get("/api/v1/v2/space-weather/live")
        assert sw.status_code == 200
        assert len(sw.json()["kp_series"]) >= 3

        health_fault = client.post(
            "/api/v1/v2/satellite-health/analyze",
            json={"satellite_name": "SENTINEL-2A", "battery_v": 24.1, "bus_temp_c": 58.0, "power_w": 560.0, "comms_snr_db": 7.5},
        )
        assert health_fault.status_code == 200
        assert health_fault.json()["is_anomaly"] is True

        cas = client.get("/api/v1/v2/cascade/graph?trigger=wildfire_central_india")
        assert cas.status_code == 200
        assert len(cas.json()["nodes"]) >= 3

        cmd = client.post("/api/v1/v2/commander/execute", json={"command": "Track satellite conjunction risks in LEO"})
        assert cmd.status_code == 200
        assert "screen_conjunction_sgp4" in cmd.json()["tools_executed"]
