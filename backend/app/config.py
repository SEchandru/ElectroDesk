from __future__ import annotations

import os
import tempfile
from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent
IS_VERCEL = bool(
    os.environ.get("VERCEL")
    or os.environ.get("VERCEL_ENV")
    or os.environ.get("AWS_LAMBDA_FUNCTION_NAME")
    or not os.access(BASE_DIR, os.W_OK)
)
TMP_DIR = Path(tempfile.gettempdir())
DEFAULT_DB_PATH = (TMP_DIR / "electrodesk.db") if IS_VERCEL else (BASE_DIR / "electrodesk.db")
DEFAULT_UPLOAD_DIR = (TMP_DIR / "electrodesk_uploads") if IS_VERCEL else (BASE_DIR / "storage" / "uploads")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "ElectroDesk"
    APP_TAGLINE: str = "Your Intelligent Electronics Engineering Workspace"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    # Database: PostgreSQL in production, SQLite fallback (/tmp on Vercel serverless)
    DATABASE_URL: str = f"sqlite:///{DEFAULT_DB_PATH.as_posix()}"

    # Security & JWT
    SECRET_KEY: str = "electrodesk-dev-secret-change-in-production-min-32-chars"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    ALGORITHM: str = "HS256"

    # CORS
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    # File storage
    UPLOAD_DIR: str = str(DEFAULT_UPLOAD_DIR)
    MAX_UPLOAD_SIZE_MB: int = 25

    # Rate limiting
    RATE_LIMIT_DEFAULT: str = "120/minute"
    RATE_LIMIT_AUTH: str = "20/minute"

    # LLM Provider Abstraction (optional; fallback uses deterministic RAG + rule-based synthesis)
    LLM_PROVIDER: str = "auto"  # auto | openai | gemini | anthropic | none
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"
    OPENAI_EMBEDDING_MODEL: str = "text-embedding-3-small"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.0-flash"
    ANTHROPIC_API_KEY: str = ""
    ANTHROPIC_MODEL: str = "claude-3-5-sonnet-20241022"

    # Authorized Component Distributor APIs (India & International)
    MOUSER_API_KEY: str = ""
    DIGIKEY_CLIENT_ID: str = ""
    DIGIKEY_CLIENT_SECRET: str = ""
    NEXAR_CLIENT_ID: str = ""
    NEXAR_CLIENT_SECRET: str = ""
    ELEMENT14_API_KEY: str = ""

    # OCR configuration
    TESSERACT_CMD: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    @property
    def upload_path(self) -> Path:
        p = Path(self.UPLOAD_DIR)
        p.mkdir(parents=True, exist_ok=True)
        return p


@lru_cache
def get_settings() -> Settings:
    return Settings()
