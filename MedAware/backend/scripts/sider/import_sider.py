"""Idempotent batch ingestion of preprocessed SIDER 4.1 data into Supabase."""

import argparse
import json
from pathlib import Path
import time
from typing import Any, Callable, Dict, List, Optional, Tuple, TypeVar

import pandas as pd

from app import create_app
from app.services.supabase_service import create_service_role_supabase_client

T = TypeVar("T")

BACKEND_DIR = Path(__file__).resolve().parents[2]
DEFAULT_PROCESSED_DIR = BACKEND_DIR / "data" / "processed"
DEFAULT_REPORTS_DIR = BACKEND_DIR / "data" / "reports"
SIDER_SOURCE_URL = "https://sideeffects.embl.de/download/"

# Curated verified synonyms mapped only to exact matching SIDER catalog concepts
CURATED_DRUG_ALIASES = [
    ("acetaminophen", "Paracetamol", "generic"),
    ("paracetamol", "Acetaminophen", "generic"),
    ("acetaminophen", "Dolo 650", "brand"),
    ("acetaminophen", "Crocin", "brand"),
    ("acetaminophen", "Calpol", "brand"),
    ("acetylsalicylic acid", "Aspirin", "generic"),
    ("aspirin", "Acetylsalicylic acid", "generic"),
    ("ibuprofen", "Brufen", "brand"),
    ("metformin", "Glycomet", "brand"),
    ("atorvastatin", "Atorva", "brand"),
    ("pantoprazole", "Pan 40", "brand"),
    ("omeprazole", "Omez", "brand"),
]

CURATED_SIDE_EFFECT_ALIASES = [
    ("headache", "Head pain"),
    ("headache", "Throbbing head"),
    ("dizziness", "Feeling dizzy"),
    ("dizziness", "Lightheadedness"),
    ("nausea", "Feeling sick to my stomach"),
    ("nausea", "Queasiness"),
    ("diarrhoea", "Loose motions"),
    ("diarrhoea", "Diarrhea"),
    ("diarrhoea", "Watery stools"),
    ("abdominal pain", "Stomach ache"),
    ("abdominal pain", "Stomach pain"),
    ("fatigue", "Extreme tiredness"),
    ("pyrexia", "Fever"),
    ("vomiting", "Throwing up"),
    ("rash", "Skin rash"),
]


def _with_retry(operation: Callable[[], T], *, max_retries: int = 3) -> T:
    last_exc: Optional[Exception] = None
    for attempt in range(max_retries + 1):
        try:
            return operation()
        except Exception as exc:
            last_exc = exc
            if attempt >= max_retries:
                raise
            time.sleep(min(4.0, 0.5 * (2**attempt)))
    raise last_exc  # pragma: no cover


def _chunked(records: List[Dict[str, Any]], batch_size: int) -> List[List[Dict[str, Any]]]:
    size = max(1, int(batch_size))
    return [records[i : i + size] for i in range(0, len(records), size)]


def _upsert_batches(
    client: Any,
    table_name: str,
    records: List[Dict[str, Any]],
    *,
    batch_size: int,
    on_conflict: Optional[str] = None,
    label: str = "",
) -> int:
    """Upsert or insert records in bounded batches with retry handling."""
    total = len(records)
    inserted = 0
    for idx, batch in enumerate(_chunked(records, batch_size), start=1):
        def _run(b=batch) -> None:
            tbl = client.table(table_name)
            if on_conflict:
                tbl.upsert(b, on_conflict=on_conflict).execute()
            else:
                tbl.insert(b).execute()

        _with_retry(_run)
        inserted += len(batch)
        if idx % 10 == 0 or inserted == total:
            print(f"  [{label or table_name}] {inserted}/{total}")
    return inserted


def _fetch_all_rows(client: Any, table_name: str, columns: str, page_size: int = 1000) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    offset = 0
    while True:
        def _run(start=offset) -> List[Dict[str, Any]]:
            resp = (
                client.table(table_name)
                .select(columns)
                .range(start, start + page_size - 1)
                .execute()
            )
            return getattr(resp, "data", None) or []

        batch = _with_retry(_run)
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows


