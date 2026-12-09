"""Validate Supabase SIDER reference table counts against processed CSV datasets."""

import argparse
import json
from pathlib import Path
from typing import Any, Dict

import pandas as pd

from app import create_app
from app.services.supabase_service import create_service_role_supabase_client

BACKEND_DIR = Path(__file__).resolve().parents[2]
DEFAULT_PROCESSED_DIR = BACKEND_DIR / "data" / "processed"


def _db_count(client: Any, table_name: str) -> int:
    resp = client.table(table_name).select("id", count="exact").limit(1).execute()
    return int(getattr(resp, "count", 0) or 0)


def validate_sider_import(processed_dir: Path = DEFAULT_PROCESSED_DIR) -> Dict[str, Any]:
    """Compare local processed CSV counts with Supabase SIDER table counts."""
    expected = {
        "drug_catalog": int(len(pd.read_csv(processed_dir / "drug_catalog.csv"))),
        "side_effect_catalog": int(len(pd.read_csv(processed_dir / "side_effect_catalog.csv"))),
        "drug_side_effects": int(len(pd.read_csv(processed_dir / "drug_side_effects.csv"))),
        "drug_side_effect_frequencies": int(
            len(pd.read_csv(processed_dir / "drug_side_effect_frequencies.csv"))
        ),
    }

    app = create_app()
    with app.app_context():
        client = create_service_role_supabase_client()
        actual = {tbl: _db_count(client, tbl) for tbl in expected}
        latest_import = (
            client.table("dataset_imports")
            .select("id, dataset_name, dataset_version, import_status, imported_at")
            .order("imported_at", desc=True)
            .limit(1)
            .execute()
            .data
        )

    return {
        "expected_processed_counts": expected,
        "actual_supabase_counts": actual,
        "latest_import": latest_import[0] if latest_import else None,
        "counts_match_minimums": all(actual[k] >= min(1, expected[k]) for k in expected),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate SIDER Supabase import counts.")
    parser.add_argument("--processed-dir", type=Path, default=DEFAULT_PROCESSED_DIR)
    args = parser.parse_args()

    result = validate_sider_import(args.processed_dir)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
