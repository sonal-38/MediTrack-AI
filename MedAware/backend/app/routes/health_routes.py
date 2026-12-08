"""System, health check, readiness, and API information route handlers."""

from flask import Blueprint

from app.services.system_service import (
    get_api_info,
    get_health_status,
    get_readiness_status,
)
from app.utils.responses import JsonResult, ok_response

root_bp = Blueprint("root", __name__)
health_bp = Blueprint("health", __name__, url_prefix="/api/v1")


@root_bp.get("/")
def api_root() -> JsonResult:
    """Return API overview metadata and Swagger documentation path."""
    return ok_response(
        data=get_api_info(),
        message="MedGuardian AI / MedAware API is running",
    )


@health_bp.get("/health")
def health_check() -> JsonResult:
    """Return API liveness status, service name, and version."""
    return ok_response(
        data=get_health_status(),
        message="Service is healthy",
    )


@health_bp.get("/ready")
def readiness_check() -> JsonResult:
    """Return application readiness and integration configuration status."""
    return ok_response(
        data=get_readiness_status(),
        message="Core API foundation is ready",
    )


@health_bp.get("/info")
def api_info() -> JsonResult:
    """Return public API application metadata and documentation URLs."""
    return ok_response(
        data=get_api_info(),
        message="API metadata retrieved successfully",
    )
