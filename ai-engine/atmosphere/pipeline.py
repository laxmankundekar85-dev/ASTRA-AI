import math
from typing import Any
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from xgboost import XGBRegressor

from shared.base import BaseModelPipeline, ModelPredictionOutput


def pm25_to_aqi(pm25: float) -> tuple[int, str]:
    """US EPA linear piecewise AQI conversion from PM2.5 (ug/m3)."""
    breakpoints = [
        (0.0, 12.0, 0, 50, "Good"),
        (12.1, 35.4, 51, 100, "Moderate"),
        (35.5, 55.4, 101, 150, "Unhealthy for Sensitive Groups"),
        (55.5, 150.4, 151, 200, "Unhealthy"),
        (150.5, 250.4, 201, 300, "Very Unhealthy"),
        (250.5, 500.4, 301, 500, "Hazardous"),
    ]
    c = max(0.0, min(500.4, float(pm25)))
    for c_low, c_high, i_low, i_high, cat in breakpoints:
        if c <= c_high:
            aqi = round(((i_high - i_low) / (c_high - c_low)) * (c - c_low) + i_low)
            return int(aqi), cat
    return 500, "Hazardous"


class AtmosphereAQIPipeline(BaseModelPipeline):
    module = "atmosphere"
    model_name = "ASTRA-Atmos-Ensemble-RF-XGB"
    model_version = "1.0.0"
    task_type = "regression"

    FEATURE_NAMES = [
        "no2_ug_m3",
        "so2_ug_m3",
        "hcho_ug_m3",
        "aod_550",
        "temperature_c",
        "humidity_pct",
        "wind_speed_ms",
    ]

    def __init__(self) -> None:
        self._rf: RandomForestRegressor | None = None
        self._xgb: XGBRegressor | None = None
        self._metrics: dict[str, float] = {}
        self._train_models()

    def _generate_training_data(self, n_samples: int = 900) -> tuple[np.ndarray, np.ndarray]:
        rng = np.random.default_rng(42)
        no2 = rng.uniform(5.0, 110.0, n_samples)
        so2 = rng.uniform(2.0, 65.0, n_samples)
        hcho = rng.uniform(1.5, 35.0, n_samples)
        aod = rng.uniform(0.08, 1.45, n_samples)
        temp = rng.uniform(10.0, 44.0, n_samples)
        humidity = rng.uniform(20.0, 92.0, n_samples)
        wind = rng.uniform(0.5, 12.0, n_samples)

        # Physically grounded atmospheric dispersion & secondary aerosol proxy
        pm25 = (
            6.5
            + 48.0 * aod
            + 0.42 * no2
            + 0.35 * so2
            + 0.28 * hcho
            + 0.14 * humidity
            - 2.1 * np.log1p(wind)
            + 0.08 * np.maximum(0.0, temp - 25.0)
            + rng.normal(0.0, 4.2, n_samples)
        )
        pm25 = np.clip(pm25, 4.0, 380.0)
        X = np.column_stack([no2, so2, hcho, aod, temp, humidity, wind])
        return X, pm25

    def _train_models(self) -> None:
        X, y = self._generate_training_data()
        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

        self._rf = RandomForestRegressor(n_estimators=80, max_depth=10, random_state=42, n_jobs=1)
        self._xgb = XGBRegressor(
            n_estimators=90,
            max_depth=5,
            learning_rate=0.08,
            random_state=42,
            n_jobs=1,
            verbosity=0,
        )
        self._rf.fit(X_train, y_train)
        self._xgb.fit(X_train, y_train)

        preds = 0.45 * self._rf.predict(X_test) + 0.55 * self._xgb.predict(X_test)
        rmse = float(math.sqrt(mean_squared_error(y_test, preds)))
        mae = float(mean_absolute_error(y_test, preds))
        r2 = float(r2_score(y_test, preds))
        self._metrics = {
            "rmse_pm25": round(rmse, 3),
            "mae_pm25": round(mae, 3),
            "r2": round(r2, 4),
        }

    def evaluate(self) -> dict[str, float]:
        return dict(self._metrics)

    def idw_interpolate(
        self,
        target_lat: float,
        target_lon: float,
        stations: list[dict[str, float]],
        power: float = 2.0,
    ) -> dict[str, Any]:
        """Inverse Distance Weighting spatial interpolation for unmonitored locations."""
        if not stations:
            return {"interpolated_pm25": 35.0, "nearest_station_km": None, "uncertainty_factor": 1.5}

        weights = []
        values = []
        min_dist_km = float("inf")
        for st in stations:
            dlat = (target_lat - st["latitude"]) * 111.0
            dlon = (target_lon - st["longitude"]) * 111.0 * math.cos(math.radians(target_lat))
            dist_km = max(0.5, math.hypot(dlat, dlon))
            min_dist_km = min(min_dist_km, dist_km)
            w = 1.0 / (dist_km**power)
            weights.append(w)
            values.append(st["pm25"])

        total_w = sum(weights)
        est = sum(w * v for w, v in zip(weights, values)) / total_w
        uncertainty_factor = min(2.5, 1.0 + (min_dist_km / 120.0))
        return {
            "interpolated_pm25": round(est, 2),
            "nearest_station_km": round(min_dist_km, 2),
            "uncertainty_factor": round(uncertainty_factor, 2),
        }

    def forecast_24h(self, base_pm25: float, wind_speed_ms: float) -> list[dict[str, Any]]:
        points = []
        for h in range(1, 25):
            diurnal = 1.0 + 0.14 * math.sin((h - 6) * math.pi / 12.0)
            dispersion = max(0.72, 1.0 - 0.015 * wind_speed_ms * (h / 24.0))
            pm = round(max(5.0, base_pm25 * diurnal * dispersion), 2)
            spread = round(3.8 + 0.35 * h, 2)
            aqi, cat = pm25_to_aqi(pm)
            points.append(
                {
                    "hour_offset": h,
                    "predicted_pm25": pm,
                    "lower_pm25": round(max(2.0, pm - spread), 2),
                    "upper_pm25": round(pm + spread, 2),
                    "predicted_aqi": aqi,
                    "category": cat,
                }
            )
        return points

    def predict(self, inputs: dict[str, Any]) -> ModelPredictionOutput:
        assert self._rf is not None and self._xgb is not None
        x = np.array(
            [[
                float(inputs.get("no2_ug_m3", 32.0)),
                float(inputs.get("so2_ug_m3", 12.0)),
                float(inputs.get("hcho_ug_m3", 8.5)),
                float(inputs.get("aod_550", 0.42)),
                float(inputs.get("temperature_c", 28.0)),
                float(inputs.get("humidity_pct", 55.0)),
                float(inputs.get("wind_speed_ms", 3.5)),
            ]],
            dtype=float,
        )
        rf_pred = float(self._rf.predict(x)[0])
        xgb_pred = float(self._xgb.predict(x)[0])
        pm25 = max(3.0, 0.45 * rf_pred + 0.55 * xgb_pred)
        disagreement = abs(rf_pred - xgb_pred)
        uncertainty_pm25 = round(max(self._metrics.get("rmse_pm25", 4.5), disagreement * 1.4 + 3.5), 2)
        aqi, category = pm25_to_aqi(pm25)

        importances = self._rf.feature_importances_
        feat_imp = {name: round(float(val), 4) for name, val in zip(self.FEATURE_NAMES, importances)}
        confidence = round(max(0.55, min(0.95, 0.92 - disagreement / 80.0)), 3)

        return ModelPredictionOutput(
            module=self.module,
            model_name=self.model_name,
            model_version=self.model_version,
            task_type=self.task_type,
            prediction={
                "estimated_pm25": round(pm25, 2),
                "estimated_aqi": aqi,
                "aqi_category": category,
                "rf_estimate": round(rf_pred, 2),
                "xgb_estimate": round(xgb_pred, 2),
                "forecast_24h": self.forecast_24h(pm25, float(inputs.get("wind_speed_ms", 3.5))),
            },
            confidence=confidence,
            uncertainty={
                "pm25_plus_minus": uncertainty_pm25,
                "lower_pm25": round(max(2.0, pm25 - uncertainty_pm25), 2),
                "upper_pm25": round(pm25 + uncertainty_pm25, 2),
            },
            feature_importance=feat_imp,
            evaluation_metrics=self.evaluate(),
            limitations=(
                "Satellite column observations (TROPOMI NO2/SO2/HCHO and AOD) measure total atmospheric column, "
                "not direct breathing-height PM2.5. Ground-level AQI is an ML-estimated proxy."
            ),
        )
