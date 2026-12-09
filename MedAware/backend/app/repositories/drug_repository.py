"""User-scoped read-only repository for shared SIDER catalog, aliases, and associations."""

import math
from typing import Any, Dict, List, Optional, Tuple

from app.middleware.error_handler import UnauthorizedException
from app.services.supabase_service import (
    create_user_supabase_client,
    execute_supabase_operation,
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


def _safe_ilike_term(raw: str) -> str:
    return str(raw or "").strip().replace("%", "").replace("_", "")


def search_drugs(
    user_context: Dict[str, Any],
    query: str,
    *,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[Dict[str, Any]], int]:
    """Search drug_catalog by name or verified drug_aliases."""
    _, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)
    term = _safe_ilike_term(query).lower()
    safe_page = max(1, int(page))
    safe_limit = max(1, min(int(limit), 50))
    offset = (safe_page - 1) * safe_limit
    end_idx = offset + safe_limit - 1

    def _run() -> Tuple[List[Dict[str, Any]], int]:
        if not term:
            resp = (
                client.table("drug_catalog")
                .select("id, stitch_flat_id, drug_name, generic_name, normalized_name, source, dataset_version", count="exact")
                .order("normalized_name", desc=False)
                .range(offset, end_idx)
                .execute()
            )
            rows = getattr(resp, "data", None) or []
            total = getattr(resp, "count", None)
            return rows, int(total if total is not None else len(rows))

        alias_resp = (
            client.table("drug_aliases")
            .select("drug_id, alias_name")
            .eq("verification_status", "verified")
            .ilike("normalized_alias", f"%{term}%")
            .limit(30)
            .execute()
        )
        alias_rows = getattr(alias_resp, "data", None) or []
        alias_drug_ids = list({str(r["drug_id"]) for r in alias_rows if r.get("drug_id")})

        q_builder = client.table("drug_catalog").select(
            "id, stitch_flat_id, drug_name, generic_name, normalized_name, source, dataset_version",
            count="exact",
        )
        if alias_drug_ids:
            id_csv = ",".join(alias_drug_ids)
            q_builder = q_builder.or_(
                f"normalized_name.ilike.%{term}%,id.in.({id_csv})"
            )
        else:
            q_builder = q_builder.ilike("normalized_name", f"%{term}%")

        resp = (
            q_builder.order("normalized_name", desc=False)
            .range(offset, end_idx)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        total = getattr(resp, "count", None)
        return rows, int(total if total is not None else len(rows))

    return execute_supabase_operation(_run)


def get_drug_by_id(
    user_context: Dict[str, Any], drug_id: str
) -> Optional[Dict[str, Any]]:
    """Fetch a single SIDER drug_catalog entry with its verified aliases."""
    _, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        resp = (
            client.table("drug_catalog")
            .select("id, stitch_flat_id, drug_name, generic_name, normalized_name, source, dataset_version, created_at")
            .eq("id", drug_id)
            .maybe_single()
            .execute()
        )
        row = getattr(resp, "data", None)
        if not row:
            return None
        alias_resp = (
            client.table("drug_aliases")
            .select("id, alias_name, alias_type, verification_status, source")
            .eq("drug_id", drug_id)
            .eq("verification_status", "verified")
            .execute()
        )
        row["aliases"] = getattr(alias_resp, "data", None) or []
        return row

    return execute_supabase_operation(_run)


def get_drug_side_effects(
    user_context: Dict[str, Any],
    drug_id: str,
    *,
    search: Optional[str] = None,
    page: int = 1,
    limit: int = 20,
) -> Dict[str, Any]:
    """Retrieve paginated documented side effects & non-placebo frequency evidence for a drug."""
    _, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)
    safe_page = max(1, int(page))
    safe_limit = max(1, min(int(limit), 100))
    offset = (safe_page - 1) * safe_limit
    end_idx = offset + safe_limit - 1
    term = _safe_ilike_term(search or "").lower()

    def _run() -> Dict[str, Any]:
        query = (
            client.table("drug_side_effects")
            .select(
                "id, drug_id, side_effect_id, side_effect_name, normalized_side_effect, "
                "stitch_stereo_id, label_umls_id, source, dataset_version",
                count="exact",
            )
            .eq("drug_id", drug_id)
        )
        if term:
            query = query.ilike("normalized_side_effect", f"%{term}%")

        resp = (
            query.order("normalized_side_effect", desc=False)
            .order("id", desc=False)
            .range(offset, end_idx)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        total = int(getattr(resp, "count", None) or len(rows))
        assoc_ids = [str(r["id"]) for r in rows]

        freq_map: Dict[str, List[Dict[str, Any]]] = {}
        if assoc_ids:
            freq_resp = (
                client.table("drug_side_effect_frequencies")
                .select(
                    "id, association_id, original_frequency, lower_bound, upper_bound, "
                    "normalized_category, placebo_status, source, dataset_version"
                )
                .in_("association_id", assoc_ids)
                .eq("placebo_status", "non_placebo")
                .execute()
            )
            for f in getattr(freq_resp, "data", None) or []:
                aid = str(f["association_id"])
                lo = float(f["lower_bound"]) if f.get("lower_bound") is not None else None
                hi = float(f["upper_bound"]) if f.get("upper_bound") is not None else None
                freq_map.setdefault(aid, []).append(
                    {
                        "original_frequency": f.get("original_frequency"),
                        "lower_percentage": round(lo * 100.0, 4) if lo is not None else None,
                        "upper_percentage": round(hi * 100.0, 4) if hi is not None else None,
                        "category": f.get("normalized_category"),
                    }
                )

        items = []
        for r in rows:
            ev = freq_map.get(str(r["id"]), [])
            items.append(
                {
                    "association_id": r["id"],
                    "side_effect_id": r.get("side_effect_id"),
                    "side_effect_name": r["side_effect_name"],
                    "stitch_stereo_id": r.get("stitch_stereo_id"),
                    "frequency_available": len(ev) > 0,
                    "frequency_evidence": ev,
                    "source": r.get("source", "SIDER"),
                    "dataset_version": r.get("dataset_version", "4.1"),
                }
            )

        return {
            "items": items,
            "page": safe_page,
            "limit": safe_limit,
            "total": total,
            "total_pages": math.ceil(total / safe_limit) if total > 0 else 0,
        }

    return execute_supabase_operation(_run)


def find_exact_drugs_by_name(
    user_context: Dict[str, Any], normalized_name: str
) -> List[Dict[str, Any]]:
    """Return exact normalized_name matches in drug_catalog."""
    _, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> List[Dict[str, Any]]:
        resp = (
            client.table("drug_catalog")
            .select("id, stitch_flat_id, drug_name, generic_name, normalized_name, source, dataset_version")
            .eq("normalized_name", normalized_name)
            .execute()
        )
        return getattr(resp, "data", None) or []

    return execute_supabase_operation(_run)


def find_verified_drug_aliases(
    user_context: Dict[str, Any], normalized_alias: str
) -> List[Dict[str, Any]]:
    """Return verified drug_aliases entries joined with drug_catalog."""
    _, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> List[Dict[str, Any]]:
        resp = (
            client.table("drug_aliases")
            .select(
                "id, drug_id, alias_name, normalized_alias, alias_type, verification_status, "
                "drug_catalog(id, stitch_flat_id, drug_name, generic_name, normalized_name, source, dataset_version)"
            )
            .eq("normalized_alias", normalized_alias)
            .eq("verification_status", "verified")
            .execute()
        )
        return getattr(resp, "data", None) or []

    return execute_supabase_operation(_run)


def search_side_effects(
    user_context: Dict[str, Any],
    query: str,
    *,
    page: int = 1,
    limit: int = 20,
) -> Tuple[List[Dict[str, Any]], int]:
    """Search side_effect_catalog by preferred term or verified aliases."""
    _, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)
    term = _safe_ilike_term(query).lower()
    safe_page = max(1, int(page))
    safe_limit = max(1, min(int(limit), 50))
    offset = (safe_page - 1) * safe_limit
    end_idx = offset + safe_limit - 1

    def _run() -> Tuple[List[Dict[str, Any]], int]:
        if not term:
            resp = (
                client.table("side_effect_catalog")
                .select("id, meddra_umls_id, side_effect_name, normalized_name, meddra_concept_type, source, dataset_version", count="exact")
                .order("normalized_name", desc=False)
                .range(offset, end_idx)
                .execute()
            )
            rows = getattr(resp, "data", None) or []
            total = getattr(resp, "count", None)
            return rows, int(total if total is not None else len(rows))

        alias_resp = (
            client.table("side_effect_aliases")
            .select("side_effect_id")
            .eq("verification_status", "verified")
            .ilike("normalized_alias", f"%{term}%")
            .limit(30)
            .execute()
        )
        alias_ids = list({str(r["side_effect_id"]) for r in (getattr(alias_resp, "data", None) or [])})
        q_builder = client.table("side_effect_catalog").select(
            "id, meddra_umls_id, side_effect_name, normalized_name, meddra_concept_type, source, dataset_version",
            count="exact",
        )
        if alias_ids:
            id_csv = ",".join(alias_ids)
            q_builder = q_builder.or_(f"normalized_name.ilike.%{term}%,id.in.({id_csv})")
        else:
            q_builder = q_builder.ilike("normalized_name", f"%{term}%")

        resp = q_builder.order("normalized_name", desc=False).range(offset, end_idx).execute()
        rows = getattr(resp, "data", None) or []
        total = getattr(resp, "count", None)
        return rows, int(total if total is not None else len(rows))

    return execute_supabase_operation(_run)


