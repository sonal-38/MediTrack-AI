"""Pydantic validation schemas for authenticated user profiles."""

from datetime import date
import re
from typing import Any, Dict, Optional
from zoneinfo import available_timezones

from pydantic import Field, field_validator, model_validator

from app.schemas.base import StrictBaseSchema

PHONE_REGEX = re.compile(r"^\+?[0-9][0-9\s\-()]{6,19}$")
LANGUAGE_REGEX = re.compile(r"^[a-z]{2}(-[A-Z]{2})?$")
IANA_FORMAT_REGEX = re.compile(
    r"^(?:UTC|GMT|(?:Africa|America|Antarctica|Arctic|Asia|Atlantic|Australia|Europe|Indian|Pacific)/[A-Za-z0-9_+-]+(?:/[A-Za-z0-9_+-]+)?)$"
)
# Cross-platform fallback set for Windows environments without tzdata installed
KNOWN_FALLBACK_TIMEZONES = frozenset(
    {
        "UTC",
        "GMT",
        "Asia/Kolkata",
        "Asia/Dubai",
        "Asia/Singapore",
        "Asia/Tokyo",
        "Europe/London",
        "Europe/Berlin",
        "Europe/Paris",
        "America/New_York",
        "America/Chicago",
        "America/Denver",
        "America/Los_Angeles",
        "America/Toronto",
        "Australia/Sydney",
    }
)


def is_valid_iana_timezone(value: str) -> bool:
    """Validate an IANA timezone string cross-platform (Linux & Windows without tzdata)."""
    tz_name = str(value or "").strip()
    if not tz_name or len(tz_name) > 64:
        return False

    system_zones = available_timezones()
    if system_zones:
        return tz_name in system_zones

    if tz_name in KNOWN_FALLBACK_TIMEZONES:
        return True
    return bool(IANA_FORMAT_REGEX.match(tz_name))


class ProfileUpdateSchema(StrictBaseSchema):
    """Permitted writable fields for PATCH /api/v1/profile.

    Strictly forbids `id`, `user_id`, `role`, or metadata fields via StrictBaseSchema (`extra="forbid"`).
    """

    full_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    phone_number: Optional[str] = Field(default=None, max_length=25)
    date_of_birth: Optional[date] = Field(default=None)
    timezone: Optional[str] = Field(default=None, min_length=2, max_length=64)
    preferred_language: Optional[str] = Field(default=None, min_length=2, max_length=5)

    @field_validator("phone_number", mode="before")
    @classmethod
    def normalize_phone(cls, value: Any) -> Optional[str]:
        if value is None:
            return None
        cleaned = str(value).strip()
        if not cleaned:
            return None
        if not PHONE_REGEX.match(cleaned):
            raise ValueError(
                "Phone number must contain 7 to 20 valid characters (digits, spaces, +, -, parentheses)."
            )
        return cleaned

    @field_validator("date_of_birth", mode="before")
    @classmethod
    def normalize_empty_dob(cls, value: Any) -> Any:
        if value is None:
            return None
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("date_of_birth")
    @classmethod
    def validate_dob_bounds(cls, value: Optional[date]) -> Optional[date]:
        if value is None:
            return None
        if value < date(1900, 1, 1):
            raise ValueError("Date of birth must be on or after 1900-01-01.")
        if value > date.today():
            raise ValueError("Date of birth cannot be in the future.")
        return value

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        if not is_valid_iana_timezone(value):
            raise ValueError(
                "Invalid timezone. Provide a valid IANA timezone such as 'Asia/Kolkata'."
            )
        return value

    @field_validator("preferred_language")
    @classmethod
    def validate_language(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        if not LANGUAGE_REGEX.match(value):
            raise ValueError(
                "Preferred language must be a valid language code (e.g., 'en' or 'en-IN')."
            )
        return value

    @model_validator(mode="after")
    def ensure_at_least_one_field(self) -> "ProfileUpdateSchema":
        if not self.model_fields_set:
            raise ValueError(
                "Provide at least one profile field to update (full_name, phone_number, date_of_birth, timezone, preferred_language)."
            )
        return self

    def to_update_dict(self) -> Dict[str, Any]:
        """Serialize only fields explicitly supplied in the request body."""
        updates: Dict[str, Any] = {}
        for field_name in self.model_fields_set:
            val = getattr(self, field_name)
            if isinstance(val, date):
                updates[field_name] = val.isoformat()
            else:
                updates[field_name] = val
        return updates
