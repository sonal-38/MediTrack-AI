"""Authenticated REST API route handlers for symptom records and longitudinal history."""

from typing import Dict

from flask import Blueprint, g, request

from app.middleware.auth_middleware import require_auth
from app.schemas.symptom_schema import (
    SymptomCreate,
    SymptomFilter,
    SymptomResolveRequest,
    SymptomUpdate,
)
from app.services.symptom_service import (
    confirm_user_symptom,
    create_manual_symptom,
    discard_user_symptom,
    get_user_symptom_detail,
    get_user_symptom_summary,
    list_symptom_associations,
    list_symptom_updates,
    list_user_symptoms,
    resolve_user_symptom,
    update_user_symptom,
)
from app.utils.responses import JsonResult, created_response, ok_response
from app.utils.validators import parse_json_body, validate_schema

symptom_bp = Blueprint("symptoms", __name__, url_prefix="/api/v1/symptoms")


def _build_user_context() -> Dict[str, str]:
    return {
        "user_id": g.current_user_id,
        "access_token": g.access_token,
    }


@symptom_bp.post("")
@require_auth
def create_symptom_endpoint() -> JsonResult:
    """Create a symptom record manually
    ---
    tags:
      - Symptoms
    security:
      - BearerAuth: []
    summary: Record a patient symptom entry
    parameters:
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/SymptomCreateRequest'
    responses:
      201:
        description: Symptom record created
        schema:
          $ref: '#/definitions/SuccessResponse'
      422:
        description: Validation failed
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    payload = parse_json_body()
    validated = validate_schema(SymptomCreate, payload)
    record = create_manual_symptom(_build_user_context(), validated)
    return created_response(data={"symptom": record}, message="Symptom recorded successfully")


@symptom_bp.get("")
@require_auth
def list_symptoms_endpoint() -> JsonResult:
    """List symptom records with filtering and pagination
    ---
    tags:
      - Symptoms
    security:
      - BearerAuth: []
    summary: Retrieve symptom history filtered by date, severity, confirmation status, or resolution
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
        name: search
        type: string
      - in: query
        name: severity
        type: string
      - in: query
        name: confirmation_status
        type: string
        enum: [draft, confirmed, discarded]
      - in: query
        name: resolution_status
        type: string
        enum: [ongoing, improving, resolved, unknown]
      - in: query
        name: medicine_id
        type: string
        format: uuid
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
        description: Symptom records retrieved
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    filters = validate_schema(SymptomFilter, dict(request.args))
    result = list_user_symptoms(_build_user_context(), filters)
    return ok_response(data=result, message="Symptoms retrieved successfully")


@symptom_bp.get("/summary")
@require_auth
def symptom_summary_endpoint() -> JsonResult:
    """Get summary counts of confirmed, ongoing, resolved, and draft symptoms
    ---
    tags:
      - Symptoms
    security:
      - BearerAuth: []
    summary: Retrieve symptom summary counts for the authenticated user
    responses:
      200:
        description: Symptom summary returned
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    summary = get_user_symptom_summary(_build_user_context())
    return ok_response(data=summary, message="Symptom summary retrieved")


@symptom_bp.get("/<symptom_id>")
@require_auth
def get_symptom_endpoint(symptom_id: str) -> JsonResult:
    """Get detailed symptom record including SIDER associations and update audit trail
    ---
    tags:
      - Symptoms
    security:
      - BearerAuth: []
    summary: Retrieve a single owned symptom record with associations and history
    parameters:
      - in: path
        name: symptom_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Symptom record retrieved
        schema:
          $ref: '#/definitions/SuccessResponse'
      404:
        description: Symptom record not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    record = get_user_symptom_detail(_build_user_context(), symptom_id)
    return ok_response(data={"symptom": record}, message="Symptom record retrieved")


@symptom_bp.patch("/<symptom_id>")
@require_auth
def update_symptom_endpoint(symptom_id: str) -> JsonResult:
    """Edit an owned symptom record
    ---
    tags:
      - Symptoms
    security:
      - BearerAuth: []
    summary: Update severity, onset, duration, resolution, or notes and record an audit log entry
    parameters:
      - in: path
        name: symptom_id
        required: true
        type: string
        format: uuid
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/SymptomUpdateRequest'
    responses:
      200:
        description: Symptom record updated
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    payload = parse_json_body()
    validated = validate_schema(SymptomUpdate, payload)
    updated = update_user_symptom(_build_user_context(), symptom_id, validated)
    return ok_response(data={"symptom": updated}, message="Symptom record updated")


@symptom_bp.patch("/<symptom_id>/confirm")
@require_auth
def confirm_symptom_endpoint(symptom_id: str) -> JsonResult:
    """Confirm a draft symptom record
    ---
    tags:
      - Symptoms
    security:
      - BearerAuth: []
    summary: Confirm a draft symptom episode so it appears in confirmed history and analytics
    parameters:
      - in: path
        name: symptom_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Symptom confirmed
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    confirmed = confirm_user_symptom(_build_user_context(), symptom_id)
    return ok_response(data={"symptom": confirmed}, message="Symptom record confirmed")


@symptom_bp.patch("/<symptom_id>/discard")
@require_auth
def discard_symptom_endpoint(symptom_id: str) -> JsonResult:
    """Discard a draft symptom record
    ---
    tags:
      - Symptoms
    security:
      - BearerAuth: []
    summary: Mark a draft symptom record as discarded
    parameters:
      - in: path
        name: symptom_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Symptom discarded
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    discarded = discard_user_symptom(_build_user_context(), symptom_id)
    return ok_response(data={"symptom": discarded}, message="Symptom record discarded")


@symptom_bp.patch("/<symptom_id>/resolve")
@require_auth
def resolve_symptom_endpoint(symptom_id: str) -> JsonResult:
    """Mark a symptom record as improving or resolved
    ---
    tags:
      - Symptoms
    security:
      - BearerAuth: []
    summary: Update resolution status of an owned symptom record
    parameters:
      - in: path
        name: symptom_id
        required: true
        type: string
        format: uuid
      - in: body
        name: body
        required: false
        schema:
          $ref: '#/definitions/SymptomResolveRequest'
    responses:
      200:
        description: Symptom resolution updated
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    payload = parse_json_body(require_non_empty=False)
    validated = validate_schema(SymptomResolveRequest, payload)
    resolved = resolve_user_symptom(
        _build_user_context(),
        symptom_id,
        resolution_status=validated.resolution_status,
        notes=validated.notes,
    )
    return ok_response(data={"symptom": resolved}, message="Symptom resolution updated")


@symptom_bp.get("/<symptom_id>/associations")
@require_auth
def get_symptom_associations_endpoint(symptom_id: str) -> JsonResult:
    """Get documented SIDER medication associations for a symptom record
    ---
    tags:
      - Symptoms
    security:
      - BearerAuth: []
    summary: List SIDER 4.1 association snapshots linked to a symptom record
    parameters:
      - in: path
        name: symptom_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Associations returned
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    items = list_symptom_associations(_build_user_context(), symptom_id)
    return ok_response(data={"items": items}, message="Symptom associations retrieved")


@symptom_bp.get("/<symptom_id>/updates")
@require_auth
def get_symptom_updates_endpoint(symptom_id: str) -> JsonResult:
    """Get audit history of updates to a symptom record
    ---
    tags:
      - Symptoms
    security:
      - BearerAuth: []
    summary: List longitudinal update entries for a symptom record
    parameters:
      - in: path
        name: symptom_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Update history returned
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    items = list_symptom_updates(_build_user_context(), symptom_id)
    return ok_response(data={"items": items}, message="Symptom update history retrieved")
