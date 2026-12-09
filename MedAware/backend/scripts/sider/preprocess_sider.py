"""Preprocess and integrate SIDER 4.1 medicine, side-effect, and frequency datasets."""

import argparse
import hashlib
import json
from pathlib import Path
import time
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd

BACKEND_DIR = Path(__file__).resolve().parents[2]
DEFAULT_RAW_DIR = BACKEND_DIR / "data" / "sider"
DEFAULT_PROCESSED_DIR = BACKEND_DIR / "data" / "processed"
DEFAULT_REPORTS_DIR = BACKEND_DIR / "data" / "reports"

DATASET_SOURCE = "SIDER"
DATASET_VERSION = "4.1"

DRUG_NAMES_COLS = ["stitch_flat_id", "drug_name"]
ALL_SE_COLS = [
    "stitch_flat_id",
    "stitch_stereo_id",
    "label_umls_id",
    "meddra_concept_type",
    "meddra_umls_id",
    "side_effect_name",
]
FREQ_COLS = [
    "stitch_flat_id",
    "stitch_stereo_id",
    "label_umls_id",
    "placebo",
    "frequency",
    "lower_bound",
    "upper_bound",
    "meddra_concept_type",
    "meddra_umls_id",
    "side_effect_name",
]


def normalize_whitespace(text: Any) -> str:
    """Collapse internal whitespace and strip ends without altering case."""
    return " ".join(str(text or "").split()).strip()


def normalize_lookup_text(text: Any) -> str:
    """Normalize text for case-insensitive deterministic matching."""
    return normalize_whitespace(text).lower()


def classify_percentage_bucket(pct: float) -> Optional[str]:
    """Classify a single percentage (0-100) into standard SIDER/MedDRA frequency buckets."""
    if pct <= 0 or pct > 100:
        return None
    if pct >= 10.0:
        return "Very common"
    if pct >= 1.0:
        return "Common"
    if pct >= 0.1:
        return "Uncommon"
    if pct >= 0.01:
        return "Rare"
    return "Very rare"


def classify_frequency_range(
    lower_pct: Optional[float],
    upper_pct: Optional[float],
) -> Optional[str]:
    """Assign a category ONLY if lower and upper bounds fall within the exact same bucket."""
    if lower_pct is None or upper_pct is None:
        return None
    if lower_pct <= 0 or upper_pct <= 0:
        return None
    lower_bucket = classify_percentage_bucket(lower_pct)
    upper_bucket = classify_percentage_bucket(upper_pct)
    if lower_bucket and lower_bucket == upper_bucket:
        return lower_bucket
    return None


def _sha256_file(path: Path) -> str:
    hasher = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def preprocess_drug_names(raw_path: Path, output_path: Path) -> Tuple[pd.DataFrame, Dict[str, int]]:
    """Step 12.3: Clean and deduplicate SIDER drug_names.tsv preserving STITCH IDs."""
    df = pd.read_csv(
        raw_path,
        sep="\t",
        header=None,
        names=DRUG_NAMES_COLS,
        dtype=str,
        keep_default_na=False,
    )
    total_raw = len(df)
    df["stitch_flat_id"] = df["stitch_flat_id"].map(normalize_whitespace)
    df["drug_name"] = df["drug_name"].map(normalize_whitespace)

    valid_mask = (df["stitch_flat_id"] != "") & (df["drug_name"] != "")
    invalid_count = int((~valid_mask).sum())
    df = df[valid_mask].copy()

    df["normalized_name"] = df["drug_name"].map(normalize_lookup_text)
    before_dedup = len(df)
    df = df.drop_duplicates(subset=["stitch_flat_id", "normalized_name"]).copy()
    removed_duplicates = int(before_dedup - len(df))

    df["source"] = DATASET_SOURCE
    df["dataset_version"] = DATASET_VERSION
    df = df[["stitch_flat_id", "drug_name", "normalized_name", "source", "dataset_version"]]

    output_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(output_path, index=False)
    return df, {
        "raw_records": int(total_raw),
        "valid_records": int(len(df)),
        "invalid_records": invalid_count,
        "removed_duplicates": removed_duplicates,
    }


