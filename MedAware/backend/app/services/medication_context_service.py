"""Authenticated user medication context retrieval for AI chatbot grounding."""

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from app.repositories.dose_repository import get_dose_history
from app.repositories.drug_repository import get_drug_by_id
from app.repositories.medicine_repository import get_medicines
from app.repositories.schedule_repository import get_schedules
from app.schemas.dose_schema import DoseHistoryFilter
from app.schemas.medicine_schema import MedicineFilter
from app.schemas.schedule_schema import ScheduleFilter


def get_user_medication_context(
    user_context: Dict[str, Any],
    *,
    include_archived: bool = False,
    include_schedules_and_doses: bool = True,
) -> Dict[str, Any]:
    """Retrieve minimized, verified medication context for the authenticated user.

    Never assumes scheduled doses were consumed; distinguishes active prescribed
    medicines from recorded taken, missed, skipped, or archived records.
    Never sends PII (email, phone, user_id) to external AI providers.
    """
    active_meds, _ = get_medicines(
        user_context,
        MedicineFilter(status="active", page=1, limit=100),
    )

    archived_meds: List[Dict[str, Any]] = []
    if include_archived:
        archived_meds, _ = get_medicines(
            user_context,
            MedicineFilter(status="archived", page=1, limit=50),
        )

    catalog_cache: Dict[str, Optional[Dict[str, Any]]] = {}

    def _summarize_medicine(med: Dict[str, Any]) -> Dict[str, Any]:
        catalog_id = med.get("catalog_drug_id")
        mapping_status = med.get("catalog_mapping_status") or "unmapped"
        confirmed_catalog = None
        if catalog_id and mapping_status == "confirmed":
            key = str(catalog_id)
            if key not in catalog_cache:
                catalog_cache[key] = get_drug_by_id(user_context, key)
            confirmed_catalog = catalog_cache[key]

        return {
            "medicine_id": str(med["id"]),
            "medicine_name": med.get("medicine_name"),
            "confirmed_generic_name": (
                confirmed_catalog.get("drug_name")
                if confirmed_catalog
                else med.get("generic_name")
            ),
            "strength": med.get("strength"),
            "medicine_form": med.get("medicine_form"),
            "status": med.get("status", "active"),
            "catalog_drug_id": str(catalog_id) if confirmed_catalog else None,
            "catalog_mapping_status": (
                "confirmed" if confirmed_catalog else mapping_status
            ),
            "start_date": med.get("start_date"),
            "end_date": med.get("end_date"),
        }

    summarized_active = [_summarize_medicine(m) for m in active_meds]
    summarized_archived = [_summarize_medicine(m) for m in archived_meds]
    unresolved_medicines = [
        {
            "medicine_id": m["medicine_id"],
            "medicine_name": m["medicine_name"],
            "catalog_mapping_status": m["catalog_mapping_status"],
        }
        for m in summarized_active
        if not m["catalog_drug_id"]
    ]

    schedule_summary: List[Dict[str, Any]] = []
    recent_dose_counts = {
        "taken": 0,
        "missed": 0,
        "skipped": 0,
        "pending": 0,
        "upcoming": 0,
    }

    if include_schedules_and_doses:
        try:
            schedules, _ = get_schedules(
                user_context,
                ScheduleFilter(status="active", page=1, limit=50),
            )
            for sched in schedules:
                schedule_summary.append(
                    {
                        "medicine_id": str(sched.get("medicine_id")),
                        "status": sched.get("status"),
                        "timezone": sched.get("timezone"),
                        "timings": [
                            t.get("medication_time")
                            for t in (sched.get("schedule_times") or [])
                            if t.get("medication_time")
                        ],
                    }
                )
        except Exception:
            schedule_summary = []

        try:
            now_utc = datetime.now(timezone.utc)
            seven_days_ago = (now_utc - timedelta(days=7)).date()
            doses, _ = get_dose_history(
                user_context,
                DoseHistoryFilter(
                    start_date=seven_days_ago,
                    end_date=now_utc.date(),
                    page=1,
                    limit=100,
                ),
            )
            for dose in doses:
                st = str(dose.get("status") or "").lower()
                if st in recent_dose_counts:
                    recent_dose_counts[st] += 1
        except Exception:
            pass

    return {
        "active_medicines": summarized_active,
        "archived_medicines": summarized_archived,
        "unresolved_medicines": unresolved_medicines,
        "active_schedules": schedule_summary,
        "recent_7_day_dose_counts": recent_dose_counts,
    }
