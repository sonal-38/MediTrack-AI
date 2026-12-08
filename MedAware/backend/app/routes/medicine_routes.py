"""Authenticated REST API route handlers for Medicine Management."""

from typing import Dict

from flask import Blueprint, g, request

from app.middleware.auth_middleware import require_auth
from app.schemas.medicine_schema import (
    MedicineCreate,
    MedicineFilter,
    MedicineUpdate,
)
from app.services.medicine_service import (
    add_medicine,
    archive_user_medicine,
    delete_user_medicine,
    edit_medicine,
    get_medicine_detail,
    get_user_medicine_summary,
    list_medicines,
    restore_user_medicine,
)
from app.utils.responses import JsonResult, created_response, ok_response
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


@medicine_bp.get("")
@require_auth
def list_medicines_endpoint() -> JsonResult:
    """List and search authenticated user's medicines
    ---
    tags:
      - Medicines
    security:
      - BearerAuth: []
    summary: Retrieve paginated medicines with search, filtering, and sorting
    description: Supports pagination (default 20, max 100), medicine/generic search, status, form, source, and deterministic sorting.
    parameters:
      - in: query
        name: page
        type: integer
        default: 1
      - in: query
        name: limit
        type: integer
        default: 20
      - in: query
        name: search
        type: string
      - in: query
        name: status
        type: string
        enum: [active, completed, archived, all]
      - in: query
        name: medicine_form
        type: string
      - in: query
        name: source
        type: string
        enum: [manual, ocr_confirmed, ocr, all]
      - in: query
        name: sort_by
        type: string
        enum: [created_at, updated_at, medicine_name, start_date, status]
      - in: query
        name: sort_order
        type: string
        enum: [asc, desc]
    responses:
      200:
        description: Medicines retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      401:
        description: Missing or invalid authentication token
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Invalid query filter parameters
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    query_payload = request.args.to_dict(flat=True)
    filters = validate_schema(MedicineFilter, query_payload)
    result = list_medicines(_build_user_context(), filters)
    return ok_response(
        data=result,
        message="Medicines retrieved successfully",
    )


@medicine_bp.get("/summary")
@require_auth
def get_medicine_summary_endpoint() -> JsonResult:
    """Get authenticated user's medicine summary counts
    ---
    tags:
      - Medicines
    security:
      - BearerAuth: []
    summary: Retrieve medicine counts by status and source plus recently added items
    responses:
      200:
        description: Medicine summary retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      401:
        description: Missing or invalid authentication token
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    summary = get_user_medicine_summary(_build_user_context())
    return ok_response(
        data=summary,
        message="Medicine summary retrieved successfully",
    )


@medicine_bp.get("/<medicine_id>")
@require_auth
def get_medicine_detail_endpoint(medicine_id: str) -> JsonResult:
    """Get details for a single owned medicine
    ---
    tags:
      - Medicines
    security:
      - BearerAuth: []
    summary: Retrieve details for an owned medicine UUID
    parameters:
      - in: path
        name: medicine_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Medicine details retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Invalid UUID format
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing or invalid authentication token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Medicine not found or not accessible
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    medicine = get_medicine_detail(_build_user_context(), medicine_id)
    return ok_response(
        data={"medicine": medicine},
        message="Medicine details retrieved successfully",
    )


@medicine_bp.patch("/<medicine_id>")
@require_auth
def update_medicine_endpoint(medicine_id: str) -> JsonResult:
    """Partially update an owned medicine
    ---
    tags:
      - Medicines
    security:
      - BearerAuth: []
    summary: Update permitted fields of an owned medicine record
    description: Updates only explicitly provided fields, supports clearing nullable fields via null, validates merged dates, and preserves ownership, source, and historical dose/schedule records.
    parameters:
      - in: path
        name: medicine_id
        required: true
        type: string
        format: uuid
      - in: body
        name: body
        required: true
        schema:
          type: object
          properties:
            strength:
              type: string
              example: 650 mg
            instructions:
              type: string
              example: Updated according to prescription
    responses:
      200:
        description: Medicine updated successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Malformed JSON or invalid medicine UUID
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing or invalid authentication token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Medicine not found or inaccessible
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Validation error or forbidden protected field
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    raw_body = parse_json_body(require_non_empty=True)
    validated = validate_schema(MedicineUpdate, raw_body)
    updated = edit_medicine(_build_user_context(), medicine_id, validated)
    return ok_response(
        data={"medicine": updated},
        message="Medicine updated successfully",
    )


@medicine_bp.patch("/<medicine_id>/archive")
@require_auth
def archive_medicine_endpoint(medicine_id: str) -> JsonResult:
    """Idempotently archive an owned medicine
    ---
    tags:
      - Medicines
    security:
      - BearerAuth: []
    summary: Archive an owned medicine while preserving historical records
    parameters:
      - in: path
        name: medicine_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Medicine archived (or already archived)
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Invalid UUID format
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing or invalid authentication token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Medicine not found or inaccessible
        schema:
          $ref: '#/definitions/ErrorResponse'
      409:
        description: Active schedules exist and must be handled before archiving
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    archived = archive_user_medicine(_build_user_context(), medicine_id)
    return ok_response(
        data={"medicine": archived},
        message="Medicine archived successfully",
    )


@medicine_bp.patch("/<medicine_id>/restore")
@require_auth
def restore_medicine_endpoint(medicine_id: str) -> JsonResult:
    """Idempotently restore an archived medicine to active
    ---
    tags:
      - Medicines
    security:
      - BearerAuth: []
    summary: Restore an owned archived medicine without automatically restarting past schedules
    parameters:
      - in: path
        name: medicine_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Medicine restored (or already active)
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Invalid UUID format
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing or invalid authentication token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Medicine not found or inaccessible
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    restored = restore_user_medicine(_build_user_context(), medicine_id)
    return ok_response(
        data={"medicine": restored},
        message="Medicine restored to active status",
    )


@medicine_bp.delete("/<medicine_id>")
@require_auth
def delete_medicine_endpoint(medicine_id: str) -> JsonResult:
    """Permanently delete an unreferenced medicine
    ---
    tags:
      - Medicines
    security:
      - BearerAuth: []
    summary: Delete an owned medicine only if no protected history references it
    parameters:
      - in: path
        name: medicine_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Medicine permanently deleted
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Invalid UUID format
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing or invalid authentication token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Medicine not found or inaccessible
        schema:
          $ref: '#/definitions/ErrorResponse'
      409:
        description: Protected schedules, dose logs, or symptom associations reference this medicine
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    deleted = delete_user_medicine(_build_user_context(), medicine_id)
    return ok_response(
        data=deleted,
        message="Medicine permanently deleted",
    )
