"""Authenticated REST API route handlers for Medicine Management."""

from typing import Dict

from flask import Blueprint, g

from app.middleware.auth_middleware import require_auth
from app.schemas.medicine_schema import MedicineCreate
from app.services.medicine_service import add_medicine
from app.utils.responses import JsonResult, created_response
from app.utils.validators import parse_json_body, validate_schema

medicine_bp = Blueprint("medicines", __name__, url_prefix="/api/v1/medicines")


def _build_user_context() -> Dict[str, str]:
    return {
        "user_id": g.current_user_id,
        "access_token": g.access_token,
    }


@medicine_bp.post("")
@require_auth
def create_medicine_endpoint() -> JsonResult:
    """Create a manual medicine record
    ---
    tags:
      - Medicines
    security:
      - BearerAuth: []
    summary: Add a new medicine manually for the authenticated user
    description: Validates request body, derives user_id strictly from the verified JWT, sets source='manual' and status='active', and persists to Supabase.
    parameters:
      - in: body
        name: body
        required: true
        schema:
          type: object
          required:
            - medicine_name
          properties:
            medicine_name:
              type: string
              example: Paracetamol
            generic_name:
              type: string
              example: Paracetamol
            strength:
              type: string
              example: 500 mg
            medicine_form:
              type: string
              example: tablet
    responses:
      201:
        description: Medicine created successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Malformed JSON request body
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing or invalid authentication token
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Validation error (blank name, invalid date range, or unexpected protected field)
        schema:
          $ref: '#/definitions/ErrorResponse'
      503:
        description: Database service unavailable
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    raw_body = parse_json_body(require_non_empty=True)
    validated = validate_schema(MedicineCreate, raw_body)
    result = add_medicine(_build_user_context(), validated)
    return created_response(
        data=result,
        message="Medicine added successfully",
    )
