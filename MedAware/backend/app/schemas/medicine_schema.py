"""Pydantic request, filter, and response schemas for Medicine Management APIs."""

from datetime import date
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.base import StrictBaseSchema

SUPPORTED_MEDICINE_FORMS: Dict[str, str] = {
    "tablet": "Tablet",
    "capsule": "Capsule",
    "softgel": "Softgel",
    "syrup": "Syrup",
    "drops": "Drops",
    "inhaler": "Inhaler",
    "injection": "Injection",
    "topical": "Topical",
    "cream": "Cream",
    "ointment": "Ointment",
    "gel": "Gel",
    "powder": "Powder",
    "spray": "Spray",
    "patch": "Patch",
    "solution": "Solution",
    "suspension": "Suspension",
    "suppository": "Suppository",
    "other": "Other",
}

ALLOWED_SORT_FIELDS = (
    "created_at",
    "updated_at",
    "medicine_name",
    "start_date",
    "status",
)


def _normalize_optional_text(value: Any) -> Optional[str]:
    if value is None:
        return None
    cleaned = str(value).strip()
    return cleaned if cleaned else None


def _normalize_optional_date(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, str) and not value.strip():
        return None
    return value


def _validate_medicine_form_value(value: Any) -> str:
    cleaned = str(value or "").strip()
    if not cleaned:
        raise ValueError("medicine_form cannot be empty.")
    canonical = SUPPORTED_MEDICINE_FORMS.get(cleaned.lower())
    if canonical:
        return canonical
    supported_list = ", ".join(sorted(SUPPORTED_MEDICINE_FORMS.values()))
    raise ValueError(
        f"Unsupported medicine_form '{cleaned}'. Supported forms: {supported_list}."
    )


def _validate_date_bounds(value: Optional[date]) -> Optional[date]:
    if value is None:
        return None
    if value < date(1900, 1, 1) or value > date(2100, 12, 31):
        raise ValueError("Date must be between 1900-01-01 and 2100-12-31.")
    return value


class MedicineCreate(StrictBaseSchema):
    """Payload for creating a manual medicine entry (`POST /api/v1/medicines`).

    Rejects `id`, `user_id`, `source`, `status`, `created_at`, and `updated_at`
    because ownership, source (`manual`), and status (`active`) are assigned on the backend.
    """

    medicine_name: str = Field(min_length=1, max_length=180)
    generic_name: Optional[str] = Field(default=None, max_length=180)
    strength: Optional[str] = Field(default=None, max_length=80)
    medicine_form: str = Field(default="Tablet", max_length=60)
    prescribed_dosage: Optional[str] = Field(default=None, max_length=160)
    prescribed_by: Optional[str] = Field(default=None, max_length=160)
    purpose: Optional[str] = Field(default=None, max_length=240)
    start_date: Optional[date] = Field(default=None)
    end_date: Optional[date] = Field(default=None)
    instructions: Optional[str] = Field(default=None, max_length=2000)

    @field_validator("medicine_name")
    @classmethod
    def validate_medicine_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("medicine_name is required and cannot be blank.")
        return cleaned

    @field_validator(
        "generic_name",
        "strength",
        "prescribed_dosage",
        "prescribed_by",
        "purpose",
        "instructions",
        mode="before",
    )
    @classmethod
    def normalize_optional_strings(cls, value: Any) -> Optional[str]:
        return _normalize_optional_text(value)

    @field_validator("medicine_form")
    @classmethod
    def validate_medicine_form(cls, value: str) -> str:
        return _validate_medicine_form_value(value)

    @field_validator("start_date", "end_date", mode="before")
    @classmethod
    def normalize_dates(cls, value: Any) -> Any:
        return _normalize_optional_date(value)

    @field_validator("start_date", "end_date")
    @classmethod
    def validate_date_range_bounds(cls, value: Optional[date]) -> Optional[date]:
        return _validate_date_bounds(value)

    @model_validator(mode="after")
    def validate_start_end_order(self) -> "MedicineCreate":
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date cannot be earlier than start_date.")
        return self