def get_side_effect_by_id(
    user_context: Dict[str, Any], side_effect_id: str
) -> Optional[Dict[str, Any]]:
    """Fetch a single side_effect_catalog entry with verified aliases."""
    _, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Optional[Dict[str, Any]]:
        resp = (
            client.table("side_effect_catalog")
            .select("id, meddra_umls_id, side_effect_name, normalized_name, meddra_concept_type, source, dataset_version")
            .eq("id", side_effect_id)
            .maybe_single()
            .execute()
        )
        row = getattr(resp, "data", None)
        if not row:
            return None
        alias_resp = (
            client.table("side_effect_aliases")
            .select("id, alias_name, verification_status, source")
            .eq("side_effect_id", side_effect_id)
            .eq("verification_status", "verified")
            .execute()
        )
        row["aliases"] = getattr(alias_resp, "data", None) or []
        return row

    return execute_supabase_operation(_run)


def find_exact_side_effects(
    user_context: Dict[str, Any], normalized_name: str
) -> List[Dict[str, Any]]:
    _, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> List[Dict[str, Any]]:
        resp = (
            client.table("side_effect_catalog")
            .select("id, meddra_umls_id, side_effect_name, normalized_name, meddra_concept_type, source, dataset_version")
            .eq("normalized_name", normalized_name)
            .execute()
        )
        return getattr(resp, "data", None) or []

    return execute_supabase_operation(_run)


