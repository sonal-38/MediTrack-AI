"""Authenticated REST API route handlers for notification preferences, WhatsApp verification, and in-app alerts."""

from typing import Dict

from flask import Blueprint, g, request

from app.middleware.auth_middleware import require_auth
from app.schemas.notification_schema import (
    NotificationPreferencesUpdate,
    WhatsAppVerificationConfirm,
    WhatsAppVerificationRequest,
)
from app.services.notification_service import (
    confirm_whatsapp_verification,
    disconnect_whatsapp,
    get_user_notification_preferences,
    get_user_unread_count,
    list_user_notifications,
    mark_all_user_notifications_read,
    mark_user_notification_read,
    request_whatsapp_verification,
    update_user_notification_preferences,
)
from app.utils.responses import JsonResult, ok_response
from app.utils.validators import parse_json_body, validate_schema

notifications_bp = Blueprint("notifications", __name__, url_prefix="/api/v1/notifications")
whatsapp_bp = Blueprint("whatsapp", __name__, url_prefix="/api/v1/whatsapp")


def _build_user_context() -> Dict[str, str]:
    return {
        "user_id": g.current_user_id,
        "access_token": g.access_token,
    }


@notifications_bp.get("/preferences")
@require_auth
def get_preferences_endpoint() -> JsonResult:
    """Get user notification and WhatsApp reminder preferences
    ---
    tags:
      - Notifications
    security:
      - BearerAuth: []
    summary: Retrieve user reminder preferences and Twilio Sandbox configuration metadata
    responses:
      200:
        description: Notification preferences retrieved
        schema:
          $ref: '#/definitions/SuccessResponse'
      401:
        description: Unauthorized
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    data = get_user_notification_preferences(_build_user_context())
    return ok_response(data=data, message="Notification preferences retrieved")


@notifications_bp.patch("/preferences")
@require_auth
def update_preferences_endpoint() -> JsonResult:
    """Update user notification and WhatsApp reminder preferences
    ---
    tags:
      - Notifications
    security:
      - BearerAuth: []
    summary: Update website notification, WhatsApp reminder, consent, privacy, lead-time, and timezone preferences
    parameters:
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/NotificationPreferencesUpdateRequest'
    responses:
      200:
        description: Preferences updated
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Verification or consent requirement not met
        schema:
          $ref: '#/definitions/ErrorResponse'
      422:
        description: Validation failed
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    payload = parse_json_body()
    validated = validate_schema(NotificationPreferencesUpdate, payload)
    prefs = update_user_notification_preferences(_build_user_context(), validated)
    return ok_response(
        data={"preferences": prefs},
        message="Notification preferences updated",
    )


@whatsapp_bp.post("/verification/request")
@require_auth
def request_whatsapp_verification_endpoint() -> JsonResult:
    """Send a WhatsApp verification code via Twilio
    ---
    tags:
      - Notifications
    security:
      - BearerAuth: []
    summary: Generate an expiring 6-digit verification code and send it via WhatsApp
    parameters:
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/WhatsAppVerificationRequest'
    responses:
      200:
        description: Verification code dispatched
        schema:
          $ref: '#/definitions/SuccessResponse'
      409:
        description: Phone number already verified on another account
        schema:
          $ref: '#/definitions/ErrorResponse'
      429:
        description: Cooldown or rate limit exceeded
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    payload = parse_json_body()
    validated = validate_schema(WhatsAppVerificationRequest, payload)
    result = request_whatsapp_verification(
        _build_user_context(),
        phone_number=validated.phone_number,
        country_code=validated.country_code,
    )
    return ok_response(data=result, message="Verification code sent via WhatsApp")


@whatsapp_bp.post("/verification/confirm")
@require_auth
def confirm_whatsapp_verification_endpoint() -> JsonResult:
    """Confirm a WhatsApp verification code
    ---
    tags:
      - Notifications
    security:
      - BearerAuth: []
    summary: Verify the 6-digit code and mark the WhatsApp number as verified for this account
    parameters:
      - in: body
        name: body
        required: true
        schema:
          $ref: '#/definitions/WhatsAppVerificationConfirmRequest'
    responses:
      200:
        description: Phone number verified
        schema:
          $ref: '#/definitions/SuccessResponse'
      400:
        description: Invalid or expired verification code
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    payload = parse_json_body()
    validated = validate_schema(WhatsAppVerificationConfirm, payload)
    result = confirm_whatsapp_verification(
        _build_user_context(),
        phone_number=validated.phone_number,
        code=validated.code,
    )
    return ok_response(data=result, message="WhatsApp phone number verified")


