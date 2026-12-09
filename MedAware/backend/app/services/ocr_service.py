"""Orchestration service for Grok Vision medical document OCR and confirmation."""

from collections import defaultdict, deque
from datetime import datetime, timezone
import threading
import time
from typing import Any, Deque, Dict, List, Optional
import uuid

from flask import current_app

from app.middleware.error_handler import (
    AppException,
    BadRequestException,
    ConflictException,
    NotFoundException,
    TooManyRequestsException,
)
from app.prompts.prescription_extraction import (
    PRESCRIPTION_EXTRACTION_SYSTEM_PROMPT,
    build_extraction_user_prompt,
)
from app.repositories.document_repository import (
    get_document_by_id,
    update_document_status,
)
from app.repositories.medicine_repository import create_medicine
from app.repositories.ocr_repository import (
    create_extraction_record,
    find_existing_confirmed_ocr_medicine,
    get_extraction_by_id,
    get_latest_extraction_for_document,
    update_extraction_record,
)
from app.schemas.ocr_schema import (
    ExtractedMedicine,
    OCRConfirmationRequest,
    OCRReviewItemUpdate,
    OCRReviewRequest,
    RawGrokExtractionPayload,
    flag_multipage_duplicates,
)
from app.services.document_service import validate_document_uuid
from app.services.grok_service import analyze_document_images
from app.services.image_processing_service import preprocess_document_bytes
from app.services.storage_service import download_private_document

# Per-user OCR rate limiter (sliding 10-minute window)
_RATE_LIMIT_LOCK = threading.Lock()
_USER_OCR_TIMESTAMPS: Dict[str, Deque[float]] = defaultdict(deque)
OCR_RATE_LIMIT_MAX_REQUESTS = 10
OCR_RATE_LIMIT_WINDOW_SECONDS = 600


def validate_extraction_uuid(extraction_id: str) -> str:
    """Validate and normalize an OCR extraction UUID path parameter."""
    try:
        return str(uuid.UUID(str(extraction_id).strip()))
    except (ValueError, AttributeError) as exc:
        raise BadRequestException(
            message="Invalid extraction ID format; expected a valid UUID.",
            code="INVALID_EXTRACTION_ID",
        ) from exc


def _enforce_user_ocr_rate_limit(user_id: str) -> None:
    if current_app.config.get("TESTING"):
        return
    now = time.monotonic()
    with _RATE_LIMIT_LOCK:
        bucket = _USER_OCR_TIMESTAMPS[user_id]
        cutoff = now - OCR_RATE_LIMIT_WINDOW_SECONDS
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= OCR_RATE_LIMIT_MAX_REQUESTS:
            raise TooManyRequestsException(
                message="Too many OCR extraction requests. Please wait a few minutes before retrying.",
                code="OCR_RATE_LIMIT_EXCEEDED",
            )
        bucket.append(now)


def _serialize_extraction(row: Dict[str, Any]) -> Dict[str, Any]:
    raw_data = row.get("extracted_data") or {}
    if isinstance(raw_data, list):
        items = raw_data
        doc_type = "unknown"
        warnings: List[str] = []
    else:
        items = raw_data.get("items") or raw_data.get("medicines") or []
        doc_type = raw_data.get("document_type") or "unknown"
        warnings = raw_data.get("warnings") or []

    return {
        "id": row["id"],
        "user_id": row["user_id"],
        "document_id": row["document_id"],
        "document_type": doc_type,
        "review_status": row.get("review_status", "pending_review"),
        "model_name": row.get("model_name"),
        "error_code": row.get("error_code"),
        "items": items,
        "warnings": warnings,
        "confirmed_at": row.get("confirmed_at"),
        "created_at": row.get("created_at"),
        "updated_at": row.get("updated_at"),
    }


def _compute_review_status(items: List[Dict[str, Any]]) -> str:
    if not items:
        return "pending_review"
    decisions = [str(i.get("decision") or "pending") for i in items]
    confirmed_ids = [i.get("confirmed_medicine_id") for i in items if i.get("confirmed_medicine_id")]
    if all(d == "rejected" for d in decisions):
        return "rejected"
    if any(d == "pending" for d in decisions):
        return "partially_confirmed" if confirmed_ids or any(d != "pending" for d in decisions) else "pending_review"
    if confirmed_ids or any(d == "accepted" for d in decisions):
        return "confirmed" if not any(d == "rejected" for d in decisions) else "partially_confirmed"
    return "pending_review"


