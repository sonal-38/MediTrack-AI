"""Automated tests for SIDER 4.1 preprocessing, quality checks, and integration summary."""

import gzip
import json
from pathlib import Path

import pandas as pd

from scripts.sider.preprocess_sider import (
    classify_frequency_range,
    classify_percentage_bucket,
    integrate_sider_datasets,
)


def _write_gz_tsv(path: Path, rows: list[list[str]]) -> None:
    content = "\n".join("\t".join(row) for row in rows) + "\n"
    with gzip.open(path, "wt", encoding="utf-8") as fh:
        fh.write(content)


def test_frequency_bucket_classification_and_boundary_crossing() -> None:
    assert classify_percentage_bucket(12.5) == "Very common"
    assert classify_percentage_bucket(10.0) == "Very common"
    assert classify_percentage_bucket(5.0) == "Common"
    assert classify_percentage_bucket(1.0) == "Common"
    assert classify_percentage_bucket(0.5) == "Uncommon"
    assert classify_percentage_bucket(0.1) == "Uncommon"
    assert classify_percentage_bucket(0.05) == "Rare"
    assert classify_percentage_bucket(0.01) == "Rare"
    assert classify_percentage_bucket(0.005) == "Very rare"
    assert classify_percentage_bucket(0.0) is None

    # Same-bucket range gets classified; boundary-crossing range must NOT be averaged or guessed
    assert classify_frequency_range(1.5, 4.5) == "Common"
    assert classify_frequency_range(0.5, 5.0) is None
    assert classify_frequency_range(None, 5.0) is None


def test_integrate_sider_datasets_synthetic_fixture(tmp_path: Path) -> None:
    raw_dir = tmp_path / "sider"
    processed_dir = tmp_path / "processed"
    reports_dir = tmp_path / "reports"
    raw_dir.mkdir()

    # drug_names.tsv: includes whitespace + exact duplicate + missing name
    (raw_dir / "drug_names.tsv").write_text(
        "\n".join(
            [
                "CID100004091\t  Metformin  ",
                "CID100004091\tMetformin",
                "CID100003672\tIbuprofen",
                "CID199999999\t",
            ]
        )
        + "\n",
        encoding="utf-8",
    )

    # meddra_all_se.tsv.gz: PT + LLT + exact duplicate
    _write_gz_tsv(
        raw_dir / "meddra_all_se.tsv.gz",
        [
            ["CID100004091", "CID000004091", "C0025598", "PT", "C0027497", "Nausea"],
            ["CID100004091", "CID000004091", "C0025598", "PT", "C0027497", "Nausea"],
            ["CID100004091", "CID000004091", "C0025598", "LLT", "C0027497", "Feeling sick"],
            ["CID100003672", "CID000003672", "C0020740", "PT", "C0018681", "Headache"],
        ],
    )

    # meddra_freq.tsv.gz: non-placebo multiple rows, placebo row, and invalid bound row (lower > upper)
    _write_gz_tsv(
        raw_dir / "meddra_freq.tsv.gz",
        [
            ["CID100004091", "CID000004091", "C0025598", "", "12%", "0.12", "0.12", "PT", "C0027497", "Nausea"],
            ["CID100004091", "CID000004091", "C0025598", "", "6-15%", "0.06", "0.15", "PT", "C0027497", "Nausea"],
            ["CID100004091", "CID000004091", "C0025598", "placebo", "4%", "0.04", "0.04", "PT", "C0027497", "Nausea"],
            ["CID100003672", "CID000003672", "C0020740", "", "1-0%", "0.01", "0.00", "PT", "C0018681", "Headache"],
        ],
    )

    summary = integrate_sider_datasets(raw_dir, processed_dir, reports_dir)

    assert summary["source"] == "SIDER"
    assert summary["dataset_version"] == "4.1"
    assert summary["total_valid_medicines"] == 2
    assert summary["total_valid_side_effect_concepts"] == 2
    assert summary["total_valid_associations"] == 2
    assert summary["non_placebo_frequency_records"] == 2
    assert summary["associations_with_frequency_info"] == 1
    assert summary["associations_without_frequency_info"] == 1
    assert summary["unmatched_frequency_keys"] == 0
    assert len(summary["checksums_sha256"]["drug_names.tsv"]) == 64

    drugs_df = pd.read_csv(processed_dir / "drug_catalog.csv")
    assert list(drugs_df["stitch_flat_id"]) == ["CID100004091", "CID100003672"]
    assert list(drugs_df["drug_name"]) == ["Metformin", "Ibuprofen"]

    llt_df = pd.read_csv(processed_dir / "side_effect_llt_synonyms.csv")
    assert len(llt_df) == 1
    assert llt_df.iloc[0]["side_effect_name"] == "Feeling sick"

    freq_df = pd.read_csv(processed_dir / "drug_side_effect_frequencies.csv")
    # Two non-placebo rows for Metformin+Nausea must BOTH be preserved (not averaged), plus 1 placebo row
    non_placebo = freq_df[freq_df["placebo_status"] == "non_placebo"]
    assert len(non_placebo) == 2
    placebo = freq_df[freq_df["placebo_status"] == "placebo"]
    assert len(placebo) == 1

    quality_report = json.loads(
        (reports_dir / "sider_frequency_quality_report.json").read_text(encoding="utf-8")
    )
    assert quality_report["invalid_frequency_bound_records"] == 1
    assert len(quality_report["sample_invalid_bound_rows"]) == 1
