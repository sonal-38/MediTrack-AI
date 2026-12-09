"""User-scoped Supabase repository for persistent medicine records."""

import re
from typing import Any, Dict, List, Optional, Tuple

from app.middleware.error_handler import ConflictException, UnauthorizedException
from app.schemas.medicine_schema import ALLOWED_SORT_FIELDS, MedicineFilter
from app.services.supabase_service import (
    create_user_supabase_client,
    execute_supabase_operation,
)

MEDICINE_COLUMNS = (
    "id, user_id, medicine_name, generic_name, strength, medicine_form, "
    "prescribed_dosage, prescribed_by, purpose, start_date, end_date, "
    "instructions, source, status, catalog_drug_id, catalog_mapping_status, "
    "created_at, updated_at"
)

_POSTGREST_CONTROL_CHARS = re.compile(r"[,()\\]")


def _unpack_user_context(user_context: Dict[str, Any]) -> Tuple[str, str]:
    user_id = str(user_context.get("user_id") or "").strip()
    access_token = str(user_context.get("access_token") or "").strip()
    if not user_id or not access_token:
        raise UnauthorizedException(
            message="Authenticated user context is required",
            code="UNAUTHORIZED",
        )
    return user_id, access_token


def _sanitize_search_term(raw: str) -> str:
    """Strip PostgREST filter syntax characters and escape LIKE wildcards safely."""
    cleaned = _POSTGREST_CONTROL_CHARS.sub(" ", str(raw or "")).strip()
    cleaned = cleaned.replace("%", "\\%").replace("_", "\\_")
    return cleaned


def create_medicine(user_context: Dict[str, Any], data: Dict[str, Any]) -> Dict[str, Any]:
    """Insert a medicine row using the user's RLS-enforced Supabase client."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    insert_payload = {
        **data,
        "user_id": user_id,
    }

    def _run() -> Dict[str, Any]:
        resp = client.table("medicines").insert(insert_payload).execute()
        rows = getattr(resp, "data", None) or []
        if not rows:
            raise RuntimeError("Insert returned no medicine record")
        return rows[0]

    return execute_supabase_operation(_run)


def get_medicines(
    user_context: Dict[str, Any], filters: MedicineFilter
) -> Tuple[List[Dict[str, Any]], int]:
    """Query paginated, deterministically sorted medicines owned by user_id."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    sort_col = (
        filters.sort_by if filters.sort_by in ALLOWED_SORT_FIELDS else "created_at"
    )
    sort_desc = filters.sort_order == "desc"
    offset = (filters.page - 1) * filters.limit
    end_idx = offset + filters.limit - 1

    def _run() -> Tuple[List[Dict[str, Any]], int]:
        query = (
            client.table("medicines")
            .select(MEDICINE_COLUMNS, count="exact")
            .eq("user_id", user_id)
        )

        if filters.status != "all":
            query = query.eq("status", filters.status)
        if filters.medicine_form:
            query = query.eq("medicine_form", filters.medicine_form)
        if filters.source != "all":
            query = query.eq("source", filters.source)
        if filters.search:
            term = _sanitize_search_term(filters.search)
            if term:
                query = query.or_(
                    f"medicine_name.ilike.%{term}%,generic_name.ilike.%{term}%"
                )

        query = (
            query.order(sort_col, desc=sort_desc)
            .order("id", desc=False)
            .range(offset, end_idx)
        )

        resp = query.execute()
        rows = getattr(resp, "data", None) or []
        total_count = getattr(resp, "count", None)
        if total_count is None:
            total_count = len(rows)
        return rows, int(total_count)

    return execute_supabase_operation(_run)


def get_medicine_by_id(
    user_context: Dict[str, Any], medicine_id: str
) -> Optional[Dict[str, Any]]:
    """Fetch a single medicine record owned by user_id; returns None if missing/inaccessible."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        resp = (
            client.table("medicines")
            .select(MEDICINE_COLUMNS)
            .eq("id", medicine_id)
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
        return getattr(resp, "data", None)

    return execute_supabase_operation(_run)


def update_medicine(
    user_context: Dict[str, Any], medicine_id: str, data: Dict[str, Any]
) -> Optional[Dict[str, Any]]:
    """Update an owned medicine record explicitly filtered by (id, user_id)."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        resp = (
            client.table("medicines")
            .update(data)
            .eq("id", medicine_id)
            .eq("user_id", user_id)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        if rows:
            return rows[0]
        return get_medicine_by_id(user_context, medicine_id)

    return execute_supabase_operation(_run)


