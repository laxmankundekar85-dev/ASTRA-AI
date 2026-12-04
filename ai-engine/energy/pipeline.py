import math
from typing import Any
import cv2
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from xgboost import XGBRegressor

from shared.base import BaseModelPipeline, ModelPredictionOutput


class SolarEnergyPipeline(BaseModelPipeline):
    module = "energy"
    model_name = "ASTRA-SolarCast-OpticalFlow-RF-XGB"
    model_version = "1.0.0"
    task_type = "forecasting_and_optimization"

    FEATURE_NAMES = [
        "clear_sky_ghi_w_m2",
        "cloud_cover_pct",
        "cloud_drift_speed_ms",
        "ambient_temp_c",
        "humidity_pct",
        "solar_zenith_deg",
    ]

    def __init__(self) -> None:
        self._rf: RandomForestRegressor | None = None
        self._xgb: XGBRegressor | None = None
        self._metrics: dict[str, float] = {}
        self._train()

    def _train(self) -> None:
        rng = np.random.default_rng(303)
        n = 1000
        clear_ghi = rng.uniform(220.0, 1020.0, n)
        cloud_pct = rng.uniform(0.0, 95.0, n)
        cloud_drift = rng.uniform(0.5, 18.0, n)
        temp = rng.uniform(14.0, 44.0, n)
        humidity = rng.uniform(18.0, 90.0, n)
        zenith = rng.uniform(8.0, 72.0, n)

        # Transmittance factor & temperature derating
        cloud_transmittance = 1.0 - 0.78 * ((cloud_pct / 100.0) ** 1.25)
        effective_ghi = clear_ghi * np.clip(cloud_transmittance, 0.12, 1.0)
        temp_derate = 1.0 - 0.004 * np.maximum(0.0, temp - 25.0)
        # Normalized capacity factor (0..1 per MW)
        cf = np.clip((effective_ghi / 1000.0) * temp_derate * 0.88 + rng.normal(0.0, 0.03, n), 0.02, 0.96)

        X = np.column_stack([clear_ghi, cloud_pct, cloud_drift, temp, humidity, zenith])
        X_train, X_test, y_train, y_test = train_test_split(X, cf, test_size=0.2, random_state=303)

        self._rf = RandomForestRegressor(n_estimators=85, max_depth=10, random_state=303, n_jobs=1)
        self._xgb = XGBRegressor(
            n_estimators=95,
            max_depth=5,
            learning_rate=0.07,
            random_state=303,
            n_jobs=1,
            verbosity=0,
        )
        self._rf.fit(X_train, y_train)
        self._xgb.fit(X_train, y_train)

        preds = 0.45 * self._rf.predict(X_test) + 0.55 * self._xgb.predict(X_test)
        self._metrics = {
            "mae_cf": round(float(mean_absolute_error(y_test, preds)), 4),
            "rmse_cf": round(float(math.sqrt(mean_squared_error(y_test, preds))), 4),
            "r2": round(float(r2_score(y_test, preds)), 4),
        }

    def evaluate(self) -> dict[str, float]:
        return dict(self._metrics)

    def estimate_cloud_optical_flow(self, cloud_cover_pct: float, drift_hint_ms: float = 6.5) -> dict[str, Any]:
        """Compute Farneback dense optical flow on consecutive synthetic cloud-IR frames."""
        rng = np.random.default_rng(int(cloud_cover_pct * 10) + 11)
        frame1 = np.zeros((64, 64), dtype=np.uint8)
        n_blobs = max(2, int(cloud_cover_pct / 12.0))
        centers = []
        for _ in range(n_blobs):
            cx, cy = int(rng.integers(10, 50)), int(rng.integers(10, 50))
            r = int(rng.integers(5, 13))
            centers.append((cx, cy, r))
            cv2.circle(frame1, (cx, cy), r, 210, -1)
        frame1 = cv2.GaussianBlur(frame1, (7, 7), 2.0)

        shift_px = max(1, min(6, round(drift_hint_ms / 3.0)))
        frame2 = np.zeros((64, 64), dtype=np.uint8)
        for cx, cy, r in centers:
            cv2.circle(frame2, (min(60, cx + shift_px), min(60, cy + 1)), r, 210, -1)
        frame2 = cv2.GaussianBlur(frame2, (7, 7), 2.0)

        flow = cv2.calcOpticalFlowFarneback(frame1, frame2, None, 0.5, 3, 15, 3, 5, 1.2, 0)
        mag, ang = cv2.cartToPolar(flow[..., 0], flow[..., 1])
        mean_mag = float(np.mean(mag))
        mean_deg = float(np.degrees(np.mean(ang)))
        occlusion_risk = min(0.95, (cloud_cover_pct / 100.0) * (0.65 + 0.35 * min(1.0, mean_mag / 2.5)))
        return {
            "mean_flow_px_per_frame": round(mean_mag, 3),
            "dominant_motion_deg": round(mean_deg, 1),
            "cloud_occlusion_probability": round(occlusion_risk, 3),
        }

    def optimize_penalty_aware_schedule(
        self,
        p10_mw: float,
        p50_mw: float,
        p90_mw: float,
        capacity_mw: float,
        under_gen_penalty_per_mwh: float,
        over_gen_penalty_per_mwh: float,
        tolerance_band_pct: float,
        horizon_hours: float = 0.25,
    ) -> dict[str, Any]:
        """
        Evaluate candidate grid commitments against quantile irradiance scenarios
        to minimize expected financial penalty under user-supplied regulatory rules.
        """
        rng = np.random.default_rng(77)
        sigma = max(0.02 * capacity_mw, (p90_mw - p10_mw) / 2.563)
        scenarios = np.clip(rng.normal(p50_mw, sigma, 600), 0.0, capacity_mw)
        tol = max(0.0, tolerance_band_pct / 100.0) * capacity_mw

        def expected_loss(commitment_mw: float) -> float:
            diff = scenarios - commitment_mw
            under = np.maximum(0.0, (commitment_mw - scenarios) - tol) * under_gen_penalty_per_mwh * horizon_hours
            over = np.maximum(0.0, (scenarios - commitment_mw) - tol) * over_gen_penalty_per_mwh * horizon_hours
            return float(np.mean(under + over))

        candidates = np.linspace(max(0.0, p10_mw * 0.85), min(capacity_mw, p90_mw * 1.05), 41)
        curve = []
        best_c = p50_mw
        best_loss = float("inf")
        for c in candidates:
            loss = expected_loss(float(c))
            curve.append({"commitment_mw": round(float(c), 2), "expected_penalty": round(loss, 2)})
            if loss < best_loss:
                best_loss = loss
                best_c = float(c)

        naive_loss = expected_loss(p50_mw)
        savings = max(0.0, naive_loss - best_loss)
        return {
            "recommended_commitment_mw": round(best_c, 2),
            "naive_p50_commitment_mw": round(p50_mw, 2),
            "expected_penalty_recommended": round(best_loss, 2),
            "expected_penalty_naive": round(naive_loss, 2),
            "expected_loss_reduction": round(savings, 2),
            "loss_curve": curve[::4],
            "regulatory_notice": (
                "Penalty parameters are user-configured. Verify exact DSM/grid-code deviation bands "
                "and tariff rates with the applicable system operator before commercial submission."
            ),
        }

    def predict(self, inputs: dict[str, Any]) -> ModelPredictionOutput:
        assert self._rf is not None and self._xgb is not None
        capacity_mw = float(inputs.get("capacity_mw", 50.0))
        clear_ghi = float(inputs.get("clear_sky_ghi_w_m2", 780.0))
        cloud_pct = float(inputs.get("cloud_cover_pct", 28.0))
        cloud_drift = float(inputs.get("cloud_drift_speed_ms", 6.5))
        temp = float(inputs.get("ambient_temp_c", 31.0))
        humidity = float(inputs.get("humidity_pct", 52.0))
        zenith = float(inputs.get("solar_zenith_deg", 26.0))

        under_pen = float(inputs.get("under_gen_penalty_per_mwh", 120.0))
        over_pen = float(inputs.get("over_gen_penalty_per_mwh", 45.0))
        tol_pct = float(inputs.get("tolerance_band_pct", 10.0))

        optical_flow = self.estimate_cloud_optical_flow(cloud_pct, cloud_drift)

        horizon_forecast = []
        for step in range(1, 9):  # 8 x 15-min = 2 hours
            mins = step * 15
            # Cloud advection evolution
            step_cloud = float(np.clip(cloud_pct + (step - 1) * (optical_flow["cloud_occlusion_probability"] * 4.5 - 1.2), 0.0, 98.0))
            step_zenith = float(np.clip(zenith + step * 1.2, 5.0, 82.0))
            x = np.array([[clear_ghi, step_cloud, cloud_drift, temp, humidity, step_zenith]], dtype=float)
            rf_cf = float(self._rf.predict(x)[0])
            xgb_cf = float(self._xgb.predict(x)[0])
            cf_mean = float(np.clip(0.45 * rf_cf + 0.55 * xgb_cf, 0.01, 0.96))

            spread_cf = max(0.03, abs(rf_cf - xgb_cf) + 0.025 + 0.008 * step)
            p50 = round(cf_mean * capacity_mw, 2)
            p10 = round(max(0.0, (cf_mean - 1.28 * spread_cf) * capacity_mw), 2)
            p90 = round(min(capacity_mw, (cf_mean + 1.28 * spread_cf) * capacity_mw), 2)
            horizon_forecast.append(
                {
                    "horizon_minutes": mins,
                    "predicted_mw": p50,
                    "p10_mw": p10,
                    "p90_mw": p90,
                    "cloud_cover_pct": round(step_cloud, 1),
                }
            )

        next_step = horizon_forecast[0]
        schedule_opt = self.optimize_penalty_aware_schedule(
            p10_mw=next_step["p10_mw"],
            p50_mw=next_step["predicted_mw"],
            p90_mw=next_step["p90_mw"],
            capacity_mw=capacity_mw,
            under_gen_penalty_per_mwh=under_pen,
            over_gen_penalty_per_mwh=over_pen,
            tolerance_band_pct=tol_pct,
        )

        feat_imp = {
            name: round(float(val), 4)
            for name, val in zip(self.FEATURE_NAMES, self._rf.feature_importances_)
        }
        confidence = round(max(0.55, min(0.95, 0.91 - 0.25 * optical_flow["cloud_occlusion_probability"])), 3)

        return ModelPredictionOutput(
            module=self.module,
            model_name=self.model_name,
            model_version=self.model_version,
            task_type=self.task_type,
            prediction={
                "capacity_mw": capacity_mw,
                "forecast_2h": horizon_forecast,
                "optical_flow": optical_flow,
                "schedule_optimization": schedule_opt,
            },
            confidence=confidence,
            uncertainty={
                "next_15m_p10_mw": next_step["p10_mw"],
                "next_15m_p90_mw": next_step["p90_mw"],
                "interval_width_mw": round(next_step["p90_mw"] - next_step["p10_mw"], 2),
            },
            feature_importance=feat_imp,
            evaluation_metrics=self.evaluate(),
            limitations=(
                "2-hour nowcast assumes persistent cloud advection speed; sudden convective cloud formation "
                "requires real-time geostationary IR/visible imagery (INSAT/GOES/Meteosat) for sub-15-min updates."
            ),
        )
