from typing import Any
import cv2
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split

from shared.base import BaseModelPipeline, ModelPredictionOutput


class DisasterIntelligencePipeline(BaseModelPipeline):
    module = "disaster"
    model_name = "ASTRA-Disaster-SpectralCV-RF"
    model_version = "1.0.0"
    task_type = "classification_and_change_detection"

    CLASSES = ["NORMAL", "WILDFIRE", "FLOOD", "LANDSLIDE"]
    FEATURE_NAMES = ["dnbr", "mndwi", "ndvi_drop", "thermal_k", "slope_deg", "rain_72h_mm"]

    def __init__(self) -> None:
        self._clf: RandomForestClassifier | None = None
        self._metrics: dict[str, float] = {}
        self._train_classifier()

    def _train_classifier(self) -> None:
        rng = np.random.default_rng(101)
        n_per_class = 180
        samples = []
        labels = []

        # 0: NORMAL
        samples.append(np.column_stack([
            rng.normal(0.02, 0.09, n_per_class),
            rng.normal(-0.15, 0.14, n_per_class),
            rng.normal(0.01, 0.08, n_per_class),
            rng.normal(298.0, 9.0, n_per_class),
            rng.uniform(0.5, 22.0, n_per_class),
            rng.uniform(0.0, 45.0, n_per_class),
        ]))
        labels.extend([0] * n_per_class)

        # 1: WILDFIRE (high dNBR, high thermal, vegetation loss)
        samples.append(np.column_stack([
            rng.normal(0.48, 0.18, n_per_class),
            rng.normal(-0.28, 0.14, n_per_class),
            rng.normal(0.32, 0.14, n_per_class),
            rng.normal(326.0, 16.0, n_per_class),
            rng.uniform(2.0, 32.0, n_per_class),
            rng.uniform(0.0, 18.0, n_per_class),
        ]))
        labels.extend([1] * n_per_class)

        # 2: FLOOD (high MNDWI, high rain, low slope)
        samples.append(np.column_stack([
            rng.normal(-0.08, 0.10, n_per_class),
            rng.normal(0.42, 0.18, n_per_class),
            rng.normal(0.18, 0.11, n_per_class),
            rng.normal(294.0, 6.0, n_per_class),
            rng.uniform(0.0, 12.0, n_per_class),
            rng.uniform(65.0, 260.0, n_per_class),
        ]))
        labels.extend([2] * n_per_class)

        # 3: LANDSLIDE (steep slope, heavy rain, vegetation drop)
        samples.append(np.column_stack([
            rng.normal(0.12, 0.12, n_per_class),
            rng.normal(0.05, 0.14, n_per_class),
            rng.normal(0.26, 0.12, n_per_class),
            rng.normal(295.0, 6.5, n_per_class),
            rng.uniform(18.0, 52.0, n_per_class),
            rng.uniform(85.0, 310.0, n_per_class),
        ]))
        labels.extend([3] * n_per_class)

        X = np.vstack(samples)
        y = np.array(labels)
        # Simulate real-world cloud/smoke sensor boundary ambiguity (~6%)
        flip_mask = rng.random(len(y)) < 0.06
        y[flip_mask] = rng.integers(0, 4, size=int(flip_mask.sum()))
        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=101, stratify=y)

        self._clf = RandomForestClassifier(n_estimators=90, max_depth=8, random_state=101, n_jobs=1)
        self._clf.fit(X_train, y_train)
        preds = self._clf.predict(X_test)
        self._metrics = {
            "accuracy": round(float((preds == y_test).mean()), 4),
            "precision_macro": round(float(precision_score(y_test, preds, average="macro")), 4),
            "recall_macro": round(float(recall_score(y_test, preds, average="macro")), 4),
            "f1_macro": round(float(f1_score(y_test, preds, average="macro")), 4),
        }

    def evaluate(self) -> dict[str, float]:
        return dict(self._metrics)

    def analyze_change_pair(self, seed: int = 7, hazard_hint: str = "wildfire") -> dict[str, Any]:
        """Run OpenCV pixel-level change detection on before/after synthetic multispectral tiles."""
        rng = np.random.default_rng(seed)
        before = rng.normal(115, 14, (64, 64)).clip(0, 255).astype(np.uint8)
        after = before.copy()
        if hazard_hint == "wildfire":
            cv2.circle(after, (34, 30), 14, 235, -1)
        elif hazard_hint == "flood":
            cv2.ellipse(after, (32, 36), (18, 10), 15, 0, 360, 40, -1)
        else:
            cv2.rectangle(after, (20, 18), (44, 42), 205, -1)

        diff = cv2.absdiff(before, after)
        _, mask = cv2.threshold(diff, 38, 255, cv2.THRESH_BINARY)
        changed_ratio = float(np.count_nonzero(mask)) / float(mask.size)
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        return {
            "changed_area_pct": round(changed_ratio * 100.0, 2),
            "detected_anomaly_clusters": len(contours),
            "mean_intensity_delta": round(float(diff.mean()), 2),
        }

    def predict(self, inputs: dict[str, Any]) -> ModelPredictionOutput:
        assert self._clf is not None
        x = np.array(
            [[
                float(inputs.get("dnbr", 0.45)),
                float(inputs.get("mndwi", -0.2)),
                float(inputs.get("ndvi_drop", 0.3)),
                float(inputs.get("thermal_k", 332.0)),
                float(inputs.get("slope_deg", 12.0)),
                float(inputs.get("rain_72h_mm", 5.0)),
            ]],
            dtype=float,
        )
        probs = self._clf.predict_proba(x)[0]
        idx = int(np.argmax(probs))
        label = self.CLASSES[idx]
        conf = float(probs[idx])

        severity = "LOW"
        if label != "NORMAL":
            if conf > 0.85:
                severity = "CRITICAL"
            elif conf > 0.7:
                severity = "HIGH"
            else:
                severity = "MODERATE"

        change_stats = self.analyze_change_pair(
            seed=int(abs(float(inputs.get("thermal_k", 300)))),
            hazard_hint=label.lower(),
        )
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
                "hazard_class": label,
                "severity": severity,
                "class_probabilities": {c: round(float(p), 4) for c, p in zip(self.CLASSES, probs)},
                "change_detection": change_stats,
            },
            confidence=round(conf, 3),
            uncertainty={"entropy": round(float(-np.sum(probs * np.log(np.clip(probs, 1e-9, 1.0)))), 4)},
            feature_importance=feat_imp,
            evaluation_metrics=self.evaluate(),
            limitations=(
                "Optical indices (dNBR, MNDWI, NDVI) can be obscured by dense cloud cover or smoke plumes; "
                "SAR (Sentinel-1) is recommended for all-weather flood confirmation."
            ),
        )
