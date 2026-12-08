"""Tests for Flask application initialization and environment config validation."""

import pytest

from app import create_app


def test_testing_config_defaults_and_upload_limit(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("MAX_CONTENT_LENGTH", raising=False)
    app = create_app("testing")
    assert app.config["APP_ENV"] == "testing"
    assert app.config["TESTING"] is True
    assert app.config["DEBUG"] is False
    assert app.config["MAX_DOCUMENT_SIZE_BYTES"] == 10 * 1024 * 1024
    assert app.config["MAX_CONTENT_LENGTH"] == 11 * 1024 * 1024


def test_invalid_environment_name_raises_value_error() -> None:
    with pytest.raises(ValueError, match="Unsupported APP_ENV"):
        create_app("staging_invalid")


@pytest.mark.parametrize(
    "secret_key,cors_origins",
    [
        ("", "https://app.medaware.example"),
        ("dev-only-secret-key", "https://app.medaware.example"),
        ("too-short", "https://app.medaware.example"),
        ("strong-production-secret-key-2026", ""),
        ("strong-production-secret-key-2026", "*"),
    ],
)
def test_production_config_fails_safely_on_missing_or_unsafe_settings(
    monkeypatch: pytest.MonkeyPatch, secret_key: str, cors_origins: str
) -> None:
    monkeypatch.setenv("SECRET_KEY", secret_key)
    monkeypatch.setenv("CORS_ORIGINS", cors_origins)
    with pytest.raises(RuntimeError, match="Production startup aborted"):
        create_app("production")


def test_production_config_succeeds_with_explicit_secret_and_origins(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SECRET_KEY", "strong-production-secret-key-2026")
    monkeypatch.setenv("CORS_ORIGINS", "https://medaware.example.com,https://app.medaware.example.com")
    monkeypatch.setenv("SUPABASE_ENABLED", "false")

    app = create_app("production")
    assert app.config["APP_ENV"] == "production"
    assert app.config["DEBUG"] is False
    assert app.config["TESTING"] is False
    assert app.config["CORS_ORIGINS"] == [
        "https://medaware.example.com",
        "https://app.medaware.example.com",
    ]