def _run_extraction_pipeline(
    user_context: Dict[str, Any],
    doc: Dict[str, Any],
    *,
    existing_failed_extraction_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Execute download -> preprocess -> Grok Vision -> validate -> save extraction."""
    document_id = doc["id"]
    _enforce_user_ocr_rate_limit(str(user_context["user_id"]))

    # Atomic optimistic transition to prevent simultaneous extraction for same document
    update_document_status(
        user_context,
        document_id,
        processing_status="processing",
        expected_statuses=["uploaded", "failed"],
    )

    try:
        raw_bytes = download_private_document(user_context, doc["storage_path"])
        pages = preprocess_document_bytes(raw_bytes, doc["mime_type"])
        grok_result = analyze_document_images(
            pages,
            system_prompt=PRESCRIPTION_EXTRACTION_SYSTEM_PROMPT,
            user_prompt=build_extraction_user_prompt(len(pages)),
        )
        try:
            validated_payload = RawGrokExtractionPayload.model_validate(
                grok_result["parsed_json"]
            )
        except Exception as exc:
            raise BadRequestException(
                message="Extracted AI output failed validation. Please retry.",
                code="OCR_SCHEMA_VALIDATION_FAILED",
            ) from exc

        flagged_items = flag_multipage_duplicates(validated_payload.medicines)
        serialized_items = [item.model_dump() for item in flagged_items]
        extracted_data_jsonb = {
            "document_type": validated_payload.document_type,
            "warnings": validated_payload.warnings,
            # Preserve original AI extraction separately from user edits
            "raw_items": serialized_items,
            "items": serialized_items,
        }

        if existing_failed_extraction_id:
            extraction_row = update_extraction_record(
                user_context,
                existing_failed_extraction_id,
                {
                    "extracted_data": extracted_data_jsonb,
                    "review_status": "pending_review",
                    "model_name": grok_result.get("model_name"),
                    "error_code": None,
                    "confirmed_at": None,
                },
            )
        else:
            extraction_row = create_extraction_record(
                user_context,
                {
                    "document_id": document_id,
                    "extracted_data": extracted_data_jsonb,
                    "review_status": "pending_review",
                    "model_name": grok_result.get("model_name"),
                    "error_code": None,
                },
            )

        updated_doc = update_document_status(
            user_context,
            document_id,
            processing_status="completed",
            document_type=validated_payload.document_type,
        )
        return {
            "document": updated_doc or doc,
            "extraction": _serialize_extraction(extraction_row),
            "already_extracted": False,
        }
    except Exception as exc:
        safe_code = getattr(exc, "code", None) or "OCR_PROCESSING_FAILED"
        try:
            update_document_status(
                user_context,
                document_id,
                processing_status="failed",
            )
            if existing_failed_extraction_id:
                update_extraction_record(
                    user_context,
                    existing_failed_extraction_id,
                    {"error_code": str(safe_code)[:64]},
                )
            else:
                create_extraction_record(
                    user_context,
                    {
                        "document_id": document_id,
                        "extracted_data": {
                            "document_type": doc.get("document_type", "unknown"),
                            "warnings": [],
                            "raw_items": [],
                            "items": [],
                        },
                        "review_status": "pending_review",
                        "error_code": str(safe_code)[:64],
                    },
                )
        except Exception:
            current_app.logger.warning(
                "Failed to persist OCR error state for document_id=%s", document_id
            )
        if isinstance(exc, AppException):
            raise
        raise BadRequestException(
            message="Medical document OCR processing failed. Please retry.",
            code=str(safe_code),
        ) from exc


def extract_medicines_from_document(
    user_context: Dict[str, Any],
    document_id: str,
    *,
    consent_given: bool,
) -> Dict[str, Any]:
    """Trigger Grok Vision extraction after explicit consent, preventing duplicate calls."""
    if consent_given is not True:
        raise BadRequestException(
            message="Explicit user consent is required before sending medical documents to AI OCR.",
            code="OCR_CONSENT_REQUIRED",
        )

    valid_doc_id = validate_document_uuid(document_id)
    doc = get_document_by_id(user_context, valid_doc_id)
    if doc is None:
        raise NotFoundException(
            message="Medical document was not found.",
            code="DOCUMENT_NOT_FOUND",
        )

    status = str(doc.get("processing_status") or "uploaded")
    if status == "processing":
        raise ConflictException(
            message="Extraction is already in progress for this document.",
            code="DOCUMENT_ALREADY_PROCESSING",
        )

    existing_ext = get_latest_extraction_for_document(user_context, valid_doc_id)
    if status == "completed" and existing_ext and not existing_ext.get("error_code"):
        return {
            "document": doc,
            "extraction": _serialize_extraction(existing_ext),
            "already_extracted": True,
        }

    failed_id = existing_ext["id"] if (existing_ext and status == "failed") else None
    return _run_extraction_pipeline(
        user_context,
        doc,
        existing_failed_extraction_id=failed_id,
    )


def get_extraction_detail(
    user_context: Dict[str, Any],
    extraction_id: str,
) -> Dict[str, Any]:
    """Retrieve an owned OCR extraction record or raise 404."""
    valid_id = validate_extraction_uuid(extraction_id)
    row = get_extraction_by_id(user_context, valid_id)
    if row is None:
        raise NotFoundException(
            message="OCR extraction record was not found.",
            code="EXTRACTION_NOT_FOUND",
        )
    return _serialize_extraction(row)


def retry_ocr_extraction(
    user_context: Dict[str, Any],
    extraction_id: str,
) -> Dict[str, Any]:
    """Retry a failed OCR extraction using its parent document."""
    valid_id = validate_extraction_uuid(extraction_id)
    ext = get_extraction_by_id(user_context, valid_id)
    if ext is None:
        raise NotFoundException(
            message="OCR extraction record was not found.",
            code="EXTRACTION_NOT_FOUND",
        )
    doc = get_document_by_id(user_context, ext["document_id"])
    if doc is None:
        raise NotFoundException(
            message="Parent medical document was not found.",
            code="DOCUMENT_NOT_FOUND",
        )
    if doc.get("processing_status") == "processing":
        raise ConflictException(
            message="Extraction is already in progress for this document.",
            code="DOCUMENT_ALREADY_PROCESSING",
        )
    if doc.get("processing_status") == "completed" and not ext.get("error_code"):
        return {
            "document": doc,
            "extraction": _serialize_extraction(ext),
            "already_extracted": True,
        }
    return _run_extraction_pipeline(
        user_context,
        doc,
        existing_failed_extraction_id=ext["id"],
    )


def _apply_item_updates(
    items: List[Dict[str, Any]],
    updates: List[OCRReviewItemUpdate],
) -> List[Dict[str, Any]]:
    updates_by_id = {u.item_id: u for u in updates}
    known_ids = {str(item.get("item_id")) for item in items}
    unknown = set(updates_by_id.keys()) - known_ids
    if unknown:
        raise BadRequestException(
            message="Unknown extraction item_id provided in review update.",
            code="INVALID_EXTRACTION_ITEM_ID",
        )

    editable_fields = (
        "medicine_name",
        "generic_name",
        "strength",
        "medicine_form",
        "prescribed_dosage",
        "frequency_text",
        "timings_text",
        "duration_text",
        "quantity",
        "food_instruction",
        "instructions",
        "decision",
    )
    updated_items: List[Dict[str, Any]] = []
    for item in items:
        item_copy = dict(item)
        patch_obj = updates_by_id.get(str(item_copy.get("item_id")))
        if patch_obj is not None:
            patch_dict = patch_obj.model_dump(exclude_unset=True)
            for field in editable_fields:
                if field in patch_dict:
                    item_copy[field] = patch_dict[field]
            # Re-evaluate needs_review if medicine_name is now provided
            if item_copy.get("medicine_name"):
                item_copy["needs_review"] = False
        updated_items.append(item_copy)
    return updated_items


def review_extraction_items(
    user_context: Dict[str, Any],
    extraction_id: str,
    payload: OCRReviewRequest,
) -> Dict[str, Any]:
    """Save user corrections and review decisions while preserving raw AI extraction."""
    valid_id = validate_extraction_uuid(extraction_id)
    ext = get_extraction_by_id(user_context, valid_id)
    if ext is None:
        raise NotFoundException(
            message="OCR extraction record was not found.",
            code="EXTRACTION_NOT_FOUND",
        )

    extracted_data = dict(ext.get("extracted_data") or {})
    current_items = list(extracted_data.get("items") or [])
    next_items = _apply_item_updates(current_items, payload.items)
    extracted_data["items"] = next_items

    next_review_status = _compute_review_status(next_items)
    confirmed_at = (
        ext.get("confirmed_at") or datetime.now(timezone.utc).isoformat()
        if next_review_status != "pending_review"
        else None
    )

    updated = update_extraction_record(
        user_context,
        valid_id,
        {
            "extracted_data": extracted_data,
            "review_status": next_review_status,
            "confirmed_at": confirmed_at,
        },
    )
    return _serialize_extraction(updated or ext)


def confirm_extraction_medicines(
    user_context: Dict[str, Any],
    extraction_id: str,
    payload: OCRConfirmationRequest,
) -> Dict[str, Any]:
    """Persist only accepted OCR medicines into Supabase idempotently (no auto-scheduling)."""
    valid_id = validate_extraction_uuid(extraction_id)
    ext = get_extraction_by_id(user_context, valid_id)
    if ext is None:
        raise NotFoundException(
            message="OCR extraction record was not found.",
            code="EXTRACTION_NOT_FOUND",
        )

    extracted_data = dict(ext.get("extracted_data") or {})
    items = list(extracted_data.get("items") or [])
    if payload.items:
        items = _apply_item_updates(items, payload.items)

    accepted_set = set(payload.accepted_item_ids)
    rejected_set = set(payload.rejected_item_ids)
    known_ids = {str(item.get("item_id")) for item in items}
    if (accepted_set | rejected_set) - known_ids:
        raise BadRequestException(
            message="Confirmation references an unknown extraction item_id.",
            code="INVALID_EXTRACTION_ITEM_ID",
        )

    created_ids: List[str] = []
    already_confirmed_ids: List[str] = []
    updated_items: List[Dict[str, Any]] = []

    for item in items:
        item_copy = dict(item)
        item_id = str(item_copy.get("item_id"))
        if item_id in rejected_set:
            item_copy["decision"] = "rejected"
        elif item_id in accepted_set:
            item_copy["decision"] = "accepted"

        if item_copy.get("decision") == "accepted":
            med_name = str(item_copy.get("medicine_name") or "").strip()
            if not med_name:
                raise BadRequestException(
                    message="Accepted medicines must have a valid medicine_name before confirmation.",
                    code="MISSING_ACCEPTED_MEDICINE_NAME",
                )

            existing_med_id = item_copy.get("confirmed_medicine_id")
            if existing_med_id:
                already_confirmed_ids.append(str(existing_med_id))
            else:
                db_existing = find_existing_confirmed_ocr_medicine(
                    user_context, valid_id, item_id
                )
                if db_existing:
                    item_copy["confirmed_medicine_id"] = db_existing["id"]
                    already_confirmed_ids.append(str(db_existing["id"]))
                else:
                    # Combine any unconfirmed frequency/duration/timings into instructions for reference only;
                    # NEVER create schedules automatically.
                    note_parts = [
                        part
                        for part in [
                            item_copy.get("instructions"),
                            f"Frequency: {item_copy['frequency_text']}"
                            if item_copy.get("frequency_text")
                            else None,
                            f"Timings: {item_copy['timings_text']}"
                            if item_copy.get("timings_text")
                            else None,
                            f"Duration: {item_copy['duration_text']}"
                            if item_copy.get("duration_text")
                            else None,
                            f"Food: {item_copy['food_instruction']}"
                            if item_copy.get("food_instruction")
                            else None,
                        ]
                        if part
                    ]
                    med_row = create_medicine(
                        user_context,
                        {
                            "medicine_name": med_name,
                            "generic_name": item_copy.get("generic_name"),
                            "strength": item_copy.get("strength"),
                            "medicine_form": (item_copy.get("medicine_form") or "tablet").title(),
                            "prescribed_dosage": item_copy.get("prescribed_dosage"),
                            "instructions": " | ".join(note_parts) if note_parts else None,
                            "source": "ocr_confirmed",
                            "status": "active",
                            "ocr_extraction_id": valid_id,
                            "ocr_item_id": item_id,
                        },
                    )
                    item_copy["confirmed_medicine_id"] = med_row["id"]
                    created_ids.append(str(med_row["id"]))

        updated_items.append(item_copy)

    extracted_data["items"] = updated_items
    next_review_status = _compute_review_status(updated_items)
    confirmed_at = (
        datetime.now(timezone.utc).isoformat()
        if next_review_status != "pending_review"
        else None
    )

    updated_ext = update_extraction_record(
        user_context,
        valid_id,
        {
            "extracted_data": extracted_data,
            "review_status": next_review_status,
            "confirmed_at": confirmed_at,
        },
    )

    accepted_count = sum(1 for i in updated_items if i.get("decision") == "accepted")
    rejected_count = sum(1 for i in updated_items if i.get("decision") == "rejected")
    pending_count = sum(1 for i in updated_items if i.get("decision") == "pending")

    return {
        "extraction": _serialize_extraction(updated_ext or ext),
        "created_medicine_ids": created_ids,
        "already_confirmed_medicine_ids": already_confirmed_ids,
        "accepted_count": accepted_count,
        "rejected_count": rejected_count,
        "pending_count": pending_count,
    }
