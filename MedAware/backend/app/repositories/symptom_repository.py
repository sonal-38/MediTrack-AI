"""User-scoped Supabase repository for symptom records, associations, and audit updates."""

from typing import Any, Dict, List, Optional, Tuple

from postgrest.exceptions import APIError

from app.middleware.error_handler import ServiceUnavailableException
from app.services.supabase_service import (
    SupabaseUnavailableError,
    create_user_supabase_client,
)

SYMPTOM_COLUMNS = (
    "id, user_id, conversation_id, source_message_id, symptom_name, "
    "normalized_symptom_name, side_effect_id, original_description, summary, "
    "severity, onset, onset_at, onset_description, duration, duration_description, "
    "reported_at, confirmation_status, resolution_status, resolved_at, notes, "
    "created_at, updated_at"
)

ASSOCIATION_COLUMNS = (
    "id, user_id, symptom_record_id, medicine_id, drug_catalog_id, association_id, "
    "matched_symptom, association_source, source_version, medicine_name_snapshot, "
    "frequency_evidence_snapshot, dataset_source, dataset_version, matched_at, created_at"
)

UPDATE_COLUMNS = (
    "id, user_id, symptom_record_id, source_message_id, "
    "previous_values, updated_values, created_at"
)


def _client(user_context: Dict[str, Any]):
    try:
        return create_user_supabase_client(user_context["access_token"])
    except SupabaseUnavailableError as exc:
        raise ServiceUnavailableException(
            message="Database service is temporarily unavailable.",
            code="DATABASE_UNAVAILABLE",
        ) from exc


def _raise_db_error(exc: Exception) -> None:
    raise ServiceUnavailableException(
        message="Unable to complete symptom database operation.",
        code="DATABASE_ERROR",
    ) from exc


def create_symptom_record(
    user_context: Dict[str, Any],
    data: Dict[str, Any],
) -> Dict[str, Any]:
    client = _client(user_context)
    payload = {
        **data,
        "user_id": user_context["user_id"],
    }
    try:
        resp = client.table("symptom_records").insert(payload).execute()
        rows = resp.data or []
        if not rows:
            raise ServiceUnavailableException(
                message="Symptom record could not be created.",
                code="DATABASE_ERROR",
            )
        return rows[0]
    except ServiceUnavailableException:
        raise
    except APIError as exc:
        _raise_db_error(exc)


def get_symptom_records(
    user_context: Dict[str, Any],
    *,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    search: Optional[str] = None,
    severity: Optional[str] = None,
    confirmation_status: Optional[str] = None,
    resolution_status: Optional[str] = None,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[Dict[str, Any]], int]:
    client = _client(user_context)
    start = (page - 1) * limit
    end = start + limit - 1
    try:
        query = (
            client.table("symptom_records")
            .select(SYMPTOM_COLUMNS, count="exact")
            .eq("user_id", user_context["user_id"])
        )
        if start_date:
            query = query.gte("reported_at", f"{start_date}T00:00:00+00:00")
        if end_date:
            query = query.lte("reported_at", f"{end_date}T23:59:59+00:00")
        if search and search.strip():
            query = query.ilike("symptom_name", f"%{search.strip()}%")
        if severity:
            query = query.eq("severity", severity)
        if confirmation_status:
            query = query.eq("confirmation_status", confirmation_status)
        if resolution_status:
            query = query.eq("resolution_status", resolution_status)

        resp = (
            query.order("reported_at", desc=True)
            .order("id", desc=True)
            .range(start, end)
            .execute()
        )
        return list(resp.data or []), int(resp.count or 0)
    except APIError as exc:
        _raise_db_error(exc)


def get_symptom_record_by_id(
    user_context: Dict[str, Any],
    symptom_id: str,
) -> Optional[Dict[str, Any]]:
    client = _client(user_context)
    try:
        resp = (
            client.table("symptom_records")
            .select(SYMPTOM_COLUMNS)
            .eq("id", symptom_id)
            .eq("user_id", user_context["user_id"])
            .limit(1)
            .execute()
        )
        rows = resp.data or []
        return rows[0] if rows else None
    except APIError as exc:
        _raise_db_error(exc)