def preprocess_side_effects(
    raw_path: Path,
    associations_out_path: Path,
    side_effects_catalog_out_path: Path,
    llt_synonyms_out_path: Path,
) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, Dict[str, int]]:
    """Step 12.4: Preprocess meddra_all_se.tsv.gz into PT associations, catalog, and LLT synonyms."""
    df = pd.read_csv(
        raw_path,
        sep="\t",
        header=None,
        names=ALL_SE_COLS,
        dtype=str,
        keep_default_na=False,
        compression="infer",
    )
    total_raw = len(df)
    for col in ALL_SE_COLS:
        df[col] = df[col].map(normalize_whitespace)

    valid_mask = (
        (df["stitch_flat_id"] != "")
        & (df["meddra_umls_id"] != "")
        & (df["side_effect_name"] != "")
    )
    invalid_count = int((~valid_mask).sum())
    df = df[valid_mask].copy()

    df["normalized_name"] = df["side_effect_name"].map(normalize_lookup_text)
    df["meddra_concept_type"] = df["meddra_concept_type"].str.upper()

    # Preserve LLT-to-PT synonym pairs linked by (stitch_flat_id, stitch_stereo_id, label_umls_id)
    llt_df = df[df["meddra_concept_type"] == "LLT"][
        [
            "stitch_flat_id",
            "stitch_stereo_id",
            "label_umls_id",
            "meddra_umls_id",
            "side_effect_name",
            "normalized_name",
        ]
    ].drop_duplicates()

    pt_df = df[df["meddra_concept_type"] == "PT"].copy()
    before_dedup = len(pt_df)
    pt_df = pt_df.drop_duplicates(
        subset=[
            "stitch_flat_id",
            "stitch_stereo_id",
            "label_umls_id",
            "meddra_umls_id",
        ]
    ).copy()
    removed_duplicates = int(before_dedup - len(pt_df))

    pt_df["source"] = DATASET_SOURCE
    pt_df["dataset_version"] = DATASET_VERSION

    # Unique PT side-effect catalog
    se_catalog_df = (
        pt_df[["meddra_umls_id", "side_effect_name", "normalized_name", "meddra_concept_type"]]
        .drop_duplicates(subset=["meddra_umls_id"])
        .copy()
    )
    se_catalog_df["source"] = DATASET_SOURCE
    se_catalog_df["dataset_version"] = DATASET_VERSION

    assoc_cols = [
        "stitch_flat_id",
        "stitch_stereo_id",
        "label_umls_id",
        "meddra_concept_type",
        "meddra_umls_id",
        "side_effect_name",
        "normalized_name",
        "source",
        "dataset_version",
    ]
    pt_df = pt_df[assoc_cols]

    associations_out_path.parent.mkdir(parents=True, exist_ok=True)
    pt_df.to_csv(associations_out_path, index=False)
    se_catalog_df.to_csv(side_effects_catalog_out_path, index=False)
    llt_df.to_csv(llt_synonyms_out_path, index=False)

    return pt_df, se_catalog_df, llt_df, {
        "raw_records": int(total_raw),
        "pt_records": int(len(pt_df)),
        "llt_records": int(len(llt_df)),
        "unique_pt_concepts": int(len(se_catalog_df)),
        "invalid_records": invalid_count,
        "removed_duplicates": removed_duplicates,
    }


