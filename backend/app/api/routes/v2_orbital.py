from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.models import ConjunctionScreeningRecord, MissionPlanRecord
from app.services.orbital_service import (
    fetch_celestrak_catalog,
    plan_mission_and_acquisition,
    propagate_tle_sgp4,
    screen_conjunction_sgp4,
)

router = APIRouter(prefix="/v2/orbital", tags=["V2 Orbital & Mission Planning"])


@router.get("/catalog")
async def get_orbital_catalog():
    cat = await fetch_celestrak_catalog()
    # Attach initial 90-min SGP4 ground tracks for top 5 objects
    enriched = []
    for obj in cat["objects"][:8]:
        track = propagate_tle_sgp4(obj["line1"], obj["line2"], minutes_ahead=90, step_min=5)
        enriched.append({**obj, "track": track})
    return {**cat, "objects": enriched}


class ConjunctionRequest(BaseModel):
    primary_norad: str = "25544"
    secondary_norad: str = "34602"
    avoidance_dv_ms: float = Field(default=0.0, ge=0.0, le=10.0)


@router.post("/conjunction-screen")
async def run_conjunction_screening(payload: ConjunctionRequest, db: Session = Depends(get_db)):
    cat = await fetch_celestrak_catalog()
    by_id = {o["norad_id"]: o for o in cat["objects"]}
    p1 = by_id.get(payload.primary_norad)
    p2 = by_id.get(payload.secondary_norad)
    if not p1 or not p2:
        raise HTTPException(status_code=404, detail="Selected NORAD ID not in catalog")

    res = screen_conjunction_sgp4(p1, p2, avoidance_dv_ms=payload.avoidance_dv_ms)
    db.add(
        ConjunctionScreeningRecord(
            primary_norad=payload.primary_norad,
            secondary_norad=payload.secondary_norad,
            min_miss_distance_km=res["min_miss_distance_km"],
            relative_velocity_kms=res["relative_velocity_kms"],
            risk_tier=res["risk_tier"],
            data_mode="SIMULATED",
        )
    )
    db.commit()
    return res


class MissionPlanRequest(BaseModel):
    norad_id: str = "40697"
    target_name: str = "Mumbai Coastal AOI"
    target_lat: float = 19.076
    target_lon: float = 72.8777


@router.post("/mission-plan")
async def create_mission_plan(payload: MissionPlanRequest, db: Session = Depends(get_db)):
    cat = await fetch_celestrak_catalog()
    by_id = {o["norad_id"]: o for o in cat["objects"]}
    sat = by_id.get(payload.norad_id) or cat["objects"][0]
    plan = await plan_mission_and_acquisition(sat, payload.target_name, payload.target_lat, payload.target_lon)

    db.add(
        MissionPlanRecord(
            satellite_name=plan["satellite"],
            target_name=payload.target_name,
            target_lat=payload.target_lat,
            target_lon=payload.target_lon,
            feasibility_score=plan["acquisition_feasibility_score"],
            cloud_cover_pct=plan["cloud_cover_pct"],
            schedule_summary={"best_pass": plan["best_imaging_window"], "stations": plan["ground_station_passes"]},
        )
    )
    db.commit()
    return plan
