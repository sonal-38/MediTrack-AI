"""Environment-based Flask configuration classes for MedGuardian AI / MedAware."""

from pathlib import Path
import os
from typing import List, Optional, Type

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DEV_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"]
UNSAFE_SECRET_PLACEHOLDERS = {
    "",
    "dev-only-secret-key",
    "change-me",
    "replace-with-a-strong-random-secret-key",
    "secret",
}
DEFAULT_MAX_CONTENT_LENGTH = 10 * 1024 * 1024  # 10 MB

# Load local .env if present without overriding already-set process env variables.
load_dotenv(dotenv_path=BACKEND_DIR / ".env", override=False)


def _parse_int(value: Optional[str], default: int) -> int:
    if value is None or str(value).strip() == "":
        return default
    try:
        parsed = int(str(value).strip())
        return parsed if parsed > 0 else default
    except ValueError:
        return default


def _parse_cors_origins(raw_value: Optional[str], default: List[str]) -> List[str]:
    if raw_value is None or not str(raw_value).strip():
        return list(default)
    origins = [item.strip().rstrip("/") for item in str(raw_value).split(",") if item.strip()]
    return origins or list(default)


class BaseConfig:
    """Shared defaults and future-integration placeholders across environments."""

    API_TITLE = "MedGuardian AI API"
    API_VERSION = "1.0.0"
    API_DESCRIPTION = (
        "Modular Flask REST API foundation for MedAware / MedGuardian AI "
        "supporting system health monitoring, standardized error handling, "
        "request tracing, and future healthcare integrations."
    )

    DEBUG = False
    TESTING = False

    def __init__(self) -> None:
        self.APP_ENV = (os.getenv("APP_ENV") or "development").strip().lower()
        self.SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-secret-key")
        self.HOST = os.getenv("HOST", "127.0.0.1")
        self.PORT = _parse_int(os.getenv("PORT"), 5000)
        self.LOG_LEVEL = (os.getenv("LOG_LEVEL") or "INFO").strip().upper()
        self.MAX_CONTENT_LENGTH = _parse_int(
            os.getenv("MAX_CONTENT_LENGTH"), DEFAULT_MAX_CONTENT_LENGTH
        )
        self.CORS_ORIGINS = _parse_cors_origins(
            os.getenv("CORS_ORIGINS"), DEFAULT_DEV_ORIGINS
        )

        # Optional future integration placeholders (not required in Phase 7).
        self.SUPABASE_URL = os.getenv("SUPABASE_URL", "")
        self.SUPABASE_PUBLISHABLE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")
        self.SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY", "")
        self.GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
        self.TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID", "")
        self.TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN", "")
        self.TWILIO_WHATSAPP_NUMBER = os.getenv("TWILIO_WHATSAPP_NUMBER", "")

    def validate(self) -> None:
        """Hook for environment-specific startup validation."""


class DevelopmentConfig(BaseConfig):
    """Local Windows/macOS/Linux development configuration."""

    DEBUG = True
    TESTING = False

    def __init__(self) -> None:
        super().__init__()
        self.APP_ENV = "development"


class TestingConfig(BaseConfig):
    """Automated pytest configuration isolated from external integrations."""

    DEBUG = False
    TESTING = True

    def __init__(self) -> None:
        super().__init__()
        self.APP_ENV = "testing"
        self.SECRET_KEY = os.getenv("SECRET_KEY") or "testing-secret-key-medaware"
        self.LOG_LEVEL = os.getenv("LOG_LEVEL") or "WARNING"


class ProductionConfig(BaseConfig):
    """Strict production configuration for Linux WSGI deployment."""

    DEBUG = False
    TESTING = False

    def __init__(self) -> None:
        super().__init__()
        self.APP_ENV = "production"
        self.DEBUG = False
        self.TESTING = False
        self.HOST = os.getenv("HOST", "0.0.0.0")
        self.SECRET_KEY = os.getenv("SECRET_KEY", "")
        self.CORS_ORIGINS = _parse_cors_origins(os.getenv("CORS_ORIGINS"), [])

    def validate(self) -> None:
        secret = (self.SECRET_KEY or "").strip()
        if secret.lower() in UNSAFE_SECRET_PLACEHOLDERS or len(secret) < 16:
            raise RuntimeError(
                "Production startup aborted: SECRET_KEY must be set to a strong "
                "value (at least 16 characters) in production."
            )

        if not self.CORS_ORIGINS:
            raise RuntimeError(
                "Production startup aborted: CORS_ORIGINS must specify at least "
                "one explicit frontend origin."
            )

        if "*" in self.CORS_ORIGINS:
            raise RuntimeError(
                "Production startup aborted: wildcard '*' is not allowed in "
                "CORS_ORIGINS."
            )


CONFIG_CLASSES: dict[str, Type[BaseConfig]] = {
    "development": DevelopmentConfig,
    "testing": TestingConfig,
    "production": ProductionConfig,
}


def get_config(config_name: Optional[str] = None) -> BaseConfig:
    """Resolve, instantiate, and validate environment configuration."""
    env_name = (
        config_name
        or os.getenv("APP_ENV")
        or os.getenv("FLASK_ENV")
        or "development"
    ).strip().lower()

    if env_name not in CONFIG_CLASSES:
        raise ValueError(
            f"Unsupported APP_ENV '{env_name}'. Choose from: {', '.join(sorted(CONFIG_CLASSES))}."
        )

    config_obj = CONFIG_CLASSES[env_name]()
    config_obj.validate()
    return config_obj
