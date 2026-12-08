"""System, health check, readiness, and API information route handlers."""

from flask import Blueprint

from app.services.system_service import (
    get_api_info,
    get_health_status,
    get_readiness_status,
)
from app.utils.responses import JsonResult, ok_response, service_unavailable_response

root_bp = Blueprint("root", __name__)
health_bp = Blueprint("health", __name__, url_prefix="/api/v1")


@root_bp.get("/")
def api_root() -> JsonResult:
    """API root overview
    ---
    tags:
      - System
    summary: Get API root metadata and documentation path
    description: Returns public API identification and links to Swagger UI documentation.
    responses:
      200:
        description: API overview retrieved successfully
        schema:
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/ApiInfoData'
      500:
        description: Unexpected server error
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    return ok_response(
        data=get_api_info(),
        message="MedGuardian AI / MedAware API is running",
    )


@health_bp.get("/health")
def health_check() -> JsonResult:
    """Liveness health check
    ---
    tags:
      - System
    summary: Check API server health
    description: Returns service liveness status, service name, and API version.
    responses:
      200:
        description: Service is healthy
        schema:
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/HealthStatusData'
      500:
        description: Service health check failure
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    return ok_response(
        data=get_health_status(),
        message="Service is healthy",
    )


@health_bp.get("/ready")
def readiness_check() -> JsonResult:
    """Dependency readiness check
    ---
    tags:
      - System
    summary: Check API readiness and external integration status
    description: Reports core API readiness and explicitly indicates unconfigured Phase 7 external services.
    responses:
      200:
        description: Readiness status retrieved successfully
        schema:
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/ReadinessStatusData'
      503:
        description: Core service unavailable
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    data = get_readiness_status()
    if not data.get("ready", False):
        return service_unavailable_response(
            message=data.get("message", "Configured dependency is unreachable"),
            code="DEPENDENCY_UNAVAILABLE",
            details=[data],
        )
    return ok_response(
        data=data,
        message="Core API foundation is ready",
    )


@health_bp.get("/info")
def api_info() -> JsonResult:
    """API metadata information
    ---
    tags:
      - System
    summary: Get application name, version, description, and docs URL
    description: Returns non-sensitive API metadata and available Swagger documentation paths.
    responses:
      200:
        description: API metadata retrieved successfully
        schema:
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/ApiInfoData'
      500:
        description: Unexpected server error
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    return ok_response(
        data=get_api_info(),
        message="API metadata retrieved successfully",
    )
