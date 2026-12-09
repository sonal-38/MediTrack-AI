"""Pydantic validation schemas for SIDER catalog mapping and side-effect matching APIs."""

from typing import List, Literal, Optional
from uuid import UUID

from pydantic import Field, field_validator, model_validator

from app.schemas.base import StrictBaseSchema


class CatalogMappingUpdateRequest(StrictBaseSchema):
    """Request payload for confirming or updating a medicine's SIDER catalog mapping."""

    catalog_drug_id: Optional[str] = Field(
        default=None,
        description="UUID of the matched drug_catalog record (required when mapping_status is 'confirmed')",
    )
    mapping_status: Literal["confirmed", "manual_entry", "unmapped"] = Field(
        default="confirmed",
        description="Catalog mapping status for this medicine",
    )

    @field_validator("catalog_drug_id")
    @classmethod
    def validate_catalog_drug_id(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        try:
            return str(UUID(cleaned))
        except ValueError as exc:
            raise ValueError("catalog_drug_id must be a valid UUID") from exc

    @model_validator(mode="after")
    def validate_mapping_consistency(self) -> "CatalogMappingUpdateRequest":
        if self.mapping_status == "confirmed" and not self.catalog_drug_id:
            raise ValueError("catalog_drug_id is required when mapping_status is 'confirmed'")
        if self.mapping_status in ("manual_entry", "unmapped"):
            self.catalog_drug_id = None
        return self


class SideEffectMatchRequest(StrictBaseSchema):
    """Request payload for matching patient-reported symptoms against active medicines."""

    symptoms: List[str] = Field(
        ...,
        min_length=1,
        max_length=25,
        description="List of patient-reported symptom terms (1 to 25 items)",
    )

    @field_validator("symptoms")
    @classmethod
    def validate_symptoms(cls, values: List[str]) -> List[str]:
        cleaned: List[str] = []
        for raw in values:
            if not isinstance(raw, str):
                raise ValueError("Each symptom must be a text string")
            item = " ".join(raw.strip().split())
            if not item:
                raise ValueError("Symptom entries cannot be empty")
            if len(item) > 200:
                raise ValueError("Each symptom entry must be 200 characters or fewer")
            cleaned.append(item)
        if not cleaned:
            raise ValueError("At least one symptom must be provided")
        return cleaned
