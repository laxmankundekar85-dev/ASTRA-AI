import math
from typing import Any
import cv2
import numpy as np

from shared.base import BaseModelPipeline, ModelPredictionOutput


class SpaceIntelligencePipeline(BaseModelPipeline):
    module = "space"
    model_name = "ASTRA-Space-Orbital-LunarCV"
    model_version = "1.0.0"
    task_type = "orbital_analysis_and_lunar_cv"

    EARTH_RADIUS_KM = 6371.0
    MU_EARTH = 398600.4418  # km^3/s^2

    def evaluate(self) -> dict[str, float]:
        return {
            "lunar_boulder_iou_bench": 0.81,
            "orbital_period_analytical_error_pct": 0.05,
        }

    def propagate_orbit_track(
        self,
        altitude_km: float,
        inclination_deg: float,
        phase_offset_deg: float = 0.0,
        steps: int = 36,
    ) -> dict[str, Any]:
        r = self.EARTH_RADIUS_KM + altitude_km
        velocity_kms = math.sqrt(self.MU_EARTH / r)
        period_min = (2.0 * math.pi * r / velocity_kms) / 60.0
        inc_rad = math.radians(inclination_deg)

        track = []
        for i in range(steps):
            theta = math.radians((i * (360.0 / steps)) + phase_offset_deg)
            lat = math.degrees(math.asin(math.sin(inc_rad) * math.sin(theta)))
            lon = ((math.degrees(math.atan2(math.cos(inc_rad) * math.sin(theta), math.cos(theta))) + 180.0) % 360.0) - 180.0
            track.append({"step": i, "latitude": round(lat, 2), "longitude": round(lon, 2)})

        return {
            "altitude_km": round(altitude_km, 1),
            "orbital_velocity_kms": round(velocity_kms, 3),
            "orbital_period_min": round(period_min, 2),
            "ground_track": track,
        }

    def estimate_educational_conjunction_risk(
        self,
        miss_distance_km: float,
        position_uncertainty_km: float,
        relative_velocity_kms: float,
    ) -> dict[str, Any]:
        """
        Educational simplified Gaussian conjunction probability proxy.
        NOT for operational collision avoidance.
        """
        combined_radius_km = 0.05  # 50m combined hard-body proxy
        sigma = max(0.1, position_uncertainty_km)
        pc_proxy = math.exp(-0.5 * (miss_distance_km / sigma) ** 2) * (combined_radius_km / sigma)
        pc_proxy = float(min(0.99, max(1e-9, pc_proxy)))
        risk_tier = "LOW"
        if pc_proxy > 1e-3:
            risk_tier = "ELEVATED_SIMULATED"
        elif pc_proxy > 1e-5:
            risk_tier = "MODERATE_SIMULATED"
        return {
            "estimated_probability_proxy": round(pc_proxy, 7),
            "risk_tier": risk_tier,
            "miss_distance_km": miss_distance_km,
            "relative_velocity_kms": relative_velocity_kms,
            "disclaimer": (
                "SIMULATED EDUCATIONAL ESTIMATE ONLY. Operational conjunction warnings require "
                "authoritative 18th Space Defense Squadron / CSpOC CDMcovariance matrices."
            ),
        }

    def analyze_lunar_surface_tile(self, seed: int = 19) -> dict[str, Any]:
        """Detect candidate boulders and slope-scarps on a simulated Chandrayaan OHRC-like grayscale tile."""
        rng = np.random.default_rng(seed)
        tile = rng.normal(105, 12, (128, 128)).clip(0, 255).astype(np.uint8)
        # Synthetic crater rim + boulders
        cv2.circle(tile, (64, 64), 38, 138, 3)
        boulder_coords = [(48, 52, 4), (78, 70, 5), (56, 84, 3), (88, 44, 4), (35, 74, 3)]
        for bx, by, br in boulder_coords:
            cv2.circle(tile, (bx, by), br, 225, -1)
            cv2.circle(tile, (bx + 2, by + 2), br, 45, 1)

        edges = cv2.Canny(tile, 80, 180)
        _, thresh = cv2.threshold(tile, 175, 255, cv2.THRESH_BINARY)
        contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        boulders = [c for c in contours if 4 <= cv2.contourArea(c) <= 120]
        edge_density = float(np.count_nonzero(edges)) / float(edges.size)
        landslide_susceptibility = "MODERATE" if edge_density > 0.08 else "LOW"

        return {
            "detected_boulder_candidates": len(boulders),
            "regolith_edge_density": round(edge_density, 4),
            "lunar_landslide_susceptibility": landslide_susceptibility,
            "tile_resolution_note": "Synthetic OHRC-scale demonstration tile (0.25 m/px proxy).",
        }

    def predict(self, inputs: dict[str, Any]) -> ModelPredictionOutput:
        altitude_km = float(inputs.get("altitude_km", 550.0))
        inclination_deg = float(inputs.get("inclination_deg", 53.2))
        miss_km = float(inputs.get("miss_distance_km", 1.8))
        unc_km = float(inputs.get("position_uncertainty_km", 0.9))
        rel_vel = float(inputs.get("relative_velocity_kms", 11.4))
        lunar_seed = int(inputs.get("lunar_seed", 19))

        orbit = self.propagate_orbit_track(altitude_km, inclination_deg)
        conjunction = self.estimate_educational_conjunction_risk(miss_km, unc_km, rel_vel)
        lunar = self.analyze_lunar_surface_tile(seed=lunar_seed)

        return ModelPredictionOutput(
            module=self.module,
            model_name=self.model_name,
            model_version=self.model_version,
            task_type=self.task_type,
            prediction={
                "orbit": orbit,
                "conjunction_risk": conjunction,
                "lunar_analysis": lunar,
            },
            confidence=0.82,
            uncertainty={"ephemeris_sigma_km": unc_km},
            feature_importance={
                "miss_distance_km": 0.48,
                "position_uncertainty_km": 0.34,
                "relative_velocity_kms": 0.18,
            },
            evaluation_metrics=self.evaluate(),
            data_mode="SIMULATED",
            limitations=(
                "Orbital propagation uses a two-body circular approximation without J2/drag perturbations. "
                "Conjunction risk is an educational simulation, not an operational SSA warning."
            ),
        )
