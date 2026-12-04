from pathlib import Path
import sys

AI_ENGINE_DIR = Path(__file__).resolve().parents[3] / "ai-engine"
if str(AI_ENGINE_DIR) not in sys.path:
    sys.path.insert(0, str(AI_ENGINE_DIR))

from atmosphere.pipeline import AtmosphereAQIPipeline  # noqa: E402
from disaster.pipeline import DisasterIntelligencePipeline  # noqa: E402
from agriculture.pipeline import AgricultureIntelligencePipeline  # noqa: E402
from energy.pipeline import SolarEnergyPipeline  # noqa: E402
from space.pipeline import SpaceIntelligencePipeline  # noqa: E402


class AIRegistry:
    def __init__(self) -> None:
        self.atmosphere = AtmosphereAQIPipeline()
        self.disaster = DisasterIntelligencePipeline()
        self.agriculture = AgricultureIntelligencePipeline()
        self.energy = SolarEnergyPipeline()
        self.space = SpaceIntelligencePipeline()

    def all_metrics(self) -> list[dict]:
        pipelines = [self.atmosphere, self.disaster, self.agriculture, self.energy, self.space]
        return [
            {
                "module": p.module,
                "model_name": p.model_name,
                "model_version": p.model_version,
                "task_type": p.task_type,
                "metrics": p.evaluate(),
            }
            for p in pipelines
        ]


_registry: AIRegistry | None = None


def get_ai_registry() -> AIRegistry:
    global _registry
    if _registry is None:
        _registry = AIRegistry()
    return _registry
