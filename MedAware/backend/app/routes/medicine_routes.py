"""Authenticated REST API route handlers for Medicine Management."""

from typing import Dict

from flask import Blueprint, g, request

from app.middleware.auth_middleware import require_auth
from app.schemas.medicine_schema import (
    MedicineCreate,
    MedicineFilter,
    MedicineUpdate,
)
from app.schemas.side_effect_schema import CatalogMappingUpdateRequest
from app.services.drug_normalization_service import (
    resolve_user_medicine,
    update_medicine_catalog_mapping,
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
    description: Validates request body, derives user_id strictly from the verified JWT, sets source='manual' and status='active', persists to Supabase, and returns a non-blocking duplicate warning if a similar active entry exists.
    parameters:
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/MedicineCreateRequest'
    responses:
      201:
        description: Medicine created successfully
        schema:
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/MedicineCreateData'
      400:
        description: Malformed JSON request body
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Validation failed (blank medicine_name, invalid date range, unsupported form, or forbidden protected field)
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
    summary: Retrieve paginated medicines with search, filtering, and deterministic sorting
    description: Supports pagination (default 20, max 100), medicine/generic search, status/form/source filters, and explicit sorting.
    parameters:
      - in: query
        name: page
        type: integer
        default: 1
        description: Page number (1-indexed)
      - in: query
        name: limit
        type: integer
        default: 20
        description: Items per page (1-100)
      - in: query
        name: search
        type: string
        description: Search by medicine_name or generic_name
      - in: query
        name: status
        type: string
        enum: [active, completed, archived, all]
        default: all
      - in: query
        name: medicine_form
        type: string
        description: Filter by canonical medicine form or 'other'
      - in: query
        name: source
        type: string
        enum: [manual, ocr_confirmed, ocr, all]
        default: all
      - in: query
        name: sort_by
        type: string
        enum: [created_at, updated_at, medicine_name, start_date, status]
        default: created_at
      - in: query
        name: sort_order
        type: string
        enum: [asc, desc]
        default: desc
    responses:
      200:
        description: Paginated medicines retrieved successfully
        schema:
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/MedicineListData'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Invalid query filter parameters
        schema:
          $ref: '#/definitions/ErrorResponse'
      503:
        description: Database service unavailable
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
    summary: Retrieve total, active, archived, manual, OCR-confirmed counts and recent medicines
    responses:
      200:
        description: Medicine summary retrieved successfully
        schema:
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/MedicineSummaryData'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
      503:
        description: Database service unavailable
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
    summary: Retrieve full details for a single owned medicine UUID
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
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/MedicineDetailData'
      400:
        description: Invalid medicine UUID format
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Medicine not found or inaccessible
        schema:
          $ref: '#/definitions/ErrorResponse'
      503:
        description: Database service unavailable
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
    description: Updates only explicitly supplied fields, supports clearing optional fields via null, validates merged start/end dates, and preserves ownership, source, and historical dose/schedule records.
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
          $ref: '#/definitions/MedicineUpdateRequest'
    responses:
      200:
        description: Medicine updated successfully
        schema:
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/MedicineDetailData'
      400:
        description: Malformed JSON or invalid medicine UUID format
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Medicine not found or inaccessible
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Validation error, invalid merged date range, or forbidden protected field
        schema:
          $ref: '#/definitions/ErrorResponse'
      503:
        description: Database service unavailable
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
    summary: Archive an owned medicine while preserving historical dose, symptom, and report records
    parameters:
      - in: path
        name: medicine_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Medicine archived successfully
        schema:
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/MedicineDetailData'
      400:
        description: Invalid UUID format
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Medicine not found or inaccessible
        schema:
          $ref: '#/definitions/ErrorResponse'
      409:
        description: Active or upcoming medication schedules exist and must be handled first
        schema:
          $ref: '#/definitions/ErrorResponse'
      503:
        description: Database service unavailable
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    confirm_flag = str(request.args.get("confirm_stop_schedules", "")).strip().lower() in {
        "1",
        "true",
        "yes",
    }
    if not confirm_flag and request.is_json:
        body = request.get_json(silent=True) or {}
        if isinstance(body, dict):
            confirm_flag = bool(body.get("confirm_stop_schedules", False))
    archived = archive_user_medicine(
        _build_user_context(), medicine_id, confirm_stop_schedules=confirm_flag
    )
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
    summary: Restore an archived medicine to active without automatically restarting previous schedules
    parameters:
      - in: path
        name: medicine_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Medicine restored successfully
        schema:
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/MedicineDetailData'
      400:
        description: Invalid UUID format
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Medicine not found or inaccessible
        schema:
          $ref: '#/definitions/ErrorResponse'
      503:
        description: Database service unavailable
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
    summary: Permanently delete an owned medicine only when no protected schedules, doses, or symptoms reference it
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
          allOf:
            - $ref: '#/definitions/SuccessResponse'
            - type: object
              properties:
                data:
                  $ref: '#/definitions/MedicineDeleteData'
      400:
        description: Invalid UUID format
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Medicine not found or inaccessible
        schema:
          $ref: '#/definitions/ErrorResponse'
      409:
        description: Protected schedules, dose logs, or symptom associations reference this medicine (archive recommended)
        schema:
          $ref: '#/definitions/ErrorResponse'
      503:
        description: Database service unavailable
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    deleted = delete_user_medicine(_build_user_context(), medicine_id)
    return ok_response(
        data=deleted,
        message="Medicine permanently deleted",
    )


@medicine_bp.post("/<medicine_id>/resolve")
@require_auth
def resolve_medicine_endpoint(medicine_id: str) -> JsonResult:
    """Resolve an owned medicine against the SIDER drug catalog
    ---
    tags:
      - Medicines
      - Side Effects
    security:
      - BearerAuth: []
    summary: Resolve an owned medicine's name or generic name to SIDER drug_catalog candidates
    parameters:
      - in: path
        name: medicine_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Resolution candidates returned
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Invalid UUID format
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Medicine not found or inaccessible
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    result = resolve_user_medicine(_build_user_context(), medicine_id)
    return ok_response(data=result, message="Medicine catalog resolution completed")


@medicine_bp.patch("/<medicine_id>/catalog-mapping")
@require_auth
def update_medicine_catalog_mapping_endpoint(medicine_id: str) -> JsonResult:
    """Confirm or update a medicine's SIDER catalog mapping
    ---
    tags:
      - Medicines
      - Side Effects
    security:
      - BearerAuth: []
    summary: Confirm a verified SIDER drug_catalog mapping or mark as manual_entry/unmapped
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
          $ref: '#/definitions/CatalogMappingUpdateRequest'
    responses:
      200:
        description: Medicine catalog mapping updated
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Invalid UUID or malformed JSON
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Medicine or catalog drug not found
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Validation failed
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    payload = parse_json_body()
    validated = validate_schema(CatalogMappingUpdateRequest, payload)
    updated = update_medicine_catalog_mapping(
        _build_user_context(),
        medicine_id,
        catalog_drug_id=validated.catalog_drug_id,
        mapping_status=validated.mapping_status,
    )
    return ok_response(data=updated, message="Medicine catalog mapping updated")
