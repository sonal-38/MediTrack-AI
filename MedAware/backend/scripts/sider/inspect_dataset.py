"""Exploratory dataset analysis and quality inspection for SIDER 4.1 TSV files."""

import argparse
import json
from pathlib import Path
from typing import Any, Dict

import pandas as pd

BACKEND_DIR = Path(__file__).resolve().parents[2]
DEFAULT_RAW_DIR = BACKEND_DIR / "data" / "sider"
DEFAULT_REPORT_PATH = BACKEND_DIR / "data" / "reports" / "sider_inspection_summary.json"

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


def _read_tsv(path: Path, columns: list[str]) -> pd.DataFrame:
    return pd.read_csv(
        path,
        sep="\t",
        header=None,
        names=columns,
        dtype=str,
        keep_default_na=False,
        compression="infer",
    )


def _missing_counts(df: pd.DataFrame) -> Dict[str, int]:
    return {
        col: int((df[col].astype(str).str.strip() == "").sum())
        for col in df.columns
    }


def inspect_sider_datasets(raw_dir: Path, report_path: Path) -> Dict[str, Any]:
    """Inspect all three SIDER 4.1 files and write a computed JSON summary."""
    drug_names_df = _read_tsv(raw_dir / "drug_names.tsv", DRUG_NAMES_COLS)
    all_se_df = _read_tsv(raw_dir / "meddra_all_se.tsv.gz", ALL_SE_COLS)
    freq_df = _read_tsv(raw_dir / "meddra_freq.tsv.gz", FREQ_COLS)

    # Drug names stats
    drug_names_summary = {
        "total_records": int(len(drug_names_df)),
        "total_columns": int(drug_names_df.shape[1]),
        "missing_values": _missing_counts(drug_names_df),
        "duplicate_records": int(drug_names_df.duplicated().sum()),
        "unique_stitch_flat_ids": int(drug_names_df["stitch_flat_id"].str.strip().nunique()),
        "unique_drug_names": int(drug_names_df["drug_name"].str.strip().nunique()),
        "sample_records": drug_names_df.head(5).to_dict(orient="records"),
    }

    # Side effects stats
    se_concept_counts = (
        all_se_df["meddra_concept_type"].str.strip().replace("", "UNSPECIFIED").value_counts().to_dict()
    )
    all_se_summary = {
        "total_records": int(len(all_se_df)),
        "total_columns": int(all_se_df.shape[1]),
        "missing_values": _missing_counts(all_se_df),
        "duplicate_records": int(all_se_df.duplicated().sum()),
        "unique_stitch_flat_ids": int(all_se_df["stitch_flat_id"].str.strip().nunique()),
        "unique_stitch_stereo_ids": int(all_se_df["stitch_stereo_id"].str.strip().nunique()),
        "unique_meddra_umls_ids": int(all_se_df["meddra_umls_id"].str.strip().nunique()),
        "unique_side_effect_names": int(all_se_df["side_effect_name"].str.strip().nunique()),
        "concept_type_counts": {str(k): int(v) for k, v in se_concept_counts.items()},
        "sample_records": all_se_df.head(5).to_dict(orient="records"),
    }

    # Frequency stats
    placebo_mask = freq_df["placebo"].str.strip().str.lower() == "placebo"
    freq_concept_counts = (
        freq_df["meddra_concept_type"].str.strip().replace("", "UNSPECIFIED").value_counts().to_dict()
    )
    freq_label_top = (
        freq_df["frequency"].str.strip().replace("", "EMPTY").value_counts().head(20).to_dict()
    )

    lower_num = pd.to_numeric(freq_df["lower_bound"], errors="coerce")
    upper_num = pd.to_numeric(freq_df["upper_bound"], errors="coerce")
    non_numeric_bounds = int((lower_num.isna() | upper_num.isna()).sum())
    out_of_range_bounds = int(
        ((lower_num < 0) | (lower_num > 1) | (upper_num < 0) | (upper_num > 1)).fillna(False).sum()
    )
    inverted_bounds = int((lower_num > upper_num).fillna(False).sum())
    valid_num_mask = (
        lower_num.notna()
        & upper_num.notna()
        & (lower_num >= 0)
        & (lower_num <= 1)
        & (upper_num >= 0)
        & (upper_num <= 1)
        & (lower_num <= upper_num)
    )

    freq_summary = {
        "total_records": int(len(freq_df)),
        "total_columns": int(freq_df.shape[1]),
        "missing_values": _missing_counts(freq_df),
        "duplicate_records": int(freq_df.duplicated().sum()),
        "unique_stitch_flat_ids": int(freq_df["stitch_flat_id"].str.strip().nunique()),
        "unique_meddra_umls_ids": int(freq_df["meddra_umls_id"].str.strip().nunique()),
        "placebo_records": int(placebo_mask.sum()),
        "non_placebo_records": int((~placebo_mask).sum()),
        "concept_type_counts": {str(k): int(v) for k, v in freq_concept_counts.items()},
        "top_frequency_labels": {str(k): int(v) for k, v in freq_label_top.items()},
        "numerical_distribution": {
            "valid_numeric_rows": int(valid_num_mask.sum()),
            "lower_bound_min": float(lower_num[valid_num_mask].min()) if valid_num_mask.any() else None,
            "lower_bound_max": float(lower_num[valid_num_mask].max()) if valid_num_mask.any() else None,
            "upper_bound_min": float(upper_num[valid_num_mask].min()) if valid_num_mask.any() else None,
            "upper_bound_max": float(upper_num[valid_num_mask].max()) if valid_num_mask.any() else None,
        },
        "invalid_frequency_bounds": {
            "non_numeric_bounds": non_numeric_bounds,
            "out_of_range_0_to_1": out_of_range_bounds,
            "lower_exceeds_upper": inverted_bounds,
        },
        "sample_records": freq_df.head(5).to_dict(orient="records"),
    }

    # Dataset coverage
    drugs_in_catalog = set(drug_names_df["stitch_flat_id"].str.strip())
    drugs_in_se = set(all_se_df["stitch_flat_id"].str.strip())
    drugs_in_freq = set(freq_df["stitch_flat_id"].str.strip())

    coverage = {
        "catalog_drugs_with_side_effects": int(len(drugs_in_catalog & drugs_in_se)),
        "catalog_drugs_without_side_effects": int(len(drugs_in_catalog - drugs_in_se)),
        "se_drugs_missing_from_drug_names": int(len(drugs_in_se - drugs_in_catalog)),
        "catalog_drugs_with_frequencies": int(len(drugs_in_catalog & drugs_in_freq)),
    }

    summary = {
        "dataset_version": "4.1",
        "drug_names": drug_names_summary,
        "meddra_all_se": all_se_summary,
        "meddra_freq": freq_summary,
        "coverage": coverage,
    }

    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Inspect raw SIDER 4.1 TSV datasets.")
    parser.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW_DIR)
    parser.add_argument("--report-path", type=Path, default=DEFAULT_REPORT_PATH)
    args = parser.parse_args()

    summary = inspect_sider_datasets(args.raw_dir, args.report_path)
    print(json.dumps(
        {
            "drug_names_total": summary["drug_names"]["total_records"],
            "unique_drugs": summary["drug_names"]["unique_stitch_flat_ids"],
            "all_se_total": summary["meddra_all_se"]["total_records"],
            "all_se_pt": summary["meddra_all_se"]["concept_type_counts"].get("PT", 0),
            "all_se_llt": summary["meddra_all_se"]["concept_type_counts"].get("LLT", 0),
            "freq_total": summary["meddra_freq"]["total_records"],
            "freq_non_placebo": summary["meddra_freq"]["non_placebo_records"],
            "freq_placebo": summary["meddra_freq"]["placebo_records"],
            "coverage": summary["coverage"],
            "report_path": str(args.report_path),
        },
        indent=2,
    ))


if __name__ == "__main__":
    main()
