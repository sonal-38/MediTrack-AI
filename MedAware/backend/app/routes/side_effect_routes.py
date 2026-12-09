"""Authenticated REST API route handlers for SIDER drug catalog and side-effect matching."""

from typing import Dict
from uuid import UUID

from flask import Blueprint, g, request

from app.middleware.auth_middleware import require_auth
from app.middleware.error_handler import BadRequestException, NotFoundException
from app.repositories.drug_repository import (
    get_drug_by_id,
    get_drug_side_effects,
    get_latest_dataset_info,
    get_side_effect_by_id,
    search_drugs,
    search_side_effects,
)
from app.schemas.side_effect_schema import SideEffectMatchRequest
from app.services.side_effect_service import match_user_symptoms_with_medicines
from app.utils.responses import JsonResult, ok_response
from app.utils.validators import parse_json_body, validate_schema

drugs_bp = Blueprint("drugs", __name__, url_prefix="/api/v1/drugs")
side_effects_bp = Blueprint("side_effects", __name__, url_prefix="/api/v1/side-effects")


def _build_user_context() -> Dict[str, str]:
    return {
        "user_id": g.current_user_id,
        "access_token": g.access_token,
    }


def _parse_pagination() -> tuple[int, int]:
    try:
        page = int(request.args.get("page", 1))
    except (TypeError, ValueError) as exc:
        raise BadRequestException(message="page must be an integer", code="VALIDATION_ERROR") from exc
    try:
        limit = int(request.args.get("limit", 20))
    except (TypeError, ValueError) as exc:
        raise BadRequestException(message="limit must be an integer", code="VALIDATION_ERROR") from exc

    if page < 1:
        raise BadRequestException(message="page must be >= 1", code="VALIDATION_ERROR")
    if limit < 1 or limit > 100:
        raise BadRequestException(message="limit must be between 1 and 100", code="VALIDATION_ERROR")
    return page, limit


def _validate_uuid(value: str, label: str) -> str:
    try:
        return str(UUID(str(value).strip()))
    except (TypeError, ValueError) as exc:
        raise BadRequestException(message=f"Invalid {label} UUID format", code="VALIDATION_ERROR") from exc


@drugs_bp.get("/search")
@require_auth
def search_drugs_endpoint() -> JsonResult:
    """Search the SIDER drug reference catalog
    ---
    tags:
      - Side Effects
    security:
      - BearerAuth: []
    summary: Search SIDER drug catalog and verified aliases by medicine name
    parameters:
      - in: query
        name: q
        type: string
        required: false
        description: Medicine name or alias query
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
        description: Matching catalog drugs returned
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Invalid query parameters
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    query = (request.args.get("q") or "").strip()
    page, limit = _parse_pagination()
    items, total = search_drugs(_build_user_context(), query, page=page, limit=limit)
    return ok_response(
        data={
            "items": items,
            "pagination": {
                "page": page,
                "limit": limit,
                "total": total,
            },
        },
        message="Catalog drugs retrieved successfully",
    )


@drugs_bp.get("/<drug_id>")
@require_auth
def get_drug_endpoint(drug_id: str) -> JsonResult:
    """Get a SIDER drug catalog entry by ID
    ---
    tags:
      - Side Effects
    security:
      - BearerAuth: []
    summary: Retrieve SIDER drug metadata and STITCH identifier
    parameters:
      - in: path
        name: drug_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Drug catalog entry returned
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
        description: Drug catalog entry not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    validated_id = _validate_uuid(drug_id, "drug_id")
    drug = get_drug_by_id(_build_user_context(), validated_id)
    if not drug:
        raise NotFoundException("Catalog drug not found")
    return ok_response(data={"drug": drug}, message="Catalog drug retrieved successfully")


