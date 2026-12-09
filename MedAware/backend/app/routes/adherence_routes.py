"""Authenticated REST API routes for Medication Adherence Analytics."""

from typing import Dict

from flask import Blueprint, g, request

from app.middleware.auth_middleware import require_auth
from app.schemas.dose_schema import DoseHistoryFilter
from app.services.adherence_service import (
    get_adherence_by_medicine,
    get_adherence_summary,
    get_daily_adherence,
    get_monthly_adherence,
    get_weekly_adherence,
)
from app.utils.responses import JsonResult, ok_response
from app.utils.validators import validate_schema

adherence_bp = Blueprint("adherence", __name__, url_prefix="/api/v1/adherence")


def _user_context() -> Dict[str, str]:
    return {
        "user_id": g.current_user_id,
        "access_token": g.access_token,
    }


def _parse_filters() -> DoseHistoryFilter:
    return validate_schema(DoseHistoryFilter, request.args.to_dict(flat=True))


@adherence_bp.get("/summary")
@require_auth
def get_adherence_summary_endpoint() -> JsonResult:
    """Get aggregate medication adherence summary
    ---
    tags:
      - Medication Adherence
    security:
      - BearerAuth: []
    summary: Compute adherence summary excluding future, cancelled, and in-grace pending doses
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
        name: timezone
        type: string
        default: Asia/Kolkata
    responses:
      200:
        description: Adherence summary computed successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
      401:
        description: Unauthorized
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    filters = _parse_filters()
    data = get_adherence_summary(_user_context(), filters)
    return ok_response(data=data, message="Adherence summary retrieved successfully")


@adherence_bp.get("/daily")
@require_auth
def get_daily_adherence_endpoint() -> JsonResult:
    """Get daily medication adherence series
    ---
    tags:
      - Medication Adherence
    security:
      - BearerAuth: []
    summary: Compute day-by-day medication adherence metrics in user timezone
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
        name: timezone
        type: string
        default: Asia/Kolkata
    responses:
      200:
        description: Daily adherence retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    filters = _parse_filters()
    data = get_daily_adherence(_user_context(), filters)
    return ok_response(data=data, message="Daily adherence retrieved successfully")


@adherence_bp.get("/weekly")
@require_auth
def get_weekly_adherence_endpoint() -> JsonResult:
    """Get weekly medication adherence series
    ---
    tags:
      - Medication Adherence
    security:
      - BearerAuth: []
    summary: Compute weekly medication adherence metrics in user timezone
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
        name: timezone
        type: string
        default: Asia/Kolkata
    responses:
      200:
        description: Weekly adherence retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    filters = _parse_filters()
    data = get_weekly_adherence(_user_context(), filters)
    return ok_response(data=data, message="Weekly adherence retrieved successfully")


@adherence_bp.get("/monthly")
@require_auth
def get_monthly_adherence_endpoint() -> JsonResult:
    """Get monthly medication adherence series
    ---
    tags:
      - Medication Adherence
    security:
      - BearerAuth: []
    summary: Compute monthly medication adherence metrics in user timezone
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
        name: timezone
        type: string
        default: Asia/Kolkata
    responses:
      200:
        description: Monthly adherence retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    filters = _parse_filters()
    data = get_monthly_adherence(_user_context(), filters)
    return ok_response(data=data, message="Monthly adherence retrieved successfully")


@adherence_bp.get("/by-medicine")
@require_auth
def get_adherence_by_medicine_endpoint() -> JsonResult:
    """Get per-medicine medication adherence breakdown
    ---
    tags:
      - Medication Adherence
    security:
      - BearerAuth: []
    summary: Compute adherence metrics grouped per medicine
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
        name: timezone
        type: string
        default: Asia/Kolkata
    responses:
      200:
        description: Medicine-wise adherence retrieved successfully
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    filters = _parse_filters()
    data = get_adherence_by_medicine(_user_context(), filters)
    return ok_response(data=data, message="Medicine-wise adherence retrieved successfully")
