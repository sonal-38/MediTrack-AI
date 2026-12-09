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
DEFAULT_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB max document payload
MULTIPART_OVERHEAD_BYTES = 1 * 1024 * 1024  # 1 MB multipart/form-data envelope allowance
DEFAULT_MAX_CONTENT_LENGTH = DEFAULT_DOCUMENT_SIZE_BYTES + MULTIPART_OVERHEAD_BYTES  # 11 MB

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


def _parse_bool(value: Optional[str], default: bool = False) -> bool:
    if value is None or str(value).strip() == "":
        return default
    return str(value).strip().lower() in {"1", "true", "yes", "on"}


def _parse_cors_origins(raw_value: Optional[str], default: List[str]) -> List[str]:
    if raw_value is None or not str(raw_value).strip():
        return list(default)
    origins = [item.strip().rstrip("/") for item in str(raw_value).split(",") if item.strip()]
    return origins or list(default)


class BaseConfig:
    """Shared defaults and integration settings across environments."""

    API_TITLE = "MedGuardian AI API"
    API_VERSION = "1.0.0"
    API_DESCRIPTION = (
        "Modular Flask REST API for MedAware / MedGuardian AI supporting "
        "Supabase JWT authentication, user profile management, system health "
        "monitoring, standardized error handling, and request tracing."
    )

    DEBUG = False
    TESTING = False

    def __init__(self) -> None:
        self.APP_ENV = (os.getenv("APP_ENV") or "development").strip().lower()
        self.SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-secret-key")
        self.HOST = os.getenv("HOST", "127.0.0.1")
        self.PORT = _parse_int(os.getenv("PORT"), 5000)
        self.LOG_LEVEL = (os.getenv("LOG_LEVEL") or "INFO").strip().upper()
        self.MAX_DOCUMENT_SIZE_BYTES = DEFAULT_DOCUMENT_SIZE_BYTES
        self.MAX_CONTENT_LENGTH = _parse_int(
            os.getenv("MAX_CONTENT_LENGTH"), DEFAULT_MAX_CONTENT_LENGTH
        )
        self.CORS_ORIGINS = _parse_cors_origins(
            os.getenv("CORS_ORIGINS"), DEFAULT_DEV_ORIGINS
        )

        # Supabase Auth & Database settings (Phase 8)
        self.SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
        self.SUPABASE_PUBLISHABLE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip()
        self.SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "").strip()
        self.SUPABASE_SECRET_KEY = os.getenv("SUPABASE_SECRET_KEY", "").strip()
        self.SUPABASE_JWT_AUDIENCE = (
            os.getenv("SUPABASE_JWT_AUDIENCE") or "authenticated"
        ).strip()
        self.SUPABASE_ENABLED = _parse_bool(os.getenv("SUPABASE_ENABLED"), False)

        # Groq Vision & Text AI settings
        self.GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
        self.GROQ_BASE_URL = (
            os.getenv("GROQ_BASE_URL") or "https://api.groq.com/openai/v1"
        ).strip().rstrip("/")
        self.GROQ_VISION_MODEL = (
            os.getenv("GROQ_VISION_MODEL") or "qwen/qwen3.8-27b"
        ).strip()
        self.GROQ_TEXT_MODEL = (
            os.getenv("GROQ_TEXT_MODEL") or "qwen/qwen3.8-27b"
        ).strip()
        self.OCR_MAX_FILE_SIZE_MB = _parse_int(
            os.getenv("OCR_MAX_FILE_SIZE_MB"), 10
        )
        self.MAX_DOCUMENT_SIZE_BYTES = self.OCR_MAX_FILE_SIZE_MB * 1024 * 1024
        self.MAX_CONTENT_LENGTH = _parse_int(
            os.getenv("MAX_CONTENT_LENGTH"),
            self.MAX_DOCUMENT_SIZE_BYTES + MULTIPART_OVERHEAD_BYTES,
        )
        self.OCR_MAX_PDF_PAGES = _parse_int(os.getenv("OCR_MAX_PDF_PAGES"), 5)
        self.OCR_REQUEST_TIMEOUT_SECONDS = _parse_int(
            os.getenv("OCR_REQUEST_TIMEOUT_SECONDS"), 60
        )
        self.OCR_MAX_RETRIES = _parse_int(os.getenv("OCR_MAX_RETRIES"), 2)
        self.CHAT_REQUEST_TIMEOUT_SECONDS = _parse_int(
            os.getenv("CHAT_REQUEST_TIMEOUT_SECONDS"), 60
        )
        self.CHAT_MAX_RETRIES = _parse_int(os.getenv("CHAT_MAX_RETRIES"), 2)
        self.CHAT_MAX_HISTORY_MESSAGES = _parse_int(
            os.getenv("CHAT_MAX_HISTORY_MESSAGES"), 12
        )
        self.CHAT_MAX_MESSAGE_LENGTH = _parse_int(
            os.getenv("CHAT_MAX_MESSAGE_LENGTH"), 4000
        )

        # Twilio WhatsApp & Reminder Scheduler settings (Phase 14)
        self.TWILIO_ENABLED = _parse_bool(os.getenv("TWILIO_ENABLED"), False)
        self.TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID", "").strip()
        self.TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN", "").strip()
        self.TWILIO_WHATSAPP_NUMBER = (
            os.getenv("TWILIO_WHATSAPP_NUMBER") or "whatsapp:+14155238886"
        ).strip()
        self.TWILIO_WEBHOOK_URL = os.getenv("TWILIO_WEBHOOK_URL", "").strip()
        self.TWILIO_SANDBOX_MODE = _parse_bool(os.getenv("TWILIO_SANDBOX_MODE"), True)
        self.TWILIO_REMINDER_TEMPLATE_SID = os.getenv(
            "TWILIO_REMINDER_TEMPLATE_SID", ""
        ).strip()
        self.REMINDER_CHECK_INTERVAL_SECONDS = _parse_int(
            os.getenv("REMINDER_CHECK_INTERVAL_SECONDS"), 60
        )
        self.REMINDER_MAX_RETRIES = _parse_int(os.getenv("REMINDER_MAX_RETRIES"), 3)
        self.REMINDER_RETRY_INTERVAL_SECONDS = _parse_int(
            os.getenv("REMINDER_RETRY_INTERVAL_SECONDS"), 60
        )

    @property
    def SUPABASE_CLIENT_KEY(self) -> str:
        """Return publishable key or legacy anon key when configured."""
        return self.SUPABASE_PUBLISHABLE_KEY or self.SUPABASE_ANON_KEY

    def validate_supabase(self) -> None:
        """Validate required Supabase fields when the integration is enabled."""
        if not self.SUPABASE_ENABLED:
            return

        if not self.SUPABASE_URL or not self.SUPABASE_URL.startswith(("https://", "http://")):
            raise RuntimeError(
                "Supabase startup aborted: SUPABASE_URL must be a valid HTTP/HTTPS URL "
                "when SUPABASE_ENABLED=true."
            )

        if not self.SUPABASE_CLIENT_KEY:
            raise RuntimeError(
                "Supabase startup aborted: SUPABASE_PUBLISHABLE_KEY (or legacy "
                "SUPABASE_ANON_KEY) is required when SUPABASE_ENABLED=true."
            )

    def validate(self) -> None:
        """Hook for environment-specific startup validation."""
        self.validate_supabase()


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
        self.SUPABASE_ENABLED = False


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

        super().validate()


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
