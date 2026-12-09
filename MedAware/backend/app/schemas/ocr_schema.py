"""Pydantic validation and serialization schemas for Medical Document OCR."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.base import StrictBaseSchema

DOCUMENT_TYPES = Literal["prescription", "medical_bill", "unknown"]
PROCESSING_STATUSES = Literal["uploaded", "processing", "completed", "failed"]
REVIEW_STATUSES = Literal[
    "pending_review", "partially_confirmed", "confirmed", "rejected"
]
ITEM_DECISIONS = Literal["pending", "accepted", "rejected"]
ALLOWED_OCR_FORMS = {
    "tablet",
    "capsule",
    "syrup",
    "injection",
    "drops",
    "cream",
    "inhaler",
    "powder",
    "other",
}


def _clean_opt_text(value: Any, max_len: int = 240) -> Optional[str]:
    if value is None:
        return None
    cleaned = str(value).strip()
    if not cleaned:
        return None
    return cleaned[:max_len]


def _normalize_ocr_form(value: Any) -> Optional[str]:
    if value is None:
        return None
    cleaned = str(value).strip().lower()
    if not cleaned:
        return None
    if cleaned in ALLOWED_OCR_FORMS:
        return cleaned
    # Map common plurals/variants conservatively without inventing forms
    plural_map = {
        "tablets": "tablet",
        "tab": "tablet",
        "tabs": "tablet",
        "capsules": "capsule",
        "cap": "capsule",
        "caps": "capsule",
        "injections": "injection",
        "drop": "drops",
        "ointment": "cream",
        "gel": "cream",
    }
    return plural_map.get(cleaned, "other")


class DocumentResponse(BaseModel):
    """Serialized medical_documents record."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    original_filename: str
    mime_type: str
    file_size: int
    document_type: DOCUMENT_TYPES = "unknown"
    processing_status: PROCESSING_STATUSES = "uploaded"
    created_at: Optional[datetime | str] = None
    updated_at: Optional[datetime | str] = None


class ExtractedMedicine(BaseModel):
    """Validated extracted medicine item with stable item_id and review metadata."""

    model_config = ConfigDict(extra="ignore")

    item_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    medicine_name: Optional[str] = Field(default=None, max_length=180)
    generic_name: Optional[str] = Field(default=None, max_length=180)
    strength: Optional[str] = Field(default=None, max_length=80)
    medicine_form: Optional[str] = Field(default=None, max_length=60)
    prescribed_dosage: Optional[str] = Field(default=None, max_length=160)
    frequency_text: Optional[str] = Field(default=None, max_length=160)
    timings_text: Optional[str] = Field(default=None, max_length=160)
    duration_text: Optional[str] = Field(default=None, max_length=160)
    quantity: Optional[int] = Field(default=None, ge=0, le=100000)
    food_instruction: Optional[str] = Field(default=None, max_length=120)
    instructions: Optional[str] = Field(default=None, max_length=500)
    source_text: Optional[str] = Field(default=None, max_length=500)
    page_number: int = Field(default=1, ge=1, le=50)
    needs_review: bool = Field(default=True)
    uncertain_fields: List[str] = Field(default_factory=list)
    possible_duplicate: bool = Field(default=False)
    decision: ITEM_DECISIONS = Field(default="pending")
    confirmed_medicine_id: Optional[str] = Field(default=None)

    @field_validator(
        "medicine_name",
        "generic_name",
        "strength",
        "prescribed_dosage",
        "frequency_text",
        "timings_text",
        "duration_text",
        "food_instruction",
        "instructions",
        "source_text",
        mode="before",
    )
    @classmethod
    def clean_strings(cls, value: Any) -> Optional[str]:
        return _clean_opt_text(value, max_len=500)

    @field_validator("medicine_form", mode="before")
    @classmethod
    def clean_form(cls, value: Any) -> Optional[str]:
        return _normalize_ocr_form(value)

    @field_validator("uncertain_fields", mode="before")
    @classmethod
    def clean_uncertain(cls, value: Any) -> List[str]:
        if not isinstance(value, list):
            return []
        return [str(v).strip()[:64] for v in value if str(v).strip()]


