from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any


@dataclass
class ModelPredictionOutput:
    module: str
    model_name: str
    model_version: str
    task_type: str
    prediction: dict[str, Any]
    confidence: float
    uncertainty: dict[str, Any]
    feature_importance: dict[str, float]
    evaluation_metrics: dict[str, float]
    limitations: str
    data_mode: str = "AI_PREDICTION"
    extra: dict[str, Any] = field(default_factory=dict)


class BaseModelPipeline(ABC):
    module: str
    model_name: str
    model_version: str
    task_type: str

    @abstractmethod
    def predict(self, inputs: dict[str, Any]) -> ModelPredictionOutput:
        raise NotImplementedError

    @abstractmethod
    def evaluate(self) -> dict[str, float]:
        raise NotImplementedError