def archive_medicine(
    user_context: Dict[str, Any], medicine_id: str
) -> Optional[Dict[str, Any]]:
    """Set an owned medicine status to 'archived'."""
    return update_medicine(user_context, medicine_id, {"status": "archived"})


def restore_medicine(
    user_context: Dict[str, Any], medicine_id: str
) -> Optional[Dict[str, Any]]:
    """Restore an owned archived medicine status back to 'active'."""
    return update_medicine(user_context, medicine_id, {"status": "active"})


def delete_medicine(user_context: Dict[str, Any], medicine_id: str) -> bool:
    """Permanently delete an owned medicine when no database FK constraint blocks it."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> bool:
        try:
            resp = (
                client.table("medicines")
                .delete()
                .eq("id", medicine_id)
                .eq("user_id", user_id)
                .execute()
            )
        except Exception as exc:
            if str(getattr(exc, "code", "") or "") == "23503":
                raise ConflictException(
                    message=(
                        "Medicine cannot be permanently deleted because protected "
                        "medication history references it. Archive it instead."
                    ),
                    code="MEDICINE_IN_USE",
                ) from exc
            raise
        rows = getattr(resp, "data", None) or []
        return len(rows) > 0

    return execute_supabase_operation(_run)


def get_medicine_summary(user_context: Dict[str, Any]) -> Dict[str, Any]:
    """Compute summary counts and recently added records for user_id."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Dict[str, Any]:
        resp = (
            client.table("medicines")
            .select(MEDICINE_COLUMNS)
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .order("id", desc=False)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        active_count = sum(1 for r in rows if r.get("status") == "active")
        archived_count = sum(1 for r in rows if r.get("status") == "archived")
        completed_count = sum(1 for r in rows if r.get("status") == "completed")
        manual_count = sum(1 for r in rows if r.get("source") == "manual")
        ocr_count = sum(1 for r in rows if r.get("source") == "ocr_confirmed")

        return {
            "total_medicines": len(rows),
            "active_medicines": active_count,
            "archived_medicines": archived_count,
            "completed_medicines": completed_count,
            "manual_medicines": manual_count,
            "ocr_confirmed_medicines": ocr_count,
            "recent_medicines": rows[:5],
        }

    return execute_supabase_operation(_run)


def has_active_schedules(user_context: Dict[str, Any], medicine_id: str) -> bool:
    """Return True if the user has active/upcoming/paused schedules for medicine_id."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> bool:
        resp = (
            client.table("medication_schedules")
            .select("id")
            .eq("user_id", user_id)
            .eq("medicine_id", medicine_id)
            .in_("status", ["active", "upcoming", "paused"])
            .limit(1)
            .execute()
        )
        return bool(getattr(resp, "data", None))

    return execute_supabase_operation(_run)


def get_protected_dependencies(
    user_context: Dict[str, Any], medicine_id: str
) -> List[str]:
    """Identify protected historical tables referencing this medicine."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> List[str]:
        deps: List[str] = []
        checks = (
            ("medication_schedules", "medication_schedules"),
            ("dose_records", "dose_records"),
            ("symptom_associations", "symptom_associations"),
        )
        for table_name, label in checks:
            resp = (
                client.table(table_name)
                .select("id")
                .eq("user_id", user_id)
                .eq("medicine_id", medicine_id)
                .limit(1)
                .execute()
            )
            if getattr(resp, "data", None):
                deps.append(label)
        return deps

    return execute_supabase_operation(_run)


def find_similar_active_medicines(
    user_context: Dict[str, Any], medicine_name: str
) -> List[Dict[str, Any]]:
    """Find non-archived medicines with the same name for non-blocking warnings."""
    user_id, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)
    safe_term = _sanitize_search_term(medicine_name)
    if not safe_term:
        return []

    def _run() -> List[Dict[str, Any]]:
        resp = (
            client.table("medicines")
            .select("id, medicine_name, strength, medicine_form, status")
            .eq("user_id", user_id)
            .neq("status", "archived")
            .ilike("medicine_name", safe_term)
            .limit(5)
            .execute()
        )
        return getattr(resp, "data", None) or []

    return execute_supabase_operation(_run)