def preprocess_frequencies(
    raw_path: Path,
    output_path: Path,
    quality_report_path: Path,
) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    """Step 12.5: Preprocess meddra_freq.tsv.gz preserving ranges, non-placebo, and quality report."""
    df = pd.read_csv(
        raw_path,
        sep="\t",
        header=None,
        names=FREQ_COLS,
        dtype=str,
        keep_default_na=False,
        compression="infer",
    )
    total_raw = len(df)
    for col in FREQ_COLS:
        df[col] = df[col].map(normalize_whitespace)

    basic_valid = (
        (df["stitch_flat_id"] != "")
        & (df["meddra_umls_id"] != "")
        & (df["side_effect_name"] != "")
    )
    invalid_basic_rows = df[~basic_valid].copy()
    df = df[basic_valid].copy()

    df["placebo_status"] = df["placebo"].str.lower().map(
        lambda v: "placebo" if v == "placebo" else "non_placebo"
    )
    df["meddra_concept_type"] = df["meddra_concept_type"].str.upper()

    # Keep PT rows for primary frequency matching; track non-PT counts
    pt_mask = df["meddra_concept_type"] == "PT"
    non_pt_count = int((~pt_mask).sum())
    df = df[pt_mask].copy()

    lower_num = pd.to_numeric(df["lower_bound"], errors="coerce")
    upper_num = pd.to_numeric(df["upper_bound"], errors="coerce")

    has_bound_text = (df["lower_bound"] != "") | (df["upper_bound"] != "")
    invalid_bound_mask = has_bound_text & (
        lower_num.isna()
        | upper_num.isna()
        | (lower_num < 0)
        | (lower_num > 1)
        | (upper_num < 0)
        | (upper_num > 1)
        | (lower_num > upper_num)
    )
    invalid_bound_rows = df[invalid_bound_mask].copy()
    df = df[~invalid_bound_mask].copy()

    lower_num = pd.to_numeric(df["lower_bound"], errors="coerce")
    upper_num = pd.to_numeric(df["upper_bound"], errors="coerce")

    df["lower_bound_num"] = lower_num.where(lower_num.notna(), None)
    df["upper_bound_num"] = upper_num.where(upper_num.notna(), None)
    df["lower_percentage"] = df["lower_bound_num"].map(
        lambda x: round(float(x) * 100.0, 4) if pd.notna(x) else None
    )
    df["upper_percentage"] = df["upper_bound_num"].map(
        lambda x: round(float(x) * 100.0, 4) if pd.notna(x) else None
    )
    df["normalized_category"] = [
        classify_frequency_range(
            None if pd.isna(lo) else float(lo),
            None if pd.isna(hi) else float(hi),
        )
        for lo, hi in zip(df["lower_percentage"], df["upper_percentage"])
    ]
    df["original_frequency"] = df["frequency"]
    df["source"] = DATASET_SOURCE
    df["dataset_version"] = DATASET_VERSION

    before_dedup = len(df)
    df = df.drop_duplicates(
        subset=[
            "stitch_flat_id",
            "stitch_stereo_id",
            "label_umls_id",
            "meddra_umls_id",
            "placebo_status",
            "original_frequency",
            "lower_bound",
            "upper_bound",
        ]
    ).copy()
    removed_duplicates = int(before_dedup - len(df))

    out_cols = [
        "stitch_flat_id",
        "stitch_stereo_id",
        "label_umls_id",
        "meddra_umls_id",
        "meddra_concept_type",
        "side_effect_name",
        "placebo_status",
        "original_frequency",
        "lower_bound_num",
        "upper_bound_num",
        "lower_percentage",
        "upper_percentage",
        "normalized_category",
        "source",
        "dataset_version",
    ]
    df = df[out_cols].rename(
        columns={"lower_bound_num": "lower_bound", "upper_bound_num": "upper_bound"}
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(output_path, index=False)

    quality_report = {
        "raw_records": int(total_raw),
        "invalid_missing_key_records": int(len(invalid_basic_rows)),
        "non_pt_records_excluded_from_primary": non_pt_count,
        "invalid_frequency_bound_records": int(len(invalid_bound_rows)),
        "removed_duplicates": removed_duplicates,
        "valid_pt_frequency_records": int(len(df)),
        "non_placebo_pt_records": int((df["placebo_status"] == "non_placebo").sum()),
        "placebo_pt_records": int((df["placebo_status"] == "placebo").sum()),
        "sample_invalid_bound_rows": invalid_bound_rows.head(10).to_dict(orient="records"),
    }
    quality_report_path.parent.mkdir(parents=True, exist_ok=True)
    quality_report_path.write_text(json.dumps(quality_report, indent=2), encoding="utf-8")
    return df, quality_report


def integrate_sider_datasets(
    raw_dir: Path = DEFAULT_RAW_DIR,
    processed_dir: Path = DEFAULT_PROCESSED_DIR,
    reports_dir: Path = DEFAULT_REPORTS_DIR,
) -> Dict[str, Any]:
    """Run Steps 12.3-12.6 and emit an integration & checksum summary."""
    started = time.monotonic()

    drug_names_path = raw_dir / "drug_names.tsv"
    all_se_path = raw_dir / "meddra_all_se.tsv.gz"
    freq_path = raw_dir / "meddra_freq.tsv.gz"

    drugs_df, drugs_stats = preprocess_drug_names(
        drug_names_path, processed_dir / "drug_catalog.csv"
    )
    assoc_df, se_catalog_df, _llt_df, se_stats = preprocess_side_effects(
        all_se_path,
        processed_dir / "drug_side_effects.csv",
        processed_dir / "side_effect_catalog.csv",
        processed_dir / "side_effect_llt_synonyms.csv",
    )
    freq_df, freq_stats = preprocess_frequencies(
        freq_path,
        processed_dir / "drug_side_effect_frequencies.csv",
        reports_dir / "sider_frequency_quality_report.json",
    )

    # Match non-placebo frequency evidence to associations using exact STITCH flat/stereo + MedDRA UMLS ID
    non_placebo_freq = freq_df[freq_df["placebo_status"] == "non_placebo"]
    assoc_keys = set(
        zip(
            assoc_df["stitch_flat_id"],
            assoc_df["stitch_stereo_id"],
            assoc_df["meddra_umls_id"],
        )
    )
    freq_keys = set(
        zip(
            non_placebo_freq["stitch_flat_id"],
            non_placebo_freq["stitch_stereo_id"],
            non_placebo_freq["meddra_umls_id"],
        )
    )
    matched_keys = assoc_keys & freq_keys
    unmatched_freq_keys = freq_keys - assoc_keys

    summary = {
        "source": DATASET_SOURCE,
        "dataset_version": DATASET_VERSION,
        "checksums_sha256": {
            "drug_names.tsv": _sha256_file(drug_names_path),
            "meddra_all_se.tsv.gz": _sha256_file(all_se_path),
            "meddra_freq.tsv.gz": _sha256_file(freq_path),
        },
        "total_valid_medicines": int(len(drugs_df)),
        "total_valid_side_effect_concepts": int(len(se_catalog_df)),
        "total_valid_associations": int(len(assoc_df)),
        "total_frequency_records": int(len(freq_df)),
        "non_placebo_frequency_records": int(len(non_placebo_freq)),
        "associations_with_frequency_info": int(len(matched_keys)),
        "associations_without_frequency_info": int(len(assoc_keys - matched_keys)),
        "unmatched_frequency_keys": int(len(unmatched_freq_keys)),
        "removed_duplicates": (
            drugs_stats["removed_duplicates"]
            + se_stats["removed_duplicates"]
            + freq_stats["removed_duplicates"]
        ),
        "invalid_records": (
            drugs_stats["invalid_records"]
            + se_stats["invalid_records"]
            + freq_stats["invalid_missing_key_records"]
            + freq_stats["invalid_frequency_bound_records"]
        ),
        "processing_time_seconds": round(time.monotonic() - started, 3),
        "stages": {
            "drug_names": drugs_stats,
            "side_effects": se_stats,
            "frequencies": freq_stats,
        },
    }

    reports_dir.mkdir(parents=True, exist_ok=True)
    (reports_dir / "sider_preprocessing_summary.json").write_text(
        json.dumps(summary, indent=2), encoding="utf-8"
    )
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Preprocess and integrate SIDER 4.1 datasets.")
    parser.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW_DIR)
    parser.add_argument("--processed-dir", type=Path, default=DEFAULT_PROCESSED_DIR)
    parser.add_argument("--reports-dir", type=Path, default=DEFAULT_REPORTS_DIR)
    args = parser.parse_args()

    summary = integrate_sider_datasets(
        raw_dir=args.raw_dir,
        processed_dir=args.processed_dir,
        reports_dir=args.reports_dir,
    )
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
