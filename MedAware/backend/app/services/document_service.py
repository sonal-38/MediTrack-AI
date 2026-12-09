"""Business logic service for medical document upload, preview, and deletion."""

import math
from typing import Any, Dict, Optional
import uuid

from flask import current_app
from werkzeug.datastructures import FileStorage

from app.middleware.error_handler import BadRequestException, NotFoundException
from app.repositories.document_repository import (
    create_document_record,
    delete_document_record,
    get_document_by_id,
    get_documents,
)
from app.repositories.ocr_repository import (
    get_extractions_for_document_ids,
    get_latest_extraction_for_document,
)
from app.services.storage_service import (
    create_document_preview_url,
    delete_private_document,
    upload_private_document,
)
from app.utils.file_validator import validate_uploaded_document


def validate_document_uuid(document_id: str) -> str:
    """Validate and normalize a document UUID path parameter."""
    try:
        return str(uuid.UUID(str(document_id).strip()))
    except (ValueError, AttributeError) as exc:
        raise BadRequestException(
            message="Invalid document ID format; expected a valid UUID.",
            code="INVALID_DOCUMENT_ID",
        ) from exc


def upload_medical_document(
    user_context: Dict[str, Any],
    file_storage: Optional[FileStorage],
) -> Dict[str, Any]:
    """Validate, store privately in Supabase Storage, and record document metadata.

    If database insertion fails after uploading to Storage, cleans up the orphaned file.
    """
    validated = validate_uploaded_document(file_storage)
    document_id = str(uuid.uuid4())

    storage_path = upload_private_document(
        user_context=user_context,
        document_id=document_id,
        generated_filename=validated.generated_filename,
        content_bytes=validated.content_bytes,
        mime_type=validated.mime_type,
    )

    try:
        doc_row = create_document_record(
            user_context=user_context,
            data={
                "id": document_id,
                "original_filename": validated.original_filename,
                "storage_path": storage_path,
                "mime_type": validated.mime_type,
                "file_size": validated.file_size,
                "document_type": "unknown",
                "processing_status": "uploaded",
            },
        )
    except Exception:
        # Clean up orphaned file in storage if DB insert fails
        try:
            delete_private_document(user_context, storage_path)
        except Exception:
            current_app.logger.warning(
                "Orphaned storage cleanup failed for document_id=%s", document_id
            )
        raise

    return {
        "document": doc_row,
        "page_count": validated.page_count,
    }


def _attach_extraction_summary(
    doc: Dict[str, Any], ext: Optional[Dict[str, Any]]
) -> Dict[str, Any]:
    enriched = dict(doc)
    if not ext:
        enriched["extraction_id"] = None
        enriched["review_status"] = None
        enriched["extracted_count"] = 0
        enriched["confirmed_count"] = 0
        enriched["error_code"] = None
        return enriched

    raw_data = ext.get("extracted_data") or {}
    items = (
        raw_data
        if isinstance(raw_data, list)
        else (raw_data.get("items") or raw_data.get("medicines") or [])
    )
    enriched["extraction_id"] = ext.get("id")
    enriched["review_status"] = ext.get("review_status")
    enriched["extracted_count"] = len(items)
    enriched["confirmed_count"] = sum(
        1 for i in items if i.get("confirmed_medicine_id")
    )
    enriched["error_code"] = ext.get("error_code")
    return enriched


def list_user_documents(
    user_context: Dict[str, Any],
    *,
    page: int = 1,
    limit: int = 20,
) -> Dict[str, Any]:
    """List paginated medical documents owned by the authenticated user."""
    safe_page = max(1, int(page))
    safe_limit = max(1, min(int(limit), 100))
    rows, total = get_documents(user_context, page=safe_page, limit=safe_limit)
    doc_ids = [str(r["id"]) for r in rows if r.get("id")]
    ext_map = get_extractions_for_document_ids(user_context, doc_ids)
    enriched_rows = [
        _attach_extraction_summary(r, ext_map.get(str(r.get("id"))))
        for r in rows
    ]
    total_pages = math.ceil(total / safe_limit) if total > 0 else 0
    return {
        "items": enriched_rows,
        "page": safe_page,
        "limit": safe_limit,
        "total": total,
        "total_pages": total_pages,
    }


def get_user_document(user_context: Dict[str, Any], document_id: str) -> Dict[str, Any]:
    """Retrieve owned document metadata or raise 404."""
    valid_id = validate_document_uuid(document_id)
    row = get_document_by_id(user_context, valid_id)
    if row is None:
        raise NotFoundException(
            message="Medical document was not found.",
            code="DOCUMENT_NOT_FOUND",
        )
    ext = get_latest_extraction_for_document(user_context, valid_id)
    return _attach_extraction_summary(row, ext)


def get_document_preview(
    user_context: Dict[str, Any],
    document_id: str,
    *,
    expires_in_seconds: int = 300,
) -> Dict[str, Any]:
    """Generate a short-lived authorized preview URL for an owned document."""
    doc = get_user_document(user_context, document_id)
    preview = create_document_preview_url(
        user_context=user_context,
        storage_path=doc["storage_path"],
        expires_in_seconds=expires_in_seconds,
    )
    return {
        "document_id": doc["id"],
        "mime_type": doc["mime_type"],
        "original_filename": doc["original_filename"],
        **preview,
    }


def delete_user_document(user_context: Dict[str, Any], document_id: str) -> Dict[str, Any]:
    """Delete an owned document from Storage and DB while preserving confirmed medicines."""
    doc = get_user_document(user_context, document_id)
    delete_private_document(user_context, doc["storage_path"])
    deleted = delete_document_record(user_context, doc["id"])
    if not deleted:
        raise NotFoundException(
            message="Medical document was not found.",
            code="DOCUMENT_NOT_FOUND",
        )
    return {
        "id": doc["id"],
        "deleted": True,
        "confirmed_medicines_preserved": True,
    }
