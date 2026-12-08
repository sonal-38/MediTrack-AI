"""Business logic service for system health, readiness, and API metadata."""

from datetime import datetime, timezone
from typing import Any, Dict

from flask import current_app


def get_health_status() -> Dict[str, Any]:
    """Return baseline liveness status for the API server."""
    return {
        "status": "healthy",
        "service": "MedGuardian AI / MedAware Backend",
        "version": current_app.config.get("API_VERSION", "1.0.0"),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def get_readiness_status() -> Dict[str, Any]:
    """Return dependency readiness without misreporting unconfigured integrations."""
    integrations = {
        "supabase": {
            "configured": False,
            "connected": False,
            "status": "not_configured",
        },
        "gemini": {
            "configured": False,
            "connected": False,
            "status": "not_configured",
        },
        "sider": {
            "configured": False,
            "connected": False,
            "status": "not_configured",
        },
        "twilio": {
            "configured": False,
            "connected": False,
            "status": "not_configured",
        },
    }

    return {
        "ready": True,
        "status": "core_ready_integrations_unconfigured",
        "message": (
            "Core Flask REST API foundation is ready. "
            "External integrations (Supabase, Gemini, SIDER, Twilio) are not configured in Phase 7."
        ),
        "integrations": integrations,
    }


def get_api_info() -> Dict[str, Any]:
    """Return public API metadata and documentation paths (never exposing secrets)."""
    return {
        "name": current_app.config.get("API_TITLE", "MedGuardian AI API"),
        "application": "MedAware — AI-Powered Medication Management & Side Effect Monitoring System",
        "version": current_app.config.get("API_VERSION", "1.0.0"),
        "description": current_app.config.get("API_DESCRIPTION", ""),
        "documentation": {
            "swagger_ui": "/apidocs/",
            "openapi_spec": "/apispec_1.json",
        },
        "endpoints": {
            "root": "/",
            "health": "/api/v1/health",
            "ready": "/api/v1/ready",
            "info": "/api/v1/info",
        },
    }
