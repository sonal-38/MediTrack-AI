"""Business logic for WhatsApp verification, reminder preferences, and website notifications."""

from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets
from typing import Any, Dict, Optional
from uuid import UUID

from app.middleware.error_handler import (
    BadRequestException,
    ConflictException,
    NotFoundException,
    TooManyRequestsException,
)
from app.repositories.notification_repository import (
    count_recent_verifications,
    create_phone_verification,
    get_latest_pending_verification,
    get_notifications,
    get_or_create_preferences,
    get_unread_notification_count,
    is_phone_verified_by_other_user,
    mark_all_notifications_read,
    mark_notification_read,
    update_phone_verification,
    update_preferences,
)
from app.schemas.notification_schema import NotificationPreferencesUpdate
from app.services.twilio_service import (
    get_twilio_settings,
    normalize_e164_phone,
    send_whatsapp_message,
)

OTP_EXPIRY_MINUTES = 10
OTP_MAX_ATTEMPTS = 5
OTP_RESEND_COOLDOWN_SECONDS = 60
OTP_MAX_REQUESTS_PER_HOUR = 5


def _hash_otp(user_id: str, phone_number: str, code: str) -> str:
    payload = f"{user_id}:{phone_number}:{code}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def _parse_iso(raw: Optional[str]) -> Optional[datetime]:
    if not raw:
        return None
    try:
        dt = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def get_user_notification_preferences(user_context: Dict[str, Any]) -> Dict[str, Any]:
    prefs = get_or_create_preferences(user_context)
    twilio_cfg = get_twilio_settings()
    return {
        "preferences": prefs,
        "twilio": {
            "enabled": twilio_cfg["enabled"],
            "sandbox_mode": twilio_cfg["sandbox_mode"],
            "sender_number": twilio_cfg["whatsapp_number"],
        },
    }


def update_user_notification_preferences(
    user_context: Dict[str, Any],
    payload: NotificationPreferencesUpdate,
) -> Dict[str, Any]:
    current = get_or_create_preferences(user_context)
    raw = payload.model_dump(exclude_unset=True)
    updates: Dict[str, Any] = {}
    now_iso = datetime.now(timezone.utc).isoformat()

    if "website_notifications_enabled" in raw:
        val = bool(raw["website_notifications_enabled"])
        updates["website_notifications_enabled"] = val
        updates["website_enabled"] = val

    if "include_medicine_names" in raw:
        updates["include_medicine_names"] = bool(raw["include_medicine_names"])
    if "reminder_lead_minutes" in raw:
        updates["reminder_lead_minutes"] = int(raw["reminder_lead_minutes"])
    if "missed_dose_grace_minutes" in raw:
        updates["missed_dose_grace_minutes"] = int(raw["missed_dose_grace_minutes"])
    if "timezone" in raw:
        updates["timezone"] = raw["timezone"]

    next_consent = (
        bool(raw["whatsapp_consent"])
        if "whatsapp_consent" in raw
        else bool(current.get("whatsapp_consent"))
    )
    next_enabled = (
        bool(raw["whatsapp_enabled"])
        if "whatsapp_enabled" in raw
        else bool(current.get("whatsapp_enabled"))
    )

    # Revoking consent automatically disables WhatsApp reminders (keeps schedules active!)
    if "whatsapp_consent" in raw and not next_consent:
        updates["whatsapp_consent"] = False
        updates["whatsapp_enabled"] = False
        updates["consent_revoked_at"] = now_iso
        next_enabled = False

    if "whatsapp_consent" in raw and next_consent:
        updates["whatsapp_consent"] = True
        updates["whatsapp_consent_at"] = now_iso
        updates["consent_revoked_at"] = None

    if "whatsapp_enabled" in raw:
        if next_enabled:
            is_verified = bool(current.get("whatsapp_verified"))
            phone = current.get("whatsapp_phone_number")
            if not is_verified or not phone:
                raise BadRequestException(
                    message="Verify your WhatsApp phone number before enabling WhatsApp reminders.",
                    code="WHATSAPP_NOT_VERIFIED",
                )
            if not next_consent:
                raise BadRequestException(
                    message="Explicit WhatsApp reminder consent is required before enabling reminders.",
                    code="WHATSAPP_CONSENT_REQUIRED",
                )
            updates["whatsapp_enabled"] = True
        else:
            updates["whatsapp_enabled"] = False

    if not updates:
        return current
    return update_preferences(user_context, updates)


