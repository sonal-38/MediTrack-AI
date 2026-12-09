"""User-scoped Supabase repository for medical_documents metadata."""

from typing import Any, Dict, List, Optional, Tuple

from app.middleware.error_handler import ConflictException, UnauthorizedException
from app.services.supabase_service import (
    create_user_supabase_client,
    execute_supabase_operation,
)

DOCUMENT_COLUMNS = (
    "id, user_id, original_filename, storage_path, mime_type, "
    "file_size, document_type, processing_status, created_at, updated_at"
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


def create_document_record(
    user_context: Dict[str, Any],
    data: Dict[str, Any],
) -> Dict[str, Any]:
    """Insert an owned medical_documents metadata record."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)
    payload = {
        "id": data["id"],
        "user_id": user_id,
        "original_filename": data["original_filename"],
        "storage_path": data["storage_path"],
        "mime_type": data["mime_type"],
        "file_size": int(data["file_size"]),
        "document_type": data.get("document_type", "unknown"),
        "processing_status": data.get("processing_status", "uploaded"),
    }

    def _run() -> Dict[str, Any]:
        resp = client.table("medical_documents").insert(payload).execute()
        rows = getattr(resp, "data", None) or []
        return rows[0] if rows else payload

    return execute_supabase_operation(_run)


def get_documents(
    user_context: Dict[str, Any],
    *,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[Dict[str, Any]], int]:
    """Retrieve paginated owned medical documents sorted newest first."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)
    safe_page = max(1, int(page))
    safe_limit = max(1, min(int(limit), 100))
    offset = (safe_page - 1) * safe_limit
    end_idx = offset + safe_limit - 1

    def _run() -> Tuple[List[Dict[str, Any]], int]:
        resp = (
            client.table("medical_documents")
            .select(DOCUMENT_COLUMNS, count="exact")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .order("id", desc=False)
            .range(offset, end_idx)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        total = getattr(resp, "count", None)
        if total is None:
            total = len(rows)
        return rows, int(total)

    return execute_supabase_operation(_run)


def get_document_by_id(
    user_context: Dict[str, Any],
    document_id: str,
) -> Optional[Dict[str, Any]]:
    """Retrieve a single owned medical document record or None."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        resp = (
            client.table("medical_documents")
            .select(DOCUMENT_COLUMNS)
            .eq("id", document_id)
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        return getattr(resp, "data", None)

    return execute_supabase_operation(_run)


def update_document_status(
    user_context: Dict[str, Any],
    document_id: str,
    *,
    processing_status: Optional[str] = None,
    document_type: Optional[str] = None,
    expected_statuses: Optional[List[str]] = None,
) -> Optional[Dict[str, Any]]:
    """Update document status or detected type with optional optimistic status guard."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)
    updates: Dict[str, Any] = {}
    if processing_status is not None:
        updates["processing_status"] = processing_status
    if document_type is not None:
        updates["document_type"] = document_type

    if not updates:
        return get_document_by_id(user_context, document_id)

    def _run() -> Optional[Dict[str, Any]]:
        query = (
            client.table("medical_documents")
            .update(updates)
            .eq("id", document_id)
            .eq("user_id", user_id)
        )
        if expected_statuses:
            query = query.in_("processing_status", expected_statuses)
        resp = query.execute()
        rows = getattr(resp, "data", None) or []
        if not rows and expected_statuses:
            raise ConflictException(
                message="Document is already being processed or its status changed.",
                code="DOCUMENT_STATUS_CONFLICT",
            )
        return rows[0] if rows else None

    return execute_supabase_operation(_run)


def delete_document_record(
    user_context: Dict[str, Any],
    document_id: str,
) -> bool:
    """Delete an owned medical_documents record (preserves confirmed medicines)."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> bool:
        resp = (
            client.table("medical_documents")
            .delete()
            .eq("id", document_id)
            .eq("user_id", user_id)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        return len(rows) > 0

    return execute_supabase_operation(_run)