def update_symptom_record(
    user_context: Dict[str, Any],
    symptom_id: str,
    data: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    client = _client(user_context)
    try:
        resp = (
            client.table("symptom_records")
            .update(data)
            .eq("id", symptom_id)
            .eq("user_id", user_context["user_id"])
            .execute()
        )
        rows = resp.data or []
        return rows[0] if rows else None
    except APIError as exc:
        _raise_db_error(exc)


def find_symptoms_by_source_message(
    user_context: Dict[str, Any],
    source_message_id: str,
) -> List[Dict[str, Any]]:
    client = _client(user_context)
    try:
        resp = (
            client.table("symptom_records")
            .select(SYMPTOM_COLUMNS)
            .eq("user_id", user_context["user_id"])
            .eq("source_message_id", source_message_id)
            .execute()
        )
        return list(resp.data or [])
    except APIError as exc:
        _raise_db_error(exc)


def find_open_symptoms_for_follow_up(
    user_context: Dict[str, Any],
    *,
    conversation_id: Optional[str] = None,
    normalized_name: Optional[str] = None,
) -> List[Dict[str, Any]]:
    client = _client(user_context)
    try:
        query = (
            client.table("symptom_records")
            .select(SYMPTOM_COLUMNS)
            .eq("user_id", user_context["user_id"])
            .in_("confirmation_status", ["draft", "confirmed"])
            .in_("resolution_status", ["ongoing", "improving", "unknown"])
        )
        if conversation_id:
            query = query.eq("conversation_id", conversation_id)
        if normalized_name:
            query = query.eq("normalized_symptom_name", normalized_name)
        resp = query.order("reported_at", desc=True).limit(10).execute()
        return list(resp.data or [])
    except APIError as exc:
        _raise_db_error(exc)


def create_symptom_associations(
    user_context: Dict[str, Any],
    rows: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    if not rows:
        return []
    client = _client(user_context)
    payloads = [{**r, "user_id": user_context["user_id"]} for r in rows]
    try:
        resp = client.table("symptom_associations").insert(payloads).execute()
        return list(resp.data or [])
    except APIError as exc:
        _raise_db_error(exc)


def get_symptom_associations(
    user_context: Dict[str, Any],
    symptom_record_id: str,
) -> List[Dict[str, Any]]:
    client = _client(user_context)
    try:
        resp = (
            client.table("symptom_associations")
            .select(ASSOCIATION_COLUMNS)
            .eq("user_id", user_context["user_id"])
            .eq("symptom_record_id", symptom_record_id)
            .order("created_at", desc=False)
            .execute()
        )
        return list(resp.data or [])
    except APIError as exc:
        _raise_db_error(exc)


def get_associations_for_record_ids(
    user_context: Dict[str, Any],
    symptom_record_ids: List[str],
) -> Dict[str, List[Dict[str, Any]]]:
    if not symptom_record_ids:
        return {}
    client = _client(user_context)
    try:
        resp = (
            client.table("symptom_associations")
            .select(ASSOCIATION_COLUMNS)
            .eq("user_id", user_context["user_id"])
            .in_("symptom_record_id", symptom_record_ids)
            .execute()
        )
        grouped: Dict[str, List[Dict[str, Any]]] = {}
        for row in resp.data or []:
            grouped.setdefault(str(row["symptom_record_id"]), []).append(row)
        return grouped
    except APIError as exc:
        _raise_db_error(exc)


def create_symptom_update(
    user_context: Dict[str, Any],
    *,
    symptom_record_id: str,
    previous_values: Dict[str, Any],
    updated_values: Dict[str, Any],
    source_message_id: Optional[str] = None,
) -> Dict[str, Any]:
    client = _client(user_context)
    try:
        resp = (
            client.table("symptom_updates")
            .insert(
                {
                    "user_id": user_context["user_id"],
                    "symptom_record_id": symptom_record_id,
                    "source_message_id": source_message_id,
                    "previous_values": previous_values,
                    "updated_values": updated_values,
                }
            )
            .execute()
        )
        rows = resp.data or []
        return rows[0] if rows else {}
    except APIError as exc:
        _raise_db_error(exc)


def get_symptom_updates(
    user_context: Dict[str, Any],
    symptom_record_id: str,
) -> List[Dict[str, Any]]:
    client = _client(user_context)
    try:
        resp = (
            client.table("symptom_updates")
            .select(UPDATE_COLUMNS)
            .eq("user_id", user_context["user_id"])
            .eq("symptom_record_id", symptom_record_id)
            .order("created_at", desc=True)
            .execute()
        )
        return list(resp.data or [])
    except APIError as exc:
        _raise_db_error(exc)


def get_symptom_summary_counts(user_context: Dict[str, Any]) -> Dict[str, int]:
    client = _client(user_context)
    try:
        resp = (
            client.table("symptom_records")
            .select("confirmation_status, resolution_status")
            .eq("user_id", user_context["user_id"])
            .execute()
        )
        rows = resp.data or []
        confirmed = [r for r in rows if r.get("confirmation_status") == "confirmed"]
        drafts = [r for r in rows if r.get("confirmation_status") == "draft"]
        ongoing = [
            r
            for r in confirmed
            if r.get("resolution_status") in {"ongoing", "improving", "unknown"}
        ]
        resolved = [r for r in confirmed if r.get("resolution_status") == "resolved"]
        return {
            "confirmed_total": len(confirmed),
            "ongoing_count": len(ongoing),
            "resolved_count": len(resolved),
            "draft_count": len(drafts),
        }
    except APIError as exc:
        _raise_db_error(exc)