@whatsapp_bp.delete("/connection")
@require_auth
def disconnect_whatsapp_endpoint() -> JsonResult:
    """Disconnect WhatsApp reminders and revoke consent
    ---
    tags:
      - Notifications
    security:
      - BearerAuth: []
    summary: Disable WhatsApp reminders, clear verification, and revoke consent without affecting schedules
    responses:
      200:
        description: WhatsApp disconnected
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    result = disconnect_whatsapp(_build_user_context())
    return ok_response(data=result, message="WhatsApp reminders disconnected")


@notifications_bp.get("")
@require_auth
def list_notifications_endpoint() -> JsonResult:
    """List persistent website notifications
    ---
    tags:
      - Notifications
    security:
      - BearerAuth: []
    summary: Retrieve paginated persistent notifications and unread count
    parameters:
      - in: query
        name: unread_only
        type: boolean
      - in: query
        name: page
        type: integer
        default: 1
      - in: query
        name: limit
        type: integer
        default: 30
    responses:
      200:
        description: Notifications retrieved
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    unread_only = str(request.args.get("unread_only") or "").lower() in {"1", "true", "yes"}
    try:
        page = max(1, int(request.args.get("page", 1)))
    except (TypeError, ValueError):
        page = 1
    try:
        limit = min(100, max(1, int(request.args.get("limit", 30))))
    except (TypeError, ValueError):
        limit = 30
    result = list_user_notifications(
        _build_user_context(),
        unread_only=unread_only,
        page=page,
        limit=limit,
    )
    return ok_response(data=result, message="Notifications retrieved")


@notifications_bp.get("/unread-count")
@require_auth
def unread_count_endpoint() -> JsonResult:
    """Get unread notification count
    ---
    tags:
      - Notifications
    security:
      - BearerAuth: []
    summary: Return the unread notification count for the authenticated user
    responses:
      200:
        description: Unread count returned
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    count = get_user_unread_count(_build_user_context())
    return ok_response(data={"unread_count": count}, message="Unread notification count retrieved")


@notifications_bp.patch("/<notification_id>/read")
@require_auth
def mark_notification_read_endpoint(notification_id: str) -> JsonResult:
    """Mark a single notification as read
    ---
    tags:
      - Notifications
    security:
      - BearerAuth: []
    summary: Mark an owned notification as read
    parameters:
      - in: path
        name: notification_id
        required: true
        type: string
        format: uuid
    responses:
      200:
        description: Notification marked as read
        schema:
          $ref: '#/definitions/SuccessResponse'
      404:
        description: Notification not found
        schema:
          $ref: '#/definitions/ErrorResponse'
    """
    updated = mark_user_notification_read(_build_user_context(), notification_id)
    return ok_response(data={"notification": updated}, message="Notification marked as read")


@notifications_bp.patch("/read-all")
@require_auth
def mark_all_notifications_read_endpoint() -> JsonResult:
    """Mark all notifications as read
    ---
    tags:
      - Notifications
    security:
      - BearerAuth: []
    summary: Mark all unread notifications for the authenticated user as read
    responses:
      200:
        description: All notifications marked as read
        schema:
          $ref: '#/definitions/SuccessResponse'
    """
    result = mark_all_user_notifications_read(_build_user_context())
    return ok_response(data=result, message="All notifications marked as read")
