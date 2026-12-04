from typing import Any
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import train_test_split

from shared.base import BaseModelPipeline, ModelPredictionOutput


class AgricultureIntelligencePipeline(BaseModelPipeline):
    module = "agriculture"
    model_name = "ASTRA-Agri-Spectral-RF"
    model_version = "1.0.0"
    task_type = "spectral_classification"

    CLASSES = ["HEALTHY", "MODERATE_STRESS", "SEVERE_STRESS", "WATERLOGGED"]
    FEATURE_NAMES = ["ndvi", "evi", "ndwi", "soil_moisture_pct", "lst_c"]

    def __init__(self) -> None:
        self._clf: RandomForestClassifier | None = None
        self._metrics: dict[str, float] = {}
        self._train()

    def _train(self) -> None:
        rng = np.random.default_rng(202)
        n = 160
        X_list, y_list = [], []

        # 0: HEALTHY
        X_list.append(np.column_stack([
            rng.uniform(0.52, 0.88, n),
            rng.uniform(0.38, 0.72, n),
            rng.uniform(0.02, 0.30, n),
            rng.uniform(25.0, 58.0, n),
            rng.uniform(22.0, 34.0, n),
        ]))
        y_list.extend([0] * n)

        # 1: MODERATE_STRESS
        X_list.append(np.column_stack([
            rng.uniform(0.31, 0.58, n),
            rng.uniform(0.21, 0.44, n),
            rng.uniform(-0.15, 0.08, n),
            rng.uniform(15.0, 32.0, n),
            rng.uniform(29.0, 39.0, n),
        ]))
        y_list.extend([1] * n)

        # 2: SEVERE_STRESS
        X_list.append(np.column_stack([
            rng.uniform(0.12, 0.36, n),
            rng.uniform(0.08, 0.27, n),
            rng.uniform(-0.35, -0.08, n),
            rng.uniform(5.0, 19.0, n),
            rng.uniform(34.0, 46.0, n),
        ]))
        y_list.extend([2] * n)

        # 3: WATERLOGGED
        X_list.append(np.column_stack([
            rng.uniform(0.24, 0.55, n),
            rng.uniform(0.17, 0.40, n),
            rng.uniform(0.26, 0.65, n),
            rng.uniform(56.0, 95.0, n),
            rng.uniform(18.0, 29.0, n),
        ]))
        y_list.extend([3] * n)

        X = np.vstack(X_list)
        y = np.array(y_list)
        # Simulate real-world canopy/soil moisture sensor ambiguity (~6%)
        flip_mask = rng.random(len(y)) < 0.06
        y[flip_mask] = rng.integers(0, 4, size=int(flip_mask.sum()))
        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=202, stratify=y)
        self._clf = RandomForestClassifier(n_estimators=80, max_depth=8, random_state=202, n_jobs=1)
        self._clf.fit(X_train, y_train)
        preds = self._clf.predict(X_test)
        self._metrics = {
            "accuracy": round(float(accuracy_score(y_test, preds)), 4),
            "f1_macro": round(float(f1_score(y_test, preds, average="macro")), 4),
        }

    def evaluate(self) -> dict[str, float]:
        return dict(self._metrics)

    @staticmethod
    def compute_indices(red: float, nir: float, blue: float, swir: float) -> dict[str, float]:
        ndvi = (nir - red) / max(1e-6, nir + red)
        evi = 2.5 * (nir - red) / max(1e-6, nir + 6.0 * red - 7.5 * blue + 1.0)
        ndwi = (nir - swir) / max(1e-6, nir + swir)
        return {
            "ndvi": round(float(np.clip(ndvi, -1.0, 1.0)), 4),
            "evi": round(float(np.clip(evi, -1.0, 1.0)), 4),
            "ndwi": round(float(np.clip(ndwi, -1.0, 1.0)), 4),
        }

    def predict(self, inputs: dict[str, Any]) -> ModelPredictionOutput:
        assert self._clf is not None
        if all(k in inputs for k in ("red", "nir", "blue", "swir")):
            idx_vals = self.compute_indices(
                float(inputs["red"]), float(inputs["nir"]), float(inputs["blue"]), float(inputs["swir"])
            )
            ndvi, evi, ndwi = idx_vals["ndvi"], idx_vals["evi"], idx_vals["ndwi"]
        else:
            ndvi = float(inputs.get("ndvi", 0.62))
            evi = float(inputs.get("evi", 0.48))
            ndwi = float(inputs.get("ndwi", 0.14))

        soil_moisture = float(inputs.get("soil_moisture_pct", 34.0))
        lst_c = float(inputs.get("lst_c", 29.5))

        x = np.array([[ndvi, evi, ndwi, soil_moisture, lst_c]], dtype=float)
        probs = self._clf.predict_proba(x)[0]
        pred_idx = int(np.argmax(probs))
        health_status = self.CLASSES[pred_idx]
        conf = float(probs[pred_idx])

        if health_status == "SEVERE_STRESS":
            irrigation = "Immediate supplemental irrigation recommended (25-35 mm); inspect root-zone moisture."
        elif health_status == "MODERATE_STRESS":
            irrigation = "Schedule targeted irrigation (15-20 mm) within 48 hours."
        elif health_status == "WATERLOGGED":
            irrigation = "Halt irrigation; verify field drainage and monitor anaerobic root stress."
        else:
            irrigation = "Maintain standard irrigation schedule; canopy vigor is nominal."

        feat_imp = {
            name: round(float(val), 4)
            for name, val in zip(self.FEATURE_NAMES, self._clf.feature_importances_)
        }

        return ModelPredictionOutput(
            module=self.module,
            model_name=self.model_name,
            model_version=self.model_version,
            task_type=self.task_type,
            prediction={
                "health_status": health_status,
                "ndvi": round(ndvi, 4),
                "evi": round(evi, 4),
                "ndwi": round(ndwi, 4),
                "soil_moisture_pct": round(soil_moisture, 1),
                "irrigation_recommendation": irrigation,
            },
            confidence=round(conf, 3),
            uncertainty={
                "soil_moisture_uncertainty_pct": 6.5,
                "note": "Optical soil moisture proxy has higher uncertainty under dense canopy (NDVI > 0.7).",
            },
            feature_importance=feat_imp,
            evaluation_metrics=self.evaluate(),
            limitations=(
                "Sentinel-2 / Landsat optical indices reflect canopy reflectance and require ground-truth "
                "tensiometer calibration for precision irrigation."
            ),
        )
