"""Business logic for symptom drafts, longitudinal episode updates, and confirmation."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from app.middleware.error_handler import BadRequestException, NotFoundException
from app.repositories.symptom_repository import (
    create_symptom_associations,
    create_symptom_record,
    create_symptom_update,
    find_open_symptoms_for_follow_up,
    find_symptoms_by_source_message,
    get_associations_for_record_ids,
    get_symptom_associations,
    get_symptom_record_by_id,
    get_symptom_records,
    get_symptom_summary_counts,
    get_symptom_updates,
    update_symptom_record,
)
from app.schemas.symptom_schema import SymptomCreate, SymptomFilter, SymptomUpdate


def validate_symptom_uuid(symptom_id: str) -> str:
    try:
        return str(UUID(str(symptom_id).strip()))
    except (TypeError, ValueError) as exc:
        raise BadRequestException(
            message="Invalid symptom_id UUID format",
            code="VALIDATION_ERROR",
        ) from exc


def _normalize_symptom_key(name: Optional[str]) -> str:
    return " ".join(str(name or "").split()).strip().lower()


def create_manual_symptom(
    user_context: Dict[str, Any],
    payload: SymptomCreate,
) -> Dict[str, Any]:
    reported_at = (payload.reported_at or datetime.now(timezone.utc)).isoformat()
    record = create_symptom_record(
        user_context,
        {
            "symptom_name": payload.symptom_name,
            "normalized_symptom_name": _normalize_symptom_key(payload.symptom_name),
            "original_description": payload.original_description,
            "severity": payload.severity,
            "onset": payload.onset_description,
            "onset_description": payload.onset_description,
            "duration": payload.duration_description,
            "duration_description": payload.duration_description,
            "reported_at": reported_at,
            "confirmation_status": payload.confirmation_status,
            "resolution_status": payload.resolution_status,
            "notes": payload.notes,
        },
    )
    record["associations"] = []
    return record


def persist_chat_symptom_drafts_and_updates(
    user_context: Dict[str, Any],
    *,
    conversation_id: str,
    source_message_id: str,
    intent: str,
    extracted_symptoms: List[Dict[str, Any]],
    sider_result: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Create draft symptom records or update unambiguous open episodes from chat."""
    existing_for_msg = find_symptoms_by_source_message(user_context, source_message_id)
    if existing_for_msg:
        assoc_map = get_associations_for_record_ids(
            user_context, [str(r["id"]) for r in existing_for_msg]
        )
        for rec in existing_for_msg:
            rec["associations"] = assoc_map.get(str(rec["id"]), [])
        return {
            "created_or_updated": existing_for_msg,
            "ambiguous_follow_ups": [],
        }

    # Build lookup from normalized symptom input -> SIDER matching entry
    sider_by_input: Dict[str, Dict[str, Any]] = {}
    for sym_entry in (sider_result or {}).get("symptoms") or []:
        sider_by_input[_normalize_symptom_key(sym_entry.get("input"))] = sym_entry
        sider_by_input[_normalize_symptom_key(sym_entry.get("name"))] = sym_entry

    results: List[Dict[str, Any]] = []
    ambiguous_follow_ups: List[str] = []
    now_iso = datetime.now(timezone.utc).isoformat()

    for item in extracted_symptoms:
        assertion = item.get("assertion", "present")
        experiencer = item.get("experiencer", "self")
        if experiencer != "self" or assertion in {"negated", "hypothetical", "historical"}:
            continue

        raw_name = str(item.get("symptom_name") or "").strip()
        if not raw_name:
            continue
        norm_name = _normalize_symptom_key(raw_name)

        # Handle follow-up updates or symptom resolution against existing open episodes
        if intent in {"update_symptoms", "symptom_resolution"} or assertion == "resolved":
            candidates = find_open_symptoms_for_follow_up(
                user_context,
                conversation_id=conversation_id,
                normalized_name=norm_name,
            )
            if not candidates:
                candidates = find_open_symptoms_for_follow_up(
                    user_context,
                    normalized_name=norm_name,
                )
            if len(candidates) == 1:
                target = candidates[0]
                prev_vals: Dict[str, Any] = {}
                updates: Dict[str, Any] = {}

                if assertion == "resolved" or intent == "symptom_resolution":
                    prev_vals["resolution_status"] = target.get("resolution_status")
                    updates["resolution_status"] = "resolved"
                    updates["resolved_at"] = now_iso
                if item.get("severity") and item["severity"] != "unknown":
                    prev_vals["severity"] = target.get("severity")
                    updates["severity"] = item["severity"]
                if item.get("onset_description"):
                    prev_vals["onset_description"] = target.get("onset_description")
                    updates["onset_description"] = item["onset_description"]
                    updates["onset"] = item["onset_description"]
                if item.get("duration_description"):
                    prev_vals["duration_description"] = target.get("duration_description")
                    updates["duration_description"] = item["duration_description"]
                    updates["duration"] = item["duration_description"]

                if updates:
                    updated_row = update_symptom_record(
                        user_context, str(target["id"]), updates
                    )
                    if updated_row:
                        create_symptom_update(
                            user_context,
                            symptom_record_id=str(target["id"]),
                            source_message_id=source_message_id,
                            previous_values=prev_vals,
                            updated_values=updates,
                        )
                        updated_row["associations"] = get_symptom_associations(
                            user_context, str(target["id"])
                        )
                        results.append(updated_row)
                        continue
            elif len(candidates) > 1:
                ambiguous_follow_ups.append(raw_name)
                continue

        if assertion != "present":
            continue

        sider_match = sider_by_input.get(norm_name)
        record = create_symptom_record(
            user_context,
            {
                "conversation_id": conversation_id,
                "source_message_id": source_message_id,
                "symptom_name": raw_name,
                "normalized_symptom_name": norm_name,
                "original_description": item.get("original_text") or raw_name,
                "severity": item.get("severity") or "unknown",
                "onset": item.get("onset_description"),
                "onset_description": item.get("onset_description"),
                "duration": item.get("duration_description"),
                "duration_description": item.get("duration_description"),
                "reported_at": now_iso,
                "confirmation_status": "draft",
                "resolution_status": "ongoing",
            },
        )

        assoc_rows: List[Dict[str, Any]] = []
        if sider_match:
            matched_meds = sider_match.get("associated_medicines") or []
            for med in matched_meds:
                assoc_rows.append(
                    {
                        "symptom_record_id": record["id"],
                        "medicine_id": med.get("medicine_id"),
                        "drug_catalog_id": med.get("catalog_drug_id"),
                        "matched_symptom": sider_match.get("name") or raw_name,
                        "association_source": (sider_result or {}).get("source", "SIDER"),
                        "source_version": (sider_result or {}).get("dataset_version", "4.1"),
                        "medicine_name_snapshot": med.get("medicine_name") or "Unknown",
                        "frequency_evidence_snapshot": med.get("frequency_evidence") or [],
                        "dataset_source": (sider_result or {}).get("source", "SIDER"),
                        "dataset_version": (sider_result or {}).get("dataset_version", "4.1"),
                    }
                )
        saved_assocs = create_symptom_associations(user_context, assoc_rows)
        record["associations"] = saved_assocs
        results.append(record)

    return {
        "created_or_updated": results,
        "ambiguous_follow_ups": ambiguous_follow_ups,
    }