@drugs_bp.get("/<drug_id>/side-effects")
@require_auth
def get_drug_side_effects_endpoint(drug_id: str) -> JsonResult:
    """List documented SIDER side effects for a catalog drug
    ---
    tags:
      - Side Effects
    security:
      - BearerAuth: []
    summary: Retrieve paginated documented side effects and non-placebo frequencies for a SIDER drug
    parameters:
      - in: path
        name: drug_id
        required: true
        type: string
        format: uuid
      - in: query
        name: search
        type: string
        required: false
        description: Optional side-effect name filter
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
        description: Documented side effects returned
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Invalid UUID or pagination parameters
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
      404:
        description: Catalog drug not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    validated_id = _validate_uuid(drug_id, "drug_id")
    user_context = _build_user_context()
    drug = get_drug_by_id(user_context, validated_id)
    if not drug:
        raise NotFoundException("Catalog drug not found")

    search = (request.args.get("search") or "").strip() or None
    page, limit = _parse_pagination()
    result = get_drug_side_effects(
        user_context,
        validated_id,
        search=search,
        page=page,
        limit=limit,
    )
    result["drug"] = drug
    result["disclaimer"] = (
        "Documented SIDER 4.1 label information is for educational reference only. "
        "It does not confirm causality or replace professional medical advice."
    )
    return ok_response(data=result, message="Documented side effects retrieved successfully")


@side_effects_bp.get("/search")
@require_auth
def search_side_effects_endpoint() -> JsonResult:
    """Search SIDER MedDRA side-effect concepts
    ---
    tags:
      - Side Effects
    security:
      - BearerAuth: []
    summary: Search normalized SIDER side-effect concepts and aliases
    parameters:
      - in: query
        name: q
        type: string
        required: false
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
        description: Matching side-effect concepts returned
        schema:
          $ref: '#/definitions/SuccessResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    query = (request.args.get("q") or "").strip()
    page, limit = _parse_pagination()
    items, total = search_side_effects(_build_user_context(), query, page=page, limit=limit)
    return ok_response(
        data={
            "items": items,
            "pagination": {
                "page": page,
                "limit": limit,
                "total": total,
            },
        },
        message="Side-effect concepts retrieved successfully",
    )


@side_effects_bp.get("/<side_effect_id>")
@require_auth
def get_side_effect_endpoint(side_effect_id: str) -> JsonResult:
    """Get a SIDER side-effect concept by ID
    ---
    tags:
      - Side Effects
    security:
      - BearerAuth: []
    summary: Retrieve a SIDER MedDRA side-effect concept by UUID
    parameters:
      - in: path
        name: side_effect_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Side-effect concept returned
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
        description: Side-effect concept not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    validated_id = _validate_uuid(side_effect_id, "side_effect_id")
    concept = get_side_effect_by_id(_build_user_context(), validated_id)
    if not concept:
        raise NotFoundException("Side-effect concept not found")
    return ok_response(data={"side_effect": concept}, message="Side-effect concept retrieved successfully")


@side_effects_bp.post("/match")
@require_auth
def match_side_effects_endpoint() -> JsonResult:
    """Match reported symptoms against the user's active medicines using SIDER 4.1
    ---
    tags:
      - Side Effects
    security:
      - BearerAuth: []
    summary: Match user-reported symptoms with documented side effects of active medicines
    description: Uses deterministic MedDRA normalization and SIDER 4.1 drug associations. Returns possible documented associations, non-placebo frequency evidence, unresolved items, and a clinical safety disclaimer.
    parameters:
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/SideEffectMatchRequest'
    responses:
      200:
        description: Symptom-medicine matching analysis completed
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Malformed JSON payload
        schema:
          $ref: '#/definitions/ErrorResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Validation failed
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    payload = parse_json_body()
    validated = validate_schema(SideEffectMatchRequest, payload)
    result = match_user_symptoms_with_medicines(_build_user_context(), validated.symptoms)
    return ok_response(data=result, message="Side-effect matching completed")


@side_effects_bp.get("/dataset-info")
@require_auth
def get_dataset_info_endpoint() -> JsonResult:
    """Get SIDER dataset import version and attribution metadata
    ---
    tags:
      - Side Effects
    security:
      - BearerAuth: []
    summary: Retrieve active SIDER dataset version, import status, and attribution metadata
    responses:
      200:
        description: Dataset metadata returned
        schema:
          $ref: '#/definitions/SuccessResponse'
      401:
        description: Missing, expired, or invalid Bearer token
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    info = get_latest_dataset_info(_build_user_context())
    return ok_response(data=info, message="SIDER dataset metadata retrieved")