def find_verified_side_effect_aliases(
    user_context: Dict[str, Any], normalized_alias: str
) -> List[Dict[str, Any]]:
    _, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> List[Dict[str, Any]]:
        resp = (
            client.table("side_effect_aliases")
            .select(
                "id, side_effect_id, alias_name, normalized_alias, verification_status, "
                "side_effect_catalog(id, meddra_umls_id, side_effect_name, normalized_name, meddra_concept_type, source, dataset_version)"
            )
            .eq("normalized_alias", normalized_alias)
            .eq("verification_status", "verified")
            .execute()
        )
        return getattr(resp, "data", None) or []

    return execute_supabase_operation(_run)


def get_associations_for_drugs_and_concepts(
    user_context: Dict[str, Any],
    drug_ids: List[str],
    side_effect_ids: List[str],
) -> List[Dict[str, Any]]:
    """Query SIDER associations and non-placebo frequency evidence for (drug_ids x side_effect_ids)."""
    if not drug_ids or not side_effect_ids:
        return []
    _, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> List[Dict[str, Any]]:
        resp = (
            client.table("drug_side_effects")
            .select(
                "id, drug_id, side_effect_id, side_effect_name, stitch_stereo_id, source, dataset_version"
            )
            .in_("drug_id", drug_ids)
            .in_("side_effect_id", side_effect_ids)
            .execute()
        )
        rows = getattr(resp, "data", None) or []
        assoc_ids = [str(r["id"]) for r in rows]
        freq_map: Dict[str, List[Dict[str, Any]]] = {}
        if assoc_ids:
            f_resp = (
                client.table("drug_side_effect_frequencies")
                .select("association_id, original_frequency, lower_bound, upper_bound, normalized_category, placebo_status")
                .in_("association_id", assoc_ids)
                .eq("placebo_status", "non_placebo")
                .execute()
            )
            for f in getattr(f_resp, "data", None) or []:
                lo = float(f["lower_bound"]) if f.get("lower_bound") is not None else None
                hi = float(f["upper_bound"]) if f.get("upper_bound") is not None else None
                freq_map.setdefault(str(f["association_id"]), []).append(
                    {
                        "original_frequency": f.get("original_frequency"),
                        "lower_percentage": round(lo * 100.0, 4) if lo is not None else None,
                        "upper_percentage": round(hi * 100.0, 4) if hi is not None else None,
                        "category": f.get("normalized_category"),
                    }
                )
        for r in rows:
            ev = freq_map.get(str(r["id"]), [])
            r["frequency_available"] = len(ev) > 0
            r["frequency_evidence"] = ev
        return rows

    return execute_supabase_operation(_run)


