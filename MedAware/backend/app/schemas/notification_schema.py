"""Pydantic schemas for notification preferences, WhatsApp verification, and in-app alerts."""

from typing import Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import Field, field_validator

from app.schemas.base import StrictBaseSchema


class NotificationPreferencesUpdate(StrictBaseSchema):
    """Partial update payload for user reminder and notification preferences."""

    website_notifications_enabled: Optional[bool] = None
    whatsapp_enabled: Optional[bool] = None
    whatsapp_consent: Optional[bool] = None
    include_medicine_names: Optional[bool] = None
    reminder_lead_minutes: Optional[int] = Field(default=None, ge=0, le=180)
    missed_dose_grace_minutes: Optional[int] = Field(default=None, ge=5, le=720)
    timezone: Optional[str] = Field(default=None, min_length=2, max_length=64)

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        try:
            ZoneInfo(cleaned)
        except ZoneInfoNotFoundError as exc:
            raise ValueError(f"Unsupported IANA timezone: {cleaned}") from exc
        return cleaned


class WhatsAppVerificationRequest(StrictBaseSchema):
    """Request payload for sending a WhatsApp verification code."""

    phone_number: str = Field(..., min_length=6, max_length=24)
    country_code: Optional[str] = Field(default=None, max_length=6)


class WhatsAppVerificationConfirm(StrictBaseSchema):
    """Request payload for confirming a WhatsApp verification code."""

    phone_number: str = Field(..., min_length=6, max_length=24)
    code: str = Field(..., min_length=4, max_length=10)

    @field_validator("code")
    @classmethod
    def clean_code(cls, value: str) -> str:
        cleaned = "".join(ch for ch in str(value or "") if ch.isdigit())
        if len(cleaned) != 6:
            raise ValueError("Verification code must be a 6-digit number")
        return cleaned