def list_user_symptoms(
    user_context: Dict[str, Any],
    filters: SymptomFilter,
) -> Dict[str, Any]:
    items, total = get_symptom_records(
        user_context,
        start_date=filters.start_date.isoformat() if filters.start_date else None,
        end_date=filters.end_date.isoformat() if filters.end_date else None,
        search=filters.search,
        severity=filters.severity,
        confirmation_status=filters.confirmation_status,
        resolution_status=filters.resolution_status,
        page=filters.page,
        limit=filters.limit,
    )
    assoc_map = get_associations_for_record_ids(
        user_context, [str(r["id"]) for r in items]
    )
    for rec in items:
        rec["associations"] = assoc_map.get(str(rec["id"]), [])

    if filters.medicine_id:
        items = [
            rec
            for rec in items
            if any(
                str(a.get("medicine_id")) == str(filters.medicine_id)
                for a in rec.get("associations", [])
            )
        ]

    return {
        "items": items,
        "pagination": {
            "page": filters.page,
            "limit": filters.limit,
            "total": total,
        },
    }


def get_user_symptom_detail(
    user_context: Dict[str, Any],
    symptom_id: str,
) -> Dict[str, Any]:
    valid_id = validate_symptom_uuid(symptom_id)
    record = get_symptom_record_by_id(user_context, valid_id)
    if not record:
        raise NotFoundException("Symptom record not found")
    record["associations"] = get_symptom_associations(user_context, valid_id)
    record["updates"] = get_symptom_updates(user_context, valid_id)
    return record


