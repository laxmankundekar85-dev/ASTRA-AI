from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "ASTRA AI"
    APP_VERSION: str = "1.0.0"
    APP_ENV: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"

    SECRET_KEY: str = "astra-dev-secret-key-change-in-production-64chars"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120
    ADMIN_SEED_EMAIL: str = "commander@astra-ai.org"
    ADMIN_SEED_PASSWORD: str = ""

    DATABASE_URL: str = "sqlite:///./astra_ai.db"
    REDIS_URL: str = "redis://localhost:6379/0"

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    # Satellite & Earth Observation Provider Keys (optional, never exposed to frontend)
    NASA_API_KEY: str = ""
    NASA_FIRMS_MAP_KEY: str = ""
    NASA_EARTHDATA_TOKEN: str = ""
    COPERNICUS_CLIENT_ID: str = ""
    COPERNICUS_CLIENT_SECRET: str = ""
    ISRO_BHUVAN_TOKEN: str = ""
    OTHER_DATA_SOURCE_CREDENTIALS: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