def run_sider_import(
    *,
    processed_dir: Path = DEFAULT_PROCESSED_DIR,
    reports_dir: Path = DEFAULT_REPORTS_DIR,
    batch_size: int = 500,
) -> Dict[str, Any]:
    """Ingest preprocessed SIDER CSVs in dependency order using the backend service key."""
    started = time.monotonic()
    summary_path = reports_dir / "sider_preprocessing_summary.json"
    checksums: Dict[str, str] = {}
    if summary_path.exists():
        checksums = json.loads(summary_path.read_text(encoding="utf-8")).get("checksums_sha256", {})

    drugs_df = pd.read_csv(processed_dir / "drug_catalog.csv", dtype=str, keep_default_na=False)
    se_cat_df = pd.read_csv(processed_dir / "side_effect_catalog.csv", dtype=str, keep_default_na=False)
    assoc_df = pd.read_csv(processed_dir / "drug_side_effects.csv", dtype=str, keep_default_na=False)
    freq_df = pd.read_csv(processed_dir / "drug_side_effect_frequencies.csv", dtype=str, keep_default_na=False)

    app = create_app()
    with app.app_context():
        client = create_service_role_supabase_client()

        import_row = client.table("dataset_imports").insert(
            {
                "dataset_name": "SIDER",
                "dataset_version": "4.1",
                "source_url": SIDER_SOURCE_URL,
                "file_checksums": checksums,
                "import_status": "in_progress",
                "imported_records": {},
            }
        ).execute().data[0]
        import_id = import_row["id"]

        try:
            # 1. Drug catalog
            drug_records = [
                {
                    "stitch_flat_id": row["stitch_flat_id"],
                    "external_identifier": row["stitch_flat_id"],
                    "drug_name": row["drug_name"],
                    "generic_name": row["drug_name"],
                    "normalized_name": row["normalized_name"],
                    "source": "SIDER",
                    "source_version": "4.1",
                    "dataset_version": "4.1",
                }
                for row in drugs_df.to_dict(orient="records")
            ]
            # Deduplicate normalized_name collision defensively
            seen_norm: set[str] = set()
            dedup_drugs: List[Dict[str, Any]] = []
            for rec in drug_records:
                key = rec["normalized_name"]
                if key not in seen_norm:
                    seen_norm.add(key)
                    dedup_drugs.append(rec)

            _upsert_batches(
                client,
                "drug_catalog",
                dedup_drugs,
                batch_size=batch_size,
                on_conflict="normalized_name,source,source_version",
                label="drug_catalog",
            )
            db_drugs = _fetch_all_rows(client, "drug_catalog", "id, stitch_flat_id, normalized_name")
            drug_id_by_stitch = {r["stitch_flat_id"]: r["id"] for r in db_drugs if r.get("stitch_flat_id")}
            drug_id_by_norm = {r["normalized_name"]: r["id"] for r in db_drugs if r.get("normalized_name")}

            # 2. Side-effect catalog
            se_records = [
                {
                    "meddra_umls_id": row["meddra_umls_id"],
                    "side_effect_name": row["side_effect_name"],
                    "normalized_name": row["normalized_name"],
                    "meddra_concept_type": row["meddra_concept_type"] or "PT",
                    "source": "SIDER",
                    "dataset_version": "4.1",
                }
                for row in se_cat_df.to_dict(orient="records")
            ]
            _upsert_batches(
                client,
                "side_effect_catalog",
                se_records,
                batch_size=batch_size,
                on_conflict="meddra_umls_id,source,dataset_version",
                label="side_effect_catalog",
            )
            db_se = _fetch_all_rows(client, "side_effect_catalog", "id, meddra_umls_id, normalized_name")
            se_id_by_umls = {r["meddra_umls_id"]: r["id"] for r in db_se}
            se_id_by_norm = {r["normalized_name"]: r["id"] for r in db_se}

            # 3. Drug-side-effect associations (idempotent: skip existing keys)
            existing_assocs = _fetch_all_rows(
                client,
                "drug_side_effects",
                "id, drug_id, side_effect_id, stitch_stereo_id, label_umls_id",
            )
            existing_assoc_map: Dict[Tuple[str, str, str, str], str] = {
                (
                    str(r["drug_id"]),
                    str(r["side_effect_id"]),
                    str(r.get("stitch_stereo_id") or ""),
                    str(r.get("label_umls_id") or ""),
                ): str(r["id"])
                for r in existing_assocs
                if r.get("side_effect_id")
            }

            new_assocs: List[Dict[str, Any]] = []
            for row in assoc_df.to_dict(orient="records"):
                d_id = drug_id_by_stitch.get(row["stitch_flat_id"])
                s_id = se_id_by_umls.get(row["meddra_umls_id"])
                if not d_id or not s_id:
                    continue
                k = (d_id, s_id, row["stitch_stereo_id"], row["label_umls_id"])
                if k in existing_assoc_map:
                    continue
                new_assocs.append(
                    {
                        "drug_id": d_id,
                        "side_effect_id": s_id,
                        "side_effect_name": row["side_effect_name"],
                        "normalized_side_effect": row["normalized_name"],
                        "stitch_stereo_id": row["stitch_stereo_id"] or None,
                        "label_umls_id": row["label_umls_id"] or None,
                        "source": "SIDER",
                        "source_version": "4.1",
                        "dataset_version": "4.1",
                    }
                )
            if new_assocs:
                _upsert_batches(
                    client,
                    "drug_side_effects",
                    new_assocs,
                    batch_size=batch_size,
                    label="drug_side_effects",
                )
                existing_assocs = _fetch_all_rows(
                    client,
                    "drug_side_effects",
                    "id, drug_id, side_effect_id, stitch_stereo_id, label_umls_id",
                )
                existing_assoc_map = {
                    (
                        str(r["drug_id"]),
                        str(r["side_effect_id"]),
                        str(r.get("stitch_stereo_id") or ""),
                        str(r.get("label_umls_id") or ""),
                    ): str(r["id"])
                    for r in existing_assocs
                    if r.get("side_effect_id")
                }

            # 4. Frequency evidence (idempotent)
            existing_freqs = _fetch_all_rows(
                client,
                "drug_side_effect_frequencies",
                "association_id, placebo_status, original_frequency, lower_bound, upper_bound",
            )
            existing_freq_keys = {
                (
                    str(r["association_id"]),
                    str(r["placebo_status"]),
                    str(r.get("original_frequency") or ""),
                )
                for r in existing_freqs
            }

            new_freqs: List[Dict[str, Any]] = []
            for row in freq_df.to_dict(orient="records"):
                d_id = drug_id_by_stitch.get(row["stitch_flat_id"])
                s_id = se_id_by_umls.get(row["meddra_umls_id"])
                if not d_id or not s_id:
                    continue
                assoc_id = existing_assoc_map.get(
                    (d_id, s_id, row["stitch_stereo_id"], row["label_umls_id"])
                )
                if not assoc_id:
                    continue
                fk = (assoc_id, row["placebo_status"], row["original_frequency"])
                if fk in existing_freq_keys:
                    continue
                existing_freq_keys.add(fk)
                lo = float(row["lower_bound"]) if row["lower_bound"] != "" else None
                hi = float(row["upper_bound"]) if row["upper_bound"] != "" else None
                new_freqs.append(
                    {
                        "association_id": assoc_id,
                        "original_frequency": row["original_frequency"] or None,
                        "lower_bound": lo,
                        "upper_bound": hi,
                        "normalized_category": row["normalized_category"] or None,
                        "placebo_status": row["placebo_status"],
                        "source": "SIDER",
                        "dataset_version": "4.1",
                    }
                )
            if new_freqs:
                _upsert_batches(
                    client,
                    "drug_side_effect_frequencies",
                    new_freqs,
                    batch_size=batch_size,
                    label="drug_side_effect_frequencies",
                )

            # 5. Verified aliases
            alias_rows: List[Dict[str, Any]] = []
            for target_norm, alias_label, alias_type in CURATED_DRUG_ALIASES:
                d_id = drug_id_by_norm.get(target_norm)
                if d_id:
                    alias_rows.append(
                        {
                            "drug_id": d_id,
                            "alias_name": alias_label,
                            "normalized_alias": alias_label.strip().lower(),
                            "alias_type": alias_type,
                            "verification_status": "verified",
                            "source": "curated_reference",
                        }
                    )
            if alias_rows:
                _upsert_batches(
                    client,
                    "drug_aliases",
                    alias_rows,
                    batch_size=batch_size,
                    on_conflict="drug_id,normalized_alias,alias_type",
                    label="drug_aliases",
                )

            se_alias_rows: List[Dict[str, Any]] = []
            for target_norm, alias_label in CURATED_SIDE_EFFECT_ALIASES:
                s_id = se_id_by_norm.get(target_norm)
                if s_id:
                    se_alias_rows.append(
                        {
                            "side_effect_id": s_id,
                            "alias_name": alias_label,
                            "normalized_alias": alias_label.strip().lower(),
                            "verification_status": "verified",
                            "source": "curated_reference",
                        }
                    )
            if se_alias_rows:
                _upsert_batches(
                    client,
                    "side_effect_aliases",
                    se_alias_rows,
                    batch_size=batch_size,
                    on_conflict="side_effect_id,normalized_alias",
                    label="side_effect_aliases",
                )

            counts = {
                "drugs": len(dedup_drugs),
                "side_effects": len(se_records),
                "associations_inserted": len(new_assocs),
                "frequencies_inserted": len(new_freqs),
                "drug_aliases": len(alias_rows),
                "side_effect_aliases": len(se_alias_rows),
                "import_time_seconds": round(time.monotonic() - started, 3),
            }
            client.table("dataset_imports").update(
                {"import_status": "completed", "imported_records": counts}
            ).eq("id", import_id).execute()
            return counts
        except Exception:
            client.table("dataset_imports").update(
                {"import_status": "failed"}
            ).eq("id", import_id).execute()
            raise


def main() -> None:
    parser = argparse.ArgumentParser(description="Import processed SIDER 4.1 data into Supabase.")
    parser.add_argument("--processed-dir", type=Path, default=DEFAULT_PROCESSED_DIR)
    parser.add_argument("--reports-dir", type=Path, default=DEFAULT_REPORTS_DIR)
    parser.add_argument("--batch-size", type=int, default=500)
    args = parser.parse_args()

    result = run_sider_import(
        processed_dir=args.processed_dir,
        reports_dir=args.reports_dir,
        batch_size=args.batch_size,
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
