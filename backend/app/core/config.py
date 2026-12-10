from functools import cached_property

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "AI-HRMS"
    API_VERSION: str = "v1"

    SUPABASE_URL: str
    SUPABASE_PUBLISHABLE_KEY: SecretStr
    SUPABASE_JWT_AUDIENCE: str = "authenticated"
    JWKS_TIMEOUT_SECONDS: float = 5.0
    JWKS_CACHE_SECONDS: int = 300

    # Comma-separated origins, for example http://localhost:5173.
    FRONTEND_ORIGINS: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("SUPABASE_URL")
    @classmethod
    def normalize_supabase_url(cls, value: str) -> str:
        return value.rstrip("/")

    @field_validator("JWKS_TIMEOUT_SECONDS")
    @classmethod
    def validate_jwks_timeout(cls, value: float) -> float:
        if value <= 0:
            raise ValueError("JWKS_TIMEOUT_SECONDS must be greater than zero")
        return value

    @field_validator("JWKS_CACHE_SECONDS")
    @classmethod
    def validate_jwks_cache_seconds(cls, value: int) -> int:
        if value <= 0:
            raise ValueError("JWKS_CACHE_SECONDS must be greater than zero")
        return value

    @cached_property
    def frontend_origins(self) -> list[str]:
        return [
            origin.strip().rstrip("/")
            for origin in self.FRONTEND_ORIGINS.split(",")
            if origin.strip()
        ]

    @property
    def supabase_issuer(self) -> str:
        return f"{self.SUPABASE_URL}/auth/v1"


settings = Settings()