class RawGrokExtractionPayload(BaseModel):
    """Strict validator for Grok Vision JSON output before persistence."""

    model_config = ConfigDict(extra="ignore")

    document_type: DOCUMENT_TYPES = Field(default="unknown")
    medicines: List[ExtractedMedicine] = Field(default_factory=list, max_length=100)
    warnings: List[str] = Field(default_factory=list, max_length=30)

    @field_validator("document_type", mode="before")
    @classmethod
    def normalize_doc_type(cls, value: Any) -> str:
        cleaned = str(value or "unknown").strip().lower()
        return cleaned if cleaned in {"prescription", "medical_bill", "unknown"} else "unknown"

    @field_validator("warnings", mode="before")
    @classmethod
    def clean_warnings(cls, value: Any) -> List[str]:
        if not isinstance(value, list):
            return []
        return [str(w).strip()[:240] for w in value if str(w).strip()]


def flag_multipage_duplicates(items: List[ExtractedMedicine]) -> List[ExtractedMedicine]:
    """Flag potential duplicate medicine names without automatically merging entries."""
    counts: Dict[str, int] = {}
    for item in items:
        key = (item.medicine_name or "").strip().lower()
        if key:
            counts[key] = counts.get(key, 0) + 1

    flagged: List[ExtractedMedicine] = []
    for item in items:
        key = (item.medicine_name or "").strip().lower()
        is_dup = bool(key and counts.get(key, 0) > 1)
        flagged.append(item.model_copy(update={"possible_duplicate": is_dup}))
    return flagged


class OCRExtractRequest(StrictBaseSchema):
    """Explicit consent payload required before sending a document to Grok Vision."""

    consent_given: bool = Field(
        ...,
        description="Must be true to confirm explicit user consent for external AI OCR.",
    )

    @field_validator("consent_given")
    @classmethod
    def require_explicit_consent(cls, value: bool) -> bool:
        if value is not True:
            raise ValueError(
                "Explicit user consent (consent_given=true) is required before AI OCR processing."
            )
        return value


class OCRReviewItemUpdate(StrictBaseSchema):
    """User corrections and review decision for a single extracted medicine item."""

    item_id: str = Field(..., min_length=1, max_length=80)
    decision: Optional[ITEM_DECISIONS] = Field(default=None)
    medicine_name: Optional[str] = Field(default=None, max_length=180)
    generic_name: Optional[str] = Field(default=None, max_length=180)
    strength: Optional[str] = Field(default=None, max_length=80)
    medicine_form: Optional[str] = Field(default=None, max_length=60)
    prescribed_dosage: Optional[str] = Field(default=None, max_length=160)
    frequency_text: Optional[str] = Field(default=None, max_length=160)
    timings_text: Optional[str] = Field(default=None, max_length=160)
    duration_text: Optional[str] = Field(default=None, max_length=160)
    quantity: Optional[int] = Field(default=None, ge=0, le=100000)
    food_instruction: Optional[str] = Field(default=None, max_length=120)
    instructions: Optional[str] = Field(default=None, max_length=500)

    @field_validator("medicine_form", mode="before")
    @classmethod
    def clean_form(cls, value: Any) -> Optional[str]:
        return _normalize_ocr_form(value)


class OCRReviewRequest(StrictBaseSchema):
    """Batch review/correction update payload for an OCR extraction record."""

    items: List[OCRReviewItemUpdate] = Field(..., min_length=1, max_length=100)


class OCRConfirmationRequest(StrictBaseSchema):
    """Explicit confirmation request specifying accepted item IDs (optional updates)."""

    accepted_item_ids: List[str] = Field(default_factory=list, max_length=100)
    rejected_item_ids: List[str] = Field(default_factory=list, max_length=100)
    items: Optional[List[OCRReviewItemUpdate]] = Field(default=None, max_length=100)

    @model_validator(mode="after")
    def validate_no_overlap(self) -> "OCRConfirmationRequest":
        overlap = set(self.accepted_item_ids).intersection(set(self.rejected_item_ids))
        if overlap:
            raise ValueError(
                "An item_id cannot appear in both accepted_item_ids and rejected_item_ids."
            )
        return self


class OCRExtractionResponse(BaseModel):
    """API response schema for an OCR extraction record."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    document_id: str
    document_type: DOCUMENT_TYPES = "unknown"
    review_status: REVIEW_STATUSES = "pending_review"
    model_name: Optional[str] = None
    error_code: Optional[str] = None
    items: List[ExtractedMedicine] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    confirmed_at: Optional[datetime | str] = None
    created_at: Optional[datetime | str] = None
    updated_at: Optional[datetime | str] = None


class OCRConfirmationResponse(BaseModel):
    """API response after confirming accepted OCR medicines."""

    extraction: OCRExtractionResponse
    created_medicine_ids: List[str] = Field(default_factory=list)
    already_confirmed_medicine_ids: List[str] = Field(default_factory=list)
    accepted_count: int = 0
    rejected_count: int = 0
    pending_count: int = 0