def request_whatsapp_verification(
    user_context: Dict[str, Any],
    *,
    phone_number: str,
    country_code: Optional[str] = None,
) -> Dict[str, Any]:
    raw_input = phone_number.strip()
    if country_code and not raw_input.startswith("+"):
        cc = country_code.strip()
        if not cc.startswith("+"):
            cc = f"+{cc}"
        raw_input = f"{cc}{raw_input}"

    e164_phone = normalize_e164_phone(raw_input)

    if is_phone_verified_by_other_user(
        e164_phone, exclude_user_id=user_context["user_id"]
    ):
        raise ConflictException(
            message="This WhatsApp phone number is already verified on another MedAware account.",
            code="PHONE_ALREADY_IN_USE",
        )

    recent_count, latest = count_recent_verifications(user_context, minutes=60)
    if recent_count >= OTP_MAX_REQUESTS_PER_HOUR:
        raise TooManyRequestsException(
            message="Too many verification attempts. Please try again in an hour.",
            code="VERIFICATION_RATE_LIMITED",
        )
    if latest:
        created_dt = _parse_iso(latest.get("created_at"))
        if created_dt:
            elapsed = (datetime.now(timezone.utc) - created_dt).total_seconds()
            if elapsed < OTP_RESEND_COOLDOWN_SECONDS:
                wait_s = int(OTP_RESEND_COOLDOWN_SECONDS - elapsed)
                raise TooManyRequestsException(
                    message=f"Please wait {max(1, wait_s)} seconds before requesting a new verification code.",
                    code="VERIFICATION_COOLDOWN",
                )

    otp_code = f"{secrets.randbelow(900000) + 100000}"
    code_hash = _hash_otp(user_context["user_id"], e164_phone, otp_code)
    expires_at = (datetime.now(timezone.utc) + timedelta(minutes=OTP_EXPIRY_MINUTES)).isoformat()

    # Reset verification status if changing phone number
    update_preferences(
        user_context,
        {
            "whatsapp_phone_number": e164_phone,
            "whatsapp_phone": e164_phone,
            "whatsapp_verified": False,
            "whatsapp_verified_at": None,
            "whatsapp_enabled": False,
        },
    )

    verification = create_phone_verification(
        user_context,
        phone_number=e164_phone,
        code_hash=code_hash,
        expires_at_iso=expires_at,
    )

    msg_body = (
        f"MedAware verification code: {otp_code}. "
        f"This code expires in {OTP_EXPIRY_MINUTES} minutes. "
        "Do not share this code with anyone."
    )
    twilio_res = send_whatsapp_message(e164_phone, body=msg_body)

    return {
        "verification_id": verification.get("id"),
        "phone_number": e164_phone,
        "expires_at": expires_at,
        "twilio_message_sid": twilio_res.get("message_sid"),
        "delivery_status": twilio_res.get("status"),
    }


