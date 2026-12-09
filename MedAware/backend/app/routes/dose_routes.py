"""Authenticated REST API routes for Daily Dose Tracking and History."""

from typing import Dict

from flask import Blueprint, g, request

from app.middleware.auth_middleware import require_auth
from app.schemas.dose_schema import DoseHistoryFilter, DoseStatusUpdate
from app.schemas.profile_schema import is_valid_iana_timezone
from app.services.dose_generation_service import DEFAULT_TIMEZONE
from app.services.dose_tracking_service import (
    correct_dose_status,
    get_dose_detail,
    get_today_doses,
    get_upcoming_doses_list,
    list_dose_history,
    mark_dose_skipped,
    mark_dose_taken,
)
from app.utils.responses import JsonResult, ok_response
from app.utils.validators import parse_json_body, validate_schema

dose_bp = Blueprint("doses", __name__, url_prefix="/api/v1/doses")


def _user_context() -> Dict[str, str]:
    return {
        "user_id": g.current_user_id,
        "access_token": g.access_token,
    }


def _resolve_req_timezone() -> str:
    candidate = str(request.args.get("timezone") or DEFAULT_TIMEZONE).strip()
    return candidate if is_valid_iana_timezone(candidate) else DEFAULT_TIMEZONE


@dose_bp.get("/today")
@require_auth
def get_today_doses_endpoint() -> JsonResult:
    """Get today's doses in the user's timezone
    ---
    tags:
      - Dose Tracking
    security:
      - BearerAuth: []
    summary: Retrieve today's scheduled doses grouped/sorted chronologically
    parameters:
      - in: query
        name: timezone
        type: string
        default: Asia/Kolkata
    responses:
      200:
        description: Today's doses retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      401:
        description: Unauthorized
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    result = get_today_doses(_user_context(), tz_name=_resolve_req_timezone())
    return ok_response(data=result, message="Today's doses retrieved successfully")


@dose_bp.get("/upcoming")
@require_auth
def get_upcoming_doses_endpoint() -> JsonResult:
    """Get upcoming and pending doses
    ---
    tags:
      - Dose Tracking
    security:
      - BearerAuth: []
    summary: Retrieve upcoming and currently pending doses sorted chronologically
    parameters:
      - in: query
        name: timezone
        type: string
        default: Asia/Kolkata
      - in: query
        name: limit
        type: integer
        default: 20
    responses:
      200:
        description: Upcoming doses retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    try:
        limit = int(request.args.get("limit", "20"))
    except ValueError:
        limit = 20
    result = get_upcoming_doses_list(
        _user_context(), tz_name=_resolve_req_timezone(), limit=limit
    )
    return ok_response(data=result, message="Upcoming doses retrieved successfully")


@dose_bp.get("/history")
@require_auth
def get_dose_history_endpoint() -> JsonResult:
    """Get paginated medication dose history
    ---
    tags:
      - Dose Tracking
    security:
      - BearerAuth: []
    summary: Retrieve paginated dose history with date-range, medicine, and status filters
    parameters:
      - in: query
        name: start_date
        type: string
        format: date
      - in: query
        name: end_date
        type: string
        format: date
      - in: query
        name: medicine_id
        type: string
        format: uuid
      - in: query
        name: status
        type: string
        enum: [upcoming, pending, taken, skipped, missed, cancelled, all]
      - in: query
        name: search
        type: string
      - in: query
        name: timezone
        type: string
        default: Asia/Kolkata
      - in: query
        name: page
        type: integer
        default: 1
      - in: query
        name: limit
        type: integer
        default: 20
    responses:
      200:
        description: Dose history retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      422:
        description: Invalid history filter parameters
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    filters = validate_schema(DoseHistoryFilter, request.args.to_dict(flat=True))
    result = list_dose_history(_user_context(), filters)
    return ok_response(data=result, message="Medication history retrieved successfully")


@dose_bp.get("/<dose_id>")
@require_auth
def get_dose_detail_endpoint(dose_id: str) -> JsonResult:
    """Get details for a single owned dose record
    ---
    tags:
      - Dose Tracking
    security:
      - BearerAuth: []
    parameters:
      - in: path
        name: dose_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Dose details retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      404:
        description: Dose not found or inaccessible
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    dose = get_dose_detail(_user_context(), dose_id, tz_name=_resolve_req_timezone())
    return ok_response(data={"dose": dose}, message="Dose details retrieved successfully")


@dose_bp.patch("/<dose_id>/taken")
@require_auth
def mark_dose_taken_endpoint(dose_id: str) -> JsonResult:
    """Mark an owned dose as taken
    ---
    tags:
      - Dose Tracking
    security:
      - BearerAuth: []
    parameters:
      - in: path
        name: dose_id
        required: true
        type: string
        format: uuid
      - in: body
        name: body
        required: false
        schema:
          $ref: '#/definitions/DoseStatusUpdateRequest'
    responses:
      200:
        description: Dose marked as taken
        schema:
          $ref: '#/definitions/SuccessResponse'
      409:
        description: Dose already taken or cancelled
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    raw_body = parse_json_body(require_non_empty=False)
    payload = validate_schema(DoseStatusUpdate, raw_body) if raw_body else DoseStatusUpdate()
    dose = mark_dose_taken(
        _user_context(), dose_id, payload, tz_name=_resolve_req_timezone()
    )
    return ok_response(data={"dose": dose}, message="Dose marked as taken")


@dose_bp.patch("/<dose_id>/skipped")
@require_auth
def mark_dose_skipped_endpoint(dose_id: str) -> JsonResult:
    """Mark an owned dose as skipped
    ---
    tags:
      - Dose Tracking
    security:
      - BearerAuth: []
    parameters:
      - in: path
        name: dose_id
        required: true
        type: string
        format: uuid
      - in: body
        name: body
        required: false
        schema:
          $ref: '#/definitions/DoseStatusUpdateRequest'
    responses:
      200:
        description: Dose marked as skipped
        schema:
          $ref: '#/definitions/SuccessResponse'
      409:
        description: Dose already skipped or cancelled
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    raw_body = parse_json_body(require_non_empty=False)
    payload = validate_schema(DoseStatusUpdate, raw_body) if raw_body else DoseStatusUpdate()
    dose = mark_dose_skipped(
        _user_context(), dose_id, payload, tz_name=_resolve_req_timezone()
    )
    return ok_response(data={"dose": dose}, message="Dose marked as skipped")


@dose_bp.patch("/<dose_id>/correct")
@require_auth
def correct_dose_status_endpoint(dose_id: str) -> JsonResult:
    """Correct a dose record status while preserving audit history
    ---
    tags:
      - Dose Tracking
    security:
      - BearerAuth: []
    parameters:
      - in: path
        name: dose_id
        required: true
        type: string
        format: uuid
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/DoseStatusUpdateRequest'
    responses:
      200:
        description: Dose status corrected
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Target status missing or invalid dose UUID
        schema:
          $ref: '#/definitions/ErrorResponse'
      409:
        description: Cancelled dose cannot be corrected
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    raw_body = parse_json_body(require_non_empty=True)
    payload = validate_schema(DoseStatusUpdate, raw_body)
    dose = correct_dose_status(
        _user_context(), dose_id, payload, tz_name=_resolve_req_timezone()
    )
    return ok_response(data={"dose": dose}, message="Dose status corrected")
