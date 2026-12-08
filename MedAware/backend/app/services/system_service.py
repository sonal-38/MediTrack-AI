"""Business logic service for system health, readiness, and API metadata."""

from datetime import datetime, timezone
from typing import Any, Dict

from flask import current_app

from app.services.supabase_service import check_supabase_connectivity


def get_health_status() -> Dict[str, Any]:
    """Return baseline liveness status for the API server."""
    return {
        "status": "healthy",
        "service": "MedGuardian AI / MedAware Backend",
        "version": current_app.config.get("API_VERSION", "1.0.0"),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def get_readiness_status() -> Dict[str, Any]:
    """Return dependency readiness and accurate Supabase connection status."""
    supabase_state = check_supabase_connectivity()
    integrations = {
        "supabase": supabase_state,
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

    supabase_configured = bool(supabase_state.get("configured"))
    supabase_connected = bool(supabase_state.get("connected"))
    if supabase_configured and not supabase_connected:
        status_label = "core_ready_supabase_unreachable"
        message = (
            "Core Flask API is running, but configured Supabase service is currently unreachable."
        )
    elif supabase_connected:
        status_label = "ready_with_supabase"
        message = (
            "Core Flask API and Supabase connection are ready. "
            "Gemini, SIDER, and Twilio remain unconfigured."
        )
    else:
        status_label = "core_ready_integrations_unconfigured"
        message = (
            "Core Flask REST API foundation is ready. "
            "External integrations (Supabase, Gemini, SIDER, Twilio) are not configured."
        )

    return {
        "ready": not (supabase_configured and not supabase_connected),
        "status": status_label,
        "message": message,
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
            "auth_me": "/api/v1/auth/me",
            "profile": "/api/v1/profile",
            "medicines": "/api/v1/medicines",
            "medicines_summary": "/api/v1/medicines/summary",
        },
    }
