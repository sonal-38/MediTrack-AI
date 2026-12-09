"""Pydantic validation schemas for symptom records, updates, and filtering."""

from datetime import date, datetime
from typing import Any, Literal, Optional

from pydantic import Field, field_validator

from app.schemas.base import StrictBaseSchema

_SEVERITY_INPUT_MAP = {
    "mild": "mild",
    "moderate": "moderate",
    "severe": "severe",
    "unknown": "unknown",
    "not specified": "unknown",
    "unspecified": "unknown",
}


class SymptomCreate(StrictBaseSchema):
    """Request payload for manually creating a symptom record."""

    symptom_name: str = Field(..., min_length=1, max_length=180)
    original_description: Optional[str] = Field(default=None, max_length=1000)
    severity: Literal["mild", "moderate", "severe", "unknown"] = "unknown"
    onset_description: Optional[str] = Field(default=None, max_length=160)
    duration_description: Optional[str] = Field(default=None, max_length=160)
    resolution_status: Literal["ongoing", "improving", "resolved", "unknown"] = "ongoing"
    confirmation_status: Literal["draft", "confirmed"] = "confirmed"
    notes: Optional[str] = Field(default=None, max_length=1000)
    reported_at: Optional[datetime] = None

    @field_validator("symptom_name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = " ".join(str(value or "").split()).strip()
        if not cleaned:
            raise ValueError("symptom_name cannot be empty")
        return cleaned

    @field_validator("severity", mode="before")
    @classmethod
    def normalize_severity(cls, value: Any) -> str:
        if value is None:
            return "unknown"
        return _SEVERITY_INPUT_MAP.get(str(value).strip().lower(), str(value).strip().lower())

    @field_validator("original_description", "onset_description", "duration_description", "notes", mode="before")
    @classmethod
    def clean_optional(cls, value: Any) -> Optional[str]:
        if value is None:
            return None
        cleaned = " ".join(str(value).split()).strip()
        return cleaned or None


class SymptomUpdate(StrictBaseSchema):
    """Partial update schema for editing a symptom record."""

    symptom_name: Optional[str] = Field(default=None, min_length=1, max_length=180)
    severity: Optional[Literal["mild", "moderate", "severe", "unknown"]] = None
    onset_description: Optional[str] = Field(default=None, max_length=160)
    duration_description: Optional[str] = Field(default=None, max_length=160)
    resolution_status: Optional[Literal["ongoing", "improving", "resolved", "unknown"]] = None
    notes: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("symptom_name")
    @classmethod
    def clean_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = " ".join(str(value).split()).strip()
        if not cleaned:
            raise ValueError("symptom_name cannot be empty")
        return cleaned

    @field_validator("severity", mode="before")
    @classmethod
    def normalize_severity(cls, value: Any) -> Optional[str]:
        if value is None:
            return None
        return _SEVERITY_INPUT_MAP.get(str(value).strip().lower(), str(value).strip().lower())


class SymptomResolveRequest(StrictBaseSchema):
    """Request payload for updating symptom resolution status."""

    resolution_status: Literal["ongoing", "improving", "resolved"] = "resolved"
    notes: Optional[str] = Field(default=None, max_length=1000)


class SymptomFilter(StrictBaseSchema):
    """Query filters for listing symptom records."""

    start_date: Optional[date] = None
    end_date: Optional[date] = None
    search: Optional[str] = Field(default=None, max_length=120)
    severity: Optional[str] = None
    confirmation_status: Optional[Literal["draft", "confirmed", "discarded"]] = None
    resolution_status: Optional[Literal["ongoing", "improving", "resolved", "unknown"]] = None
    medicine_id: Optional[str] = None
    page: int = Field(default=1, ge=1, le=500)
    limit: int = Field(default=20, ge=1, le=100)
