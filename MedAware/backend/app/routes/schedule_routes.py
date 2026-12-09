"""Authenticated REST API routes for Medication Scheduling."""

from typing import Dict

from flask import Blueprint, g, request

from app.middleware.auth_middleware import require_auth
from app.schemas.schedule_schema import (
    ScheduleCreate,
    ScheduleFilter,
    ScheduleUpdate,
)
from app.services.schedule_service import (
    cancel_schedule,
    create_schedule,
    get_schedule_by_id,
    get_schedule_summary,
    get_schedules,
    pause_schedule,
    resume_schedule,
    update_schedule,
)
from app.utils.responses import JsonResult, created_response, ok_response
from app.utils.validators import parse_json_body, validate_schema

schedule_bp = Blueprint("schedules", __name__, url_prefix="/api/v1/schedules")


def _user_context() -> Dict[str, str]:
    return {
        "user_id": g.current_user_id,
        "access_token": g.access_token,
    }


@schedule_bp.post("")
@require_auth
def create_schedule_endpoint() -> JsonResult:
    """Create a medication schedule
    ---
    tags:
      - Medication Schedules
    security:
      - BearerAuth: []
    summary: Create a schedule with one or more daily timings and generate initial doses
    parameters:
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/ScheduleCreateRequest'
    responses:
      201:
        description: Medication schedule created successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      401:
        description: Missing or invalid authentication token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Referenced medicine not found
        schema:
          $ref: '#/definitions/ErrorResponse'
      409:
        description: Archived medicine or overlapping schedule timings conflict
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Validation error
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    raw_body = parse_json_body(require_non_empty=True)
    payload = validate_schema(ScheduleCreate, raw_body)
    result = create_schedule(_user_context(), payload)
    return created_response(
        data=result,
        message="Medication schedule created successfully",
    )


@schedule_bp.get("")
@require_auth
def list_schedules_endpoint() -> JsonResult:
    """List authenticated user's medication schedules
    ---
    tags:
      - Medication Schedules
    security:
      - BearerAuth: []
    summary: List schedules with medicine, status, date-range, and upcoming filters
    parameters:
      - in: query
        name: medicine_id
        type: string
        format: uuid
      - in: query
        name: status
        type: string
        enum: [active, paused, upcoming, completed, cancelled, archived, all]
      - in: query
        name: start_date
        type: string
        format: date
      - in: query
        name: end_date
        type: string
        format: date
      - in: query
        name: upcoming_only
        type: boolean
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
        description: Schedules retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      401:
        description: Unauthorized
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Invalid query filter
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    filters = validate_schema(ScheduleFilter, request.args.to_dict(flat=True))
    result = get_schedules(_user_context(), filters)
    return ok_response(
        data=result,
        message="Medication schedules retrieved successfully",
    )


@schedule_bp.get("/summary")
@require_auth
def get_schedule_summary_endpoint() -> JsonResult:
    """Get medication schedule summary counts
    ---
    tags:
      - Medication Schedules
    security:
      - BearerAuth: []
    summary: Retrieve active, paused, completed, cancelled, and unscheduled medicine counts
    responses:
      200:
        description: Schedule summary retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      401:
        description: Unauthorized
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    summary = get_schedule_summary(_user_context())
    return ok_response(
        data=summary,
        message="Schedule summary retrieved successfully",
    )


@schedule_bp.get("/<schedule_id>")
@require_auth
def get_schedule_detail_endpoint(schedule_id: str) -> JsonResult:
    """Get single medication schedule details
    ---
    tags:
      - Medication Schedules
    security:
      - BearerAuth: []
    summary: Retrieve a single owned medication schedule and its timing slots
    parameters:
      - in: path
        name: schedule_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Schedule retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Invalid UUID format
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Schedule not found or inaccessible
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    schedule = get_schedule_by_id(_user_context(), schedule_id)
    return ok_response(
        data={"schedule": schedule},
        message="Medication schedule retrieved successfully",
    )


@schedule_bp.patch("/<schedule_id>")
@require_auth
def update_schedule_endpoint(schedule_id: str) -> JsonResult:
    """Update a medication schedule
    ---
    tags:
      - Medication Schedules
    security:
      - BearerAuth: []
    summary: Update schedule dates, weekdays, timezone, or timings while preserving past doses
    parameters:
      - in: path
        name: schedule_id
        required: true
        type: string
        format: uuid
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/ScheduleUpdateRequest'
    responses:
      200:
        description: Schedule updated successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      409:
        description: Cancelled schedule or overlapping timing conflict
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Validation error
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    raw_body = parse_json_body(require_non_empty=True)
    payload = validate_schema(ScheduleUpdate, raw_body)
    result = update_schedule(_user_context(), schedule_id, payload)
    return ok_response(
        data=result,
        message="Medication schedule updated successfully",
    )


@schedule_bp.patch("/<schedule_id>/pause")
@require_auth
def pause_schedule_endpoint(schedule_id: str) -> JsonResult:
    """Pause an active medication schedule
    ---
    tags:
      - Medication Schedules
    security:
      - BearerAuth: []
    summary: Pause a schedule and cancel future unrecorded doses while preserving history
    parameters:
      - in: path
        name: schedule_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Schedule paused successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      409:
        description: Cancelled schedule cannot be paused
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    result = pause_schedule(_user_context(), schedule_id)
    return ok_response(
        data=result,
        message="Medication schedule paused successfully",
    )


@schedule_bp.patch("/<schedule_id>/resume")
@require_auth
def resume_schedule_endpoint(schedule_id: str) -> JsonResult:
    """Resume a paused medication schedule
    ---
    tags:
      - Medication Schedules
    security:
      - BearerAuth: []
    summary: Resume a paused schedule and generate future doses from now onward
    parameters:
      - in: path
        name: schedule_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Schedule resumed successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      409:
        description: Cancelled schedule cannot be resumed
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    result = resume_schedule(_user_context(), schedule_id)
    return ok_response(
        data=result,
        message="Medication schedule resumed successfully",
    )


@schedule_bp.patch("/<schedule_id>/cancel")
@require_auth
def cancel_schedule_endpoint(schedule_id: str) -> JsonResult:
    """Cancel a medication schedule
    ---
    tags:
      - Medication Schedules
    security:
      - BearerAuth: []
    summary: Cancel a schedule, cancel future unrecorded doses, and preserve history
    parameters:
      - in: path
        name: schedule_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Schedule cancelled successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      404:
        description: Schedule not found or inaccessible
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    result = cancel_schedule(_user_context(), schedule_id)
    return ok_response(
        data=result,
        message="Medication schedule cancelled successfully",
    )