class MedicineUpdate(StrictBaseSchema):
    """Partial update payload (`PATCH /api/v1/medicines/{id}`).

    Distinguishes omitted fields from explicitly nulled fields via `model_fields_set`,
    and forbids immutable metadata (`id`, `user_id`, `source`, `created_at`, `updated_at`).
    """

    medicine_name: Optional[str] = Field(default=None, max_length=180)
    generic_name: Optional[str] = Field(default=None, max_length=180)
    strength: Optional[str] = Field(default=None, max_length=80)
    medicine_form: Optional[str] = Field(default=None, max_length=60)
    prescribed_dosage: Optional[str] = Field(default=None, max_length=160)
    prescribed_by: Optional[str] = Field(default=None, max_length=160)
    purpose: Optional[str] = Field(default=None, max_length=240)
    start_date: Optional[date] = Field(default=None)
    end_date: Optional[date] = Field(default=None)
    instructions: Optional[str] = Field(default=None, max_length=2000)
    status: Optional[Literal["active", "completed"]] = Field(default=None)

    @field_validator("medicine_name")
    @classmethod
    def validate_non_empty_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("medicine_name cannot be empty.")
        return cleaned

    @field_validator(
        "generic_name",
        "strength",
        "prescribed_dosage",
        "prescribed_by",
        "purpose",
        "instructions",
        mode="before",
    )
    @classmethod
    def normalize_optional_strings(cls, value: Any) -> Optional[str]:
        return _normalize_optional_text(value)

    @field_validator("medicine_form")
    @classmethod
    def validate_medicine_form(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return _validate_medicine_form_value(value)

    @field_validator("start_date", "end_date", mode="before")
    @classmethod
    def normalize_dates(cls, value: Any) -> Any:
        return _normalize_optional_date(value)

    @field_validator("start_date", "end_date")
    @classmethod
    def validate_date_range_bounds(cls, value: Optional[date]) -> Optional[date]:
        return _validate_date_bounds(value)

    @field_validator("status", mode="before")
    @classmethod
    def normalize_status(cls, value: Any) -> Any:
        if isinstance(value, str):
            return value.strip().lower()
        return value

    @model_validator(mode="after")
    def validate_update_rules(self) -> "MedicineUpdate":
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        if "medicine_name" in self.model_fields_set and self.medicine_name is None:
            raise ValueError("medicine_name cannot be null or empty.")
        if "medicine_form" in self.model_fields_set and self.medicine_form is None:
            raise ValueError("medicine_form cannot be null or empty.")
        if "status" in self.model_fields_set and self.status is None:
            raise ValueError("status cannot be null.")
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date cannot be earlier than start_date.")
        return self

    def build_patch_for_record(self, existing: Dict[str, Any]) -> Dict[str, Any]:
        """Build DB patch dictionary and validate merged start/end date consistency."""
        patch: Dict[str, Any] = {}
        for field_name in self.model_fields_set:
            val = getattr(self, field_name)
            if isinstance(val, date):
                patch[field_name] = val.isoformat()
            else:
                patch[field_name] = val

        merged_start_raw = (
            patch["start_date"]
            if "start_date" in patch
            else existing.get("start_date")
        )
        merged_end_raw = (
            patch["end_date"] if "end_date" in patch else existing.get("end_date")
        )

        if merged_start_raw and merged_end_raw:
            merged_start = (
                merged_start_raw
                if isinstance(merged_start_raw, date)
                else date.fromisoformat(str(merged_start_raw)[:10])
            )
            merged_end = (
                merged_end_raw
                if isinstance(merged_end_raw, date)
                else date.fromisoformat(str(merged_end_raw)[:10])
            )
            if merged_end < merged_start:
                raise ValueError(
                    "Merged end_date cannot be earlier than merged start_date."
                )

        return patch


class MedicineFilter(StrictBaseSchema):
    """Query parameter validation for listing and searching user medicines."""

    page: int = Field(default=1, ge=1)
    limit: int = Field(default=20, ge=1, le=100)
    search: Optional[str] = Field(default=None, max_length=120)
    status: Literal["active", "completed", "archived", "all"] = Field(default="all")
    medicine_form: Optional[str] = Field(default=None, max_length=60)
    source: Literal["manual", "ocr_confirmed", "all"] = Field(default="all")
    sort_by: Literal[
        "created_at",
        "updated_at",
        "medicine_name",
        "start_date",
        "status",
    ] = Field(default="created_at")
    sort_order: Literal["asc", "desc"] = Field(default="desc")

    @field_validator("search", mode="before")
    @classmethod
    def normalize_search(cls, value: Any) -> Optional[str]:
        return _normalize_optional_text(value)

    @field_validator("status", mode="before")
    @classmethod
    def normalize_status_filter(cls, value: Any) -> str:
        if value is None or not str(value).strip():
            return "all"
        return str(value).strip().lower()

    @field_validator("source", mode="before")
    @classmethod
    def normalize_source_filter(cls, value: Any) -> str:
        if value is None or not str(value).strip():
            return "all"
        cleaned = str(value).strip().lower()
        if cleaned == "ocr":
            return "ocr_confirmed"
        return cleaned

    @field_validator("medicine_form", mode="before")
    @classmethod
    def normalize_form_filter(cls, value: Any) -> Optional[str]:
        cleaned = _normalize_optional_text(value)
        if not cleaned or cleaned.lower() == "all":
            return None
        return _validate_medicine_form_value(cleaned)

    @field_validator("sort_by", "sort_order", mode="before")
    @classmethod
    def normalize_sort_params(cls, value: Any) -> Any:
        if isinstance(value, str):
            return value.strip().lower()
        return value


class MedicineResponse(BaseModel):
    """Serialized medicine record returned by Medicine API endpoints."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    medicine_name: str
    generic_name: Optional[str] = None
    strength: Optional[str] = None
    medicine_form: str
    prescribed_dosage: Optional[str] = None
    prescribed_by: Optional[str] = None
    purpose: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    instructions: Optional[str] = None
    source: str
    status: str
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class MedicineListResponse(BaseModel):
    """Paginated medicine list payload."""

    items: List[MedicineResponse]
    page: int
    limit: int
    total: int
    total_pages: int


class MedicineSummaryResponse(BaseModel):
    """Summary counts for the authenticated user's medicines."""

    total_medicines: int
    active_medicines: int
    archived_medicines: int
    completed_medicines: int
    manual_medicines: int
    ocr_confirmed_medicines: int
    recent_medicines: List[MedicineResponse]
