from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.models import LunarAnalysisRecord, OceanObservationRecord, SatelliteTelemetryRecord
from app.services.orbital_service import fetch_celestrak_catalog, screen_conjunction_sgp4
from app.services.v2_science_services import (
    LUNAR_REGIONS,
    analyze_lunar_region,
    analyze_satellite_health,
    build_cascade_graph,
    fetch_space_weather_live,
    get_ocean_intelligence,
    simulate_earth_digital_twin,
)

router = APIRouter(prefix="/v2", tags=["V2 Earth, Lunar, Ocean & Autonomous Intelligence"])


class DigitalTwinRequest(BaseModel):
    region_name: str = "India & South Asia"
    target_year: int = Field(default=2035, ge=2020, le=2050)
    emissions_scenario: str = "SSP2-4.5"


@router.post("/digital-twin/simulate")
def digital_twin_simulate(payload: DigitalTwinRequest):
    return simulate_earth_digital_twin(
        region_name=payload.region_name,
        target_year=payload.target_year,
        emissions_scenario=payload.emissions_scenario,
    )


@router.get("/lunar/regions")
def list_lunar_regions():
    return {"regions": LUNAR_REGIONS}


@router.post("/lunar/analyze")
def lunar_analyze(region_id: str = "shiv_shakti", db: Session = Depends(get_db)):
    res = analyze_lunar_region(region_id)
    db.add(
        LunarAnalysisRecord(
            region_name=res["name"],
            latitude=res["lat"],
            longitude=res["lon"],
            suitability_score=res["suitability_score"],
            mean_slope_deg=res["mean_slope_deg"],
            boulder_count=res["boulder_count"],
            crater_count=res["crater_count"],
        )
    )
    db.commit()
    return res


@router.get("/ocean/intelligence")
def ocean_intelligence(basin_id: str | None = None, db: Session = Depends(get_db)):
    res = get_ocean_intelligence(basin_id)
    sel = res["selected"]
    if not db.query(OceanObservationRecord).filter(OceanObservationRecord.basin_name == sel["name"]).first():
        db.add(
            OceanObservationRecord(
                basin_name=sel["name"],
                latitude=sel["lat"],
                longitude=sel["lon"],
                sst_c=sel["sst_c"],
                chlorophyll_mg_m3=sel["chl"],
                anomaly_flag=sel["anomaly"],
                data_mode="DEMO",
            )
        )
        db.commit()
    return res


@router.get("/space-weather/live")
async def space_weather_live():
    return await fetch_space_weather_live()


class SatHealthRequest(BaseModel):
    satellite_name: str = "SENTINEL-2A"
    battery_v: float = 28.1
    bus_temp_c: float = 26.0
    power_w: float = 415.0
    comms_snr_db: float = 16.2


@router.post("/satellite-health/analyze")
def satellite_health_analyze(payload: SatHealthRequest, db: Session = Depends(get_db)):
    res = analyze_satellite_health(
        satellite_name=payload.satellite_name,
        battery_v=payload.battery_v,
        bus_temp_c=payload.bus_temp_c,
        power_w=payload.power_w,
        comms_snr_db=payload.comms_snr_db,
    )
    db.add(
        SatelliteTelemetryRecord(
            satellite_name=payload.satellite_name,
            battery_v=payload.battery_v,
            bus_temp_c=payload.bus_temp_c,
            power_w=payload.power_w,
            comms_snr_db=payload.comms_snr_db,
            health_score=res["health_score"],
            is_anomaly=res["is_anomaly"],
            data_mode="SIMULATED",
        )
    )
    db.commit()
    return res


@router.get("/cascade/graph")
def cascade_graph(trigger: str = "wildfire_central_india"):
    return build_cascade_graph(trigger)


class CommanderRequest(BaseModel):
    command: str


@router.post("/commander/execute")
async def execute_autonomous_commander(payload: CommanderRequest):
    cmd = payload.command.lower()
    tools_used = []
    findings = []
    provenance = []
    route = "/"

    if "lunar" in cmd or "moon" in cmd or "landing" in cmd:
        lunar = analyze_lunar_region("shiv_shakti")
        tools_used.append("lunar_analysis_service")
        findings.append(f"Region: {lunar['name']} • Suitability: {lunar['suitability_score']}/100 ({lunar['hazard_class']})")
        findings.append(f"Mean Slope: {lunar['mean_slope_deg']}° • Boulders: {lunar['boulder_count']} • Craters: {lunar['crater_count']}")
        provenance.append("SIMULATED (OpenCV Lunar DEM/OHRC-scale tile)")
        route = "/lunar"
    elif "debris" in cmd or "conjunction" in cmd or "collision" in cmd or "orbit" in cmd:
        cat = await fetch_celestrak_catalog()
        p1, p2 = cat["objects"][0], cat["objects"][-1]
        conj = screen_conjunction_sgp4(p1, p2)
        tools_used.extend(["fetch_celestrak_catalog", "screen_conjunction_sgp4"])
        findings.append(f"Screened {p1['name']} vs {p2['name']} via SGP4")
        findings.append(f"Min Miss Distance: {conj['min_miss_distance_km']} km at T+{conj['tca_minutes']} min ({conj['risk_tier']})")
        provenance.append(f"{cat['data_mode']} TLE + SIMULATED SGP4 Screening")
        route = "/debris"
    elif "ocean" in cmd or "coral" in cmd or "sea" in cmd:
        oc = get_ocean_intelligence("bay_of_bengal")
        sel = oc["selected"]
        tools_used.append("ocean_intelligence_service")
        findings.append(f"{sel['name']}: SST {sel['sst_c']}°C, Chlorophyll {sel['chl']} mg/m³ ({sel['anomaly']})")
        provenance.append("DEMO (OceanColor / Copernicus Marine Baseline)")
        route = "/ocean"
    elif "space weather" in cmd or "solar flare" in cmd or "geomagnetic" in cmd:
        sw = await fetch_space_weather_live()
        tools_used.append("space_weather_service (NOAA SWPC)")
        findings.append(f"Latest Kp Index: {sw['latest_kp']} ({sw['storm_scale']}) • LEO Drag Risk: {sw['leo_drag_and_comms_risk']}")
        provenance.append(f"{sw['data_mode']} ({sw['source_name']})")
        route = "/space-weather"
    else:
        cas = build_cascade_graph("monsoon_flood" if "flood" in cmd or "mumbai" in cmd else "wildfire_central_india")
        tools_used.append("cascade_intelligence_service")
        findings = [f"{n['domain']}: {n['label']} (Impact {n['impact_pct']}%)" for n in cas["nodes"]]
        provenance.append("AI_PREDICTION (Multi-Domain Cascade Graph)")
        route = "/cascade"

    return {
        "command": payload.command,
        "tools_executed": tools_used,
        "findings": findings,
        "provenance": provenance,
        "recommended_route": route,
    }
