"""Reusable Twilio WhatsApp messaging, phone normalization, and signature validation service."""

import json
from typing import Any, Dict, Optional

from flask import current_app
import phonenumbers
from phonenumbers import NumberParseException
from twilio.base.exceptions import TwilioException, TwilioRestException
from twilio.request_validator import RequestValidator
from twilio.rest import Client

from app.middleware.error_handler import (
    BadRequestException,
    ServiceUnavailableException,
    TooManyRequestsException,
)


def normalize_e164_phone(
    raw_phone: str,
    default_region: Optional[str] = None,
) -> str:
    """Parse and normalize a phone number into strict E.164 format (+<country><number>)."""
    cleaned = str(raw_phone or "").strip()
    if cleaned.lower().startswith("whatsapp:"):
        cleaned = cleaned[len("whatsapp:") :].strip()
    if not cleaned:
        raise BadRequestException(
            message="Phone number is required.",
            code="INVALID_PHONE_NUMBER",
        )
    try:
        parsed = phonenumbers.parse(cleaned, default_region)
    except NumberParseException as exc:
        raise BadRequestException(
            message="Please enter a valid phone number with country code (e.g., +919876543210).",
            code="INVALID_PHONE_NUMBER",
        ) from exc

    if not phonenumbers.is_possible_number(parsed) or not phonenumbers.is_valid_number(parsed):
        raise BadRequestException(
            message="Please enter a valid phone number with country code.",
            code="INVALID_PHONE_NUMBER",
        )
    return phonenumbers.format_number(parsed, phonenumbers.PhoneNumberFormat.E164)


def format_whatsapp_address(e164_phone: str) -> str:
    """Format an E.164 phone number as a Twilio WhatsApp address."""
    normalized = normalize_e164_phone(e164_phone)
    return f"whatsapp:{normalized}"


def get_twilio_settings() -> Dict[str, Any]:
    """Read Twilio settings from the active Flask config."""
    return {
        "enabled": bool(current_app.config.get("TWILIO_ENABLED", False)),
        "account_sid": str(current_app.config.get("TWILIO_ACCOUNT_SID") or "").strip(),
        "auth_token": str(current_app.config.get("TWILIO_AUTH_TOKEN") or "").strip(),
        "whatsapp_number": str(
            current_app.config.get("TWILIO_WHATSAPP_NUMBER") or "whatsapp:+14155238886"
        ).strip(),
        "webhook_url": str(current_app.config.get("TWILIO_WEBHOOK_URL") or "").strip(),
        "sandbox_mode": bool(current_app.config.get("TWILIO_SANDBOX_MODE", True)),
        "reminder_template_sid": str(
            current_app.config.get("TWILIO_REMINDER_TEMPLATE_SID") or ""
        ).strip(),
    }


def validate_twilio_configuration() -> Dict[str, Any]:
    """Ensure Twilio WhatsApp is enabled and configured cleanly."""
    settings = get_twilio_settings()
    if not settings["enabled"]:
        raise ServiceUnavailableException(
            message="WhatsApp messaging is currently disabled on the server.",
            code="TWILIO_DISABLED",
        )
    if not settings["account_sid"] or not settings["auth_token"] or not settings["whatsapp_number"]:
        raise ServiceUnavailableException(
            message="Twilio WhatsApp credentials are not configured.",
            code="TWILIO_NOT_CONFIGURED",
        )
    if not settings["whatsapp_number"].startswith("whatsapp:+"):
        settings["whatsapp_number"] = format_whatsapp_address(settings["whatsapp_number"])
    return settings


def create_twilio_client(settings: Optional[Dict[str, Any]] = None) -> Client:
    """Create a fresh Twilio REST client from active Flask configuration."""
    cfg = settings or validate_twilio_configuration()
    return Client(cfg["account_sid"], cfg["auth_token"])


def send_whatsapp_message(
    to_phone: str,
    *,
    body: Optional[str] = None,
    content_sid: Optional[str] = None,
    content_variables: Optional[Dict[str, Any]] = None,
    status_callback: Optional[str] = None,
) -> Dict[str, Any]:
    """Send a free-form or approved Content Template WhatsApp message via Twilio.

    Never logs credentials, OTP codes, or private medical message bodies.
    """
    settings = validate_twilio_configuration()
    to_whatsapp = format_whatsapp_address(to_phone)
    from_whatsapp = settings["whatsapp_number"]

    if not body and not content_sid:
        raise BadRequestException(
            message="Either message body or template SID must be provided.",
            code="INVALID_WHATSAPP_PAYLOAD",
        )

    client = create_twilio_client(settings)
    kwargs: Dict[str, Any] = {
        "from_": from_whatsapp,
        "to": to_whatsapp,
    }
    if content_sid:
        kwargs["content_sid"] = content_sid
        if content_variables:
            kwargs["content_variables"] = json.dumps(content_variables)
    else:
        kwargs["body"] = body

    if status_callback:
        kwargs["status_callback"] = status_callback

    try:
        message = client.messages.create(**kwargs)
        current_app.logger.info(
            "Twilio WhatsApp submission accepted status=%s",
            getattr(message, "status", "unknown"),
        )
        return {
            "message_sid": getattr(message, "sid", None),
            "status": getattr(message, "status", "queued"),
            "to": to_whatsapp,
            "from": from_whatsapp,
        }
    except TwilioRestException as exc:
        status_code = int(getattr(exc, "status", 0) or 0)
        twilio_code = getattr(exc, "code", None)
        current_app.logger.warning(
            "Twilio API error status=%s code=%s",
            status_code,
            twilio_code,
        )
        if status_code == 401 or twilio_code in {20003}:
            raise ServiceUnavailableException(
                message="Twilio WhatsApp authentication failed. Check backend credentials.",
                code="TWILIO_AUTH_ERROR",
            ) from exc
        if status_code == 429 or twilio_code in {20429}:
            raise TooManyRequestsException(
                message="Twilio messaging rate limit reached. Please retry shortly.",
                code="TWILIO_RATE_LIMITED",
            ) from exc
        if status_code == 400 or twilio_code in {21211, 21614, 63016}:
            # 63016 = outside allowed 24h window without template
            code_str = "WHATSAPP_WINDOW_RESTRICTED" if twilio_code == 63016 else "TWILIO_INVALID_RECIPIENT"
            raise BadRequestException(
                message=(
                    "WhatsApp template required outside the 24-hour customer service window."
                    if twilio_code == 63016
                    else "Recipient WhatsApp number is invalid or has not joined the Sandbox."
                ),
                code=code_str,
            ) from exc
        raise ServiceUnavailableException(
            message="WhatsApp messaging provider is temporarily unavailable.",
            code="TWILIO_PROVIDER_ERROR",
        ) from exc
    except TwilioException as exc:
        current_app.logger.warning("Twilio client error (%s)", type(exc).__name__)
        raise ServiceUnavailableException(
            message="Unable to reach Twilio WhatsApp service.",
            code="TWILIO_NETWORK_ERROR",
        ) from exc


def validate_twilio_webhook_signature(
    url: str,
    params: Dict[str, Any],
    signature: str,
) -> bool:
    """Verify X-Twilio-Signature using Twilio RequestValidator and configured auth token."""
    settings = get_twilio_settings()
    auth_token = settings.get("auth_token") or ""
    if not auth_token or not signature or not url:
        return False
    validator = RequestValidator(auth_token)
    return bool(validator.validate(url, params, signature))