def update_user_symptom(
    user_context: Dict[str, Any],
    symptom_id: str,
    payload: SymptomUpdate,
) -> Dict[str, Any]:
    valid_id = validate_symptom_uuid(symptom_id)
    existing = get_symptom_record_by_id(user_context, valid_id)
    if not existing:
        raise NotFoundException("Symptom record not found")

    raw_updates = payload.model_dump(exclude_unset=True)
    db_updates: Dict[str, Any] = {}
    prev_vals: Dict[str, Any] = {}

    for field, val in raw_updates.items():
        prev_vals[field] = existing.get(field)
        db_updates[field] = val
        if field == "symptom_name" and val:
            db_updates["normalized_symptom_name"] = _normalize_symptom_key(val)
        elif field == "onset_description":
            db_updates["onset"] = val
        elif field == "duration_description":
            db_updates["duration"] = val
        elif field == "resolution_status" and val == "resolved":
            db_updates["resolved_at"] = datetime.now(timezone.utc).isoformat()

    if not db_updates:
        existing["associations"] = get_symptom_associations(user_context, valid_id)
        return existing

    updated = update_symptom_record(user_context, valid_id, db_updates)
    if not updated:
        raise NotFoundException("Symptom record not found")

    create_symptom_update(
        user_context,
        symptom_record_id=valid_id,
        previous_values=prev_vals,
        updated_values=raw_updates,
    )
    updated["associations"] = get_symptom_associations(user_context, valid_id)
    return updated


def confirm_user_symptom(user_context: Dict[str, Any], symptom_id: str) -> Dict[str, Any]:
    valid_id = validate_symptom_uuid(symptom_id)
    existing = get_symptom_record_by_id(user_context, valid_id)
    if not existing:
        raise NotFoundException("Symptom record not found")
    updated = update_symptom_record(
        user_context, valid_id, {"confirmation_status": "confirmed"}
    )
    if not updated:
        raise NotFoundException("Symptom record not found")
    create_symptom_update(
        user_context,
        symptom_record_id=valid_id,
        previous_values={"confirmation_status": existing.get("confirmation_status")},
        updated_values={"confirmation_status": "confirmed"},
    )
    updated["associations"] = get_symptom_associations(user_context, valid_id)
    return updated


def discard_user_symptom(user_context: Dict[str, Any], symptom_id: str) -> Dict[str, Any]:
    valid_id = validate_symptom_uuid(symptom_id)
    existing = get_symptom_record_by_id(user_context, valid_id)
    if not existing:
        raise NotFoundException("Symptom record not found")
    updated = update_symptom_record(
        user_context, valid_id, {"confirmation_status": "discarded"}
    )
    if not updated:
        raise NotFoundException("Symptom record not found")
    create_symptom_update(
        user_context,
        symptom_record_id=valid_id,
        previous_values={"confirmation_status": existing.get("confirmation_status")},
        updated_values={"confirmation_status": "discarded"},
    )
    return updated


def resolve_user_symptom(
    user_context: Dict[str, Any],
    symptom_id: str,
    *,
    resolution_status: str = "resolved",
    notes: Optional[str] = None,
) -> Dict[str, Any]:
    valid_id = validate_symptom_uuid(symptom_id)
    existing = get_symptom_record_by_id(user_context, valid_id)
    if not existing:
        raise NotFoundException("Symptom record not found")
    updates: Dict[str, Any] = {"resolution_status": resolution_status}
    if resolution_status == "resolved":
        updates["resolved_at"] = datetime.now(timezone.utc).isoformat()
    if notes is not None:
        updates["notes"] = notes
    updated = update_symptom_record(user_context, valid_id, updates)
    if not updated:
        raise NotFoundException("Symptom record not found")
    create_symptom_update(
        user_context,
        symptom_record_id=valid_id,
        previous_values={"resolution_status": existing.get("resolution_status")},
        updated_values=updates,
    )
    updated["associations"] = get_symptom_associations(user_context, valid_id)
    return updated


def get_user_symptom_summary(user_context: Dict[str, Any]) -> Dict[str, int]:
    return get_symptom_summary_counts(user_context)


def list_symptom_associations(user_context: Dict[str, Any], symptom_id: str) -> List[Dict[str, Any]]:
    valid_id = validate_symptom_uuid(symptom_id)
    existing = get_symptom_record_by_id(user_context, valid_id)
    if not existing:
        raise NotFoundException("Symptom record not found")
    return get_symptom_associations(user_context, valid_id)


def list_symptom_updates(user_context: Dict[str, Any], symptom_id: str) -> List[Dict[str, Any]]:
    valid_id = validate_symptom_uuid(symptom_id)
    existing = get_symptom_record_by_id(user_context, valid_id)
    if not existing:
        raise NotFoundException("Symptom record not found")
    return get_symptom_updates(user_context, valid_id)
