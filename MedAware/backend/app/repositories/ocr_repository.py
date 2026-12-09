"""User-scoped Supabase repository for ocr_extractions and idempotent OCR medicine lookups."""

from typing import Any, Dict, List, Optional, Tuple

from app.middleware.error_handler import UnauthorizedException
from app.services.supabase_service import (
    create_user_supabase_client,
    execute_supabase_operation,
)

OCR_COLUMNS = (
    "id, user_id, document_id, extracted_data, review_status, "
    "model_name, error_code, confirmed_at, created_at, updated_at"
)


def _unpack_user_context(user_context: Dict[str, Any]) -> Tuple[str, str]:
    user_id = str(user_context.get("user_id") or "").strip()
    access_token = str(user_context.get("access_token") or "").strip()
    if not user_id or not access_token:
        raise UnauthorizedException(
            message="Authenticated user context is required.",
            code="UNAUTHORIZED",
        )
    return user_id, access_token


def create_extraction_record(
    user_context: Dict[str, Any],
    data: Dict[str, Any],
) -> Dict[str, Any]:
    """Insert an ocr_extractions record owned by the authenticated user."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)
    payload = {
        "user_id": user_id,
        "document_id": data["document_id"],
        "extracted_data": data.get("extracted_data", {}),
        "review_status": data.get("review_status", "pending_review"),
        "model_name": data.get("model_name"),
        "error_code": data.get("error_code"),
        "confirmed_at": data.get("confirmed_at"),
    }

    def _run() -> Dict[str, Any]:
        resp = client.table("ocr_extractions").insert(payload).execute()
        rows = getattr(resp, "data", None) or []
        return rows[0] if rows else payload

    return execute_supabase_operation(_run)


def get_extraction_by_id(
    user_context: Dict[str, Any],
    extraction_id: str,
) -> Optional[Dict[str, Any]]:
    """Fetch a single owned OCR extraction record or return None."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        resp = (
            client.table("ocr_extractions")
            .select(OCR_COLUMNS)
            .eq("id", extraction_id)
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        return getattr(resp, "data", None)

    return execute_supabase_operation(_run)


def get_latest_extraction_for_document(
    user_context: Dict[str, Any],
    document_id: str,
) -> Optional[Dict[str, Any]]:
    """Fetch the most recent owned OCR extraction for a given document_id."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        resp = (
            client.table("ocr_extractions")
            .select(OCR_COLUMNS)
            .eq("document_id", document_id)
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        return rows[0] if rows else None

    return execute_supabase_operation(_run)


def get_extractions_for_document_ids(
    user_context: Dict[str, Any],
    document_ids: List[str],
) -> Dict[str, Dict[str, Any]]:
    """Fetch latest OCR extraction summary mapped by document_id."""
    if not document_ids:
        return {}
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Dict[str, Dict[str, Any]]:
        resp = (
            client.table("ocr_extractions")
            .select(OCR_COLUMNS)
            .eq("user_id", user_id)
            .in_("document_id", document_ids)
            .order("created_at", desc=True)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        by_doc: Dict[str, Dict[str, Any]] = {}
        for row in rows:
            doc_id = str(row.get("document_id") or "")
            if doc_id and doc_id not in by_doc:
                by_doc[doc_id] = row
        return by_doc

    return execute_supabase_operation(_run)


def update_extraction_record(
    user_context: Dict[str, Any],
    extraction_id: str,
    updates: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    """Update an owned OCR extraction record."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        resp = (
            client.table("ocr_extractions")
            .update(updates)
            .eq("id", extraction_id)
            .eq("user_id", user_id)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        return rows[0] if rows else None

    return execute_supabase_operation(_run)


def find_existing_confirmed_ocr_medicine(
    user_context: Dict[str, Any],
    extraction_id: str,
    item_id: str,
) -> Optional[Dict[str, Any]]:
    """Check if an OCR item has already been saved into medicines (idempotency guard)."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        resp = (
            client.table("medicines")
            .select("id, medicine_name, source, ocr_extraction_id, ocr_item_id")
            .eq("user_id", user_id)
            .eq("ocr_extraction_id", extraction_id)
            .eq("ocr_item_id", item_id)
            .maybe_single()
            .execute()
        )
        return getattr(resp, "data", None)

    return execute_supabase_operation(_run)