def confirm_whatsapp_verification(
    user_context: Dict[str, Any],
    *,
    phone_number: str,
    code: str,
) -> Dict[str, Any]:
    e164_phone = normalize_e164_phone(phone_number)
    pending = get_latest_pending_verification(user_context, phone_number=e164_phone)
    if not pending:
        raise BadRequestException(
            message="No pending verification request found for this phone number. Request a new code.",
            code="VERIFICATION_NOT_FOUND",
        )

    expires_dt = _parse_iso(pending.get("expires_at"))
    if not expires_dt or datetime.now(timezone.utc) > expires_dt:
        update_phone_verification(
            user_context, str(pending["id"]), {"verification_status": "expired"}
        )
        raise BadRequestException(
            message="Verification code has expired. Please request a new code.",
            code="VERIFICATION_EXPIRED",
        )

    attempts = int(pending.get("attempt_count") or 0)
    if attempts >= OTP_MAX_ATTEMPTS:
        update_phone_verification(
            user_context, str(pending["id"]), {"verification_status": "failed"}
        )
        raise TooManyRequestsException(
            message="Maximum verification attempts exceeded. Request a new code.",
            code="VERIFICATION_ATTEMPTS_EXCEEDED",
        )

    expected_hash = pending.get("verification_code_hash") or ""
    actual_hash = _hash_otp(user_context["user_id"], e164_phone, code)
    if not hmac.compare_digest(expected_hash, actual_hash):
        new_attempts = attempts + 1
        next_status = "failed" if new_attempts >= OTP_MAX_ATTEMPTS else "pending"
        update_phone_verification(
            user_context,
            str(pending["id"]),
            {"attempt_count": new_attempts, "verification_status": next_status},
        )
        raise BadRequestException(
            message="Invalid verification code.",
            code="INVALID_VERIFICATION_CODE",
        )

    if is_phone_verified_by_other_user(
        e164_phone, exclude_user_id=user_context["user_id"]
    ):
        raise ConflictException(
            message="This WhatsApp phone number is already verified on another MedAware account.",
            code="PHONE_ALREADY_IN_USE",
        )

    now_iso = datetime.now(timezone.utc).isoformat()
    update_phone_verification(
        user_context,
        str(pending["id"]),
        {"verification_status": "verified", "attempt_count": attempts + 1},
    )
    updated_prefs = update_preferences(
        user_context,
        {
            "whatsapp_phone_number": e164_phone,
            "whatsapp_phone": e164_phone,
            "whatsapp_verified": True,
            "whatsapp_verified_at": now_iso,
        },
    )
    return {
        "verified": True,
        "phone_number": e164_phone,
        "preferences": updated_prefs,
    }


def disconnect_whatsapp(user_context: Dict[str, Any]) -> Dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    updated = update_preferences(
        user_context,
        {
            "whatsapp_enabled": False,
            "whatsapp_verified": False,
            "whatsapp_verified_at": None,
            "whatsapp_consent": False,
            "consent_revoked_at": now_iso,
            "whatsapp_phone_number": None,
            "whatsapp_phone": None,
        },
    )
    return {"disconnected": True, "preferences": updated}


def list_user_notifications(
    user_context: Dict[str, Any],
    *,
    unread_only: bool = False,
    page: int = 1,
    limit: int = 30,
) -> Dict[str, Any]:
    items, total = get_notifications(
        user_context,
        unread_only=unread_only,
        page=page,
        limit=limit,
    )
    unread_count = get_unread_notification_count(user_context)
    return {
        "items": items,
        "unread_count": unread_count,
        "pagination": {"page": page, "limit": limit, "total": total},
    }


def get_user_unread_count(user_context: Dict[str, Any]) -> int:
    return get_unread_notification_count(user_context)


def mark_user_notification_read(
    user_context: Dict[str, Any],
    notification_id: str,
) -> Dict[str, Any]:
    try:
        valid_id = str(UUID(str(notification_id).strip()))
    except (TypeError, ValueError) as exc:
        raise BadRequestException(
            message="Invalid notification_id UUID format",
            code="VALIDATION_ERROR",
        ) from exc
    updated = mark_notification_read(user_context, valid_id)
    if not updated:
        raise NotFoundException("Notification not found")
    return updated


def mark_all_user_notifications_read(user_context: Dict[str, Any]) -> Dict[str, int]:
    count = mark_all_notifications_read(user_context)
    return {"updated_count": count}
