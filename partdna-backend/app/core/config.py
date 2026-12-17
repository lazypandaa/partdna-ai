from functools import lru_cache
from typing import List
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    APP_NAME: str = "PartDNA AI Backend"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = False

    # Azure Database for PostgreSQL (or SQLite fallback for quick local dev)
    DATABASE_URL: str = "sqlite+aiosqlite:///./partdna_local.db"

    # Hindsight by Vectorize
    HINDSIGHT_API_URL: str = "https://api.hindsight.ai"
    HINDSIGHT_API_KEY: str = ""
    HINDSIGHT_BANK_ID: str = "partdna-demo"
    HINDSIGHT_TIMEOUT_SECONDS: float = 12.0
    STRICT_LIVE_MODE: bool = False

    # Groq LLM (3-key quota/rate-limit rotation)
    GROQ_API_KEY: str = ""
    GROQ_API_KEY1: str = ""
    GROQ_API_KEY2: str = ""
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    GROQ_TIMEOUT_SECONDS: float = 20.0

    # CORS (comma-separated, no wildcards)
    ALLOWED_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    # Startup behavior
    AUTO_SEED_ON_STARTUP: bool = True

    def get_groq_api_keys(self) -> List[str]:
        """Return ordered, deduplicated list of non-empty Groq API keys."""
        raw_keys = [
            self.GROQ_API_KEY.strip(),
            self.GROQ_API_KEY1.strip(),
            self.GROQ_API_KEY2.strip(),
        ]
        seen = set()
        ordered: List[str] = []
        for k in raw_keys:
            if k and k not in seen:
                seen.add(k)
                ordered.append(k)
        return ordered

    @property
    def cors_origins(self) -> List[str]:
        """Parse comma-separated ALLOWED_ORIGINS into a clean list."""
        origins = [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]
        return origins or ["http://localhost:5173", "http://localhost:3000"]


@lru_cache
def get_settings() -> Settings:
    return Settings()