def get_latest_dataset_info(user_context: Dict[str, Any]) -> Dict[str, Any]:
    """Return latest SIDER dataset_imports metadata and catalog counts."""
    _, access_token = _unpack_user_context(user_context)
    client = create_user_supabase_client(access_token)

    def _run() -> Dict[str, Any]:
        imp_resp = (
            client.table("dataset_imports")
            .select("dataset_name, dataset_version, source_url, import_status, imported_records, imported_at")
            .order("imported_at", desc=True)
            .limit(1)
            .execute()
        )
        latest = (getattr(imp_resp, "data", None) or [None])[0]
        drug_count = getattr(
            client.table("drug_catalog").select("id", count="exact").limit(1).execute(),
            "count",
            0,
        ) or 0
        se_count = getattr(
            client.table("side_effect_catalog").select("id", count="exact").limit(1).execute(),
            "count",
            0,
        ) or 0
        assoc_count = getattr(
            client.table("drug_side_effects").select("id", count="exact").limit(1).execute(),
            "count",
            0,
        ) or 0
        return {
            "source": "SIDER",
            "dataset_version": latest["dataset_version"] if latest else "4.1",
            "source_url": latest["source_url"] if latest else "https://sideeffects.embl.de/download/",
            "import_status": latest["import_status"] if latest else "not_imported",
            "imported_at": latest["imported_at"] if latest else None,
            "counts": {
                "drugs": int(drug_count),
                "side_effects": int(se_count),
                "associations": int(assoc_count),
            },
            "limitations": (
                "SIDER 4.1 is a historical reference dataset extracted from drug package inserts. "
                "It may not include newer medicines, all regional commercial brands, or every possible side effect."
            ),
        }

    return execute_supabase_operation(_run)
