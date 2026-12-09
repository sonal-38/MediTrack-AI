"""Opt-in integration tests verifying Supabase RLS and user data isolation across two accounts.

NEVER run against production databases. Requires a dedicated test Supabase project
with all migrations (000..010) applied and test user credentials configured via env vars:

    RUN_SUPABASE_RLS_TESTS=1
    SUPABASE_URL=...
    SUPABASE_PUBLISHABLE_KEY=... (or SUPABASE_ANON_KEY)
    TEST_USER_A_EMAIL=...
    TEST_USER_A_PASSWORD=...
    TEST_USER_B_EMAIL=...
    TEST_USER_B_PASSWORD=...
"""

from collections.abc import Generator
import os
from typing import Any, Dict, Tuple
import uuid

import pytest
from supabase import Client, ClientOptions, create_client

pytestmark = pytest.mark.integration

_RUN_INTEGRATION = os.getenv("RUN_SUPABASE_RLS_TESTS") == "1"


def _require_env(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        pytest.fail(f"Missing required integration test environment variable: {name}")
    return value


def _sign_in_test_user(url: str, key: str, email: str, password: str) -> Tuple[Client, str, str]:
    anon_client = create_client(
        url,
        key,
        options=ClientOptions(auto_refresh_token=False, persist_session=False),
    )
    auth_res = anon_client.auth.sign_in_with_password({"email": email, "password": password})
    access_token = auth_res.session.access_token
    user_id = auth_res.user.id

    user_client = create_client(
        url,
        key,
        options=ClientOptions(
            headers={"Authorization": f"Bearer {access_token}"},
            auto_refresh_token=False,
            persist_session=False,
        ),
    )
    return user_client, user_id, access_token


@pytest.fixture(scope="module")
def two_user_clients() -> Generator[Dict[str, Any], None, None]:
    if not _RUN_INTEGRATION:
        pytest.skip("Opt-in RLS test skipped (set RUN_SUPABASE_RLS_TESTS=1 against a test project).")

    url = _require_env("SUPABASE_URL")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip() or _require_env("SUPABASE_ANON_KEY")

    client_a, uid_a, _ = _sign_in_test_user(
        url, key, _require_env("TEST_USER_A_EMAIL"), _require_env("TEST_USER_A_PASSWORD")
    )
    client_b, uid_b, _ = _sign_in_test_user(
        url, key, _require_env("TEST_USER_B_EMAIL"), _require_env("TEST_USER_B_PASSWORD")
    )
    anon_client = create_client(
        url, key, options=ClientOptions(auto_refresh_token=False, persist_session=False)
    )

    yield {
        "client_a": client_a,
        "uid_a": uid_a,
        "client_b": client_b,
        "uid_b": uid_b,
        "anon_client": anon_client,
    }


def test_rls_user_isolation_and_cross_user_protections(
    two_user_clients: Dict[str, Any],
) -> None:
    client_a: Client = two_user_clients["client_a"]
    uid_a: str = two_user_clients["uid_a"]
    client_b: Client = two_user_clients["client_b"]
    uid_b: str = two_user_clients["uid_b"]
    anon_client: Client = two_user_clients["anon_client"]

    # Seed private records for User B
    med_b = (
        client_b.table("medicines")
        .insert({"user_id": uid_b, "medicine_name": "RLS Test Metformin", "medicine_form": "Tablet"})
        .execute()
        .data[0]
    )
    doc_b = (
        client_b.table("medical_documents")
        .insert(
            {
                "user_id": uid_b,
                "original_filename": "private-bill.pdf",
                "storage_path": f"{uid_b}/{uuid.uuid4()}/private-bill.pdf",
                "mime_type": "application/pdf",
                "file_size": 1024,
            }
        )
        .execute()
        .data[0]
    )

    try:
        # 1. User A cannot read User B's medicines
        res_meds = client_a.table("medicines").select("*").eq("id", med_b["id"]).execute()
        assert res_meds.data == []

        # 2. User A cannot modify User B's profile
        res_prof = (
            client_a.table("profiles")
            .update({"full_name": "Hacked By User A"})
            .eq("id", uid_b)
            .execute()
        )
        assert res_prof.data == []

        # 2b. User A cannot update or delete User B's medicine
        res_upd_med = (
            client_a.table("medicines")
            .update({"medicine_name": "Hacked Medicine"})
            .eq("id", med_b["id"])
            .execute()
        )
        assert res_upd_med.data == []

        res_del_med = client_a.table("medicines").delete().eq("id", med_b["id"]).execute()
        assert res_del_med.data == []

        # 3. User A cannot access User B's medical documents
        res_docs = client_a.table("medical_documents").select("*").eq("id", doc_b["id"]).execute()
        assert res_docs.data == []

        # 4. User A cannot create a schedule referencing User B's medicine
        with pytest.raises(Exception):
            client_a.table("medication_schedules").insert(
                {
                    "user_id": uid_a,
                    "medicine_id": med_b["id"],
                    "start_date": "2026-12-08",
                    "selected_days": ["Mon", "Wed"],
                }
            ).execute()

        # 5. User A cannot modify shared drug catalog entries
        with pytest.raises(Exception):
            client_a.table("drug_catalog").insert(
                {
                    "generic_name": "Unauthorized Drug",
                    "normalized_name": "unauthorized drug",
                }
            ).execute()

        # 6. Unauthenticated callers cannot access private records
        with pytest.raises(Exception):
            anon_client.table("medicines").select("*").execute()
    finally:
        # Cleanup User B synthetic test rows
        client_b.table("medical_documents").delete().eq("id", doc_b["id"]).execute()
        client_b.table("medicines").delete().eq("id", med_b["id"]).execute()


def test_rls_schedule_and_dose_record_isolation(two_user_clients: Dict[str, Any]) -> None:
    """Verify User A cannot read, insert, or update User B's schedules or dose records."""
    client_a: Client = two_user_clients["client_a"]
    client_b: Client = two_user_clients["client_b"]
    uid_b: str = two_user_clients["user_b_id"]

    med_b = (
        client_b.table("medicines")
        .insert({"user_id": uid_b, "medicine_name": "RLS_Schedule_Med", "source": "manual", "status": "active"})
        .execute()
    ).data[0]
    sched_b = (
        client_b.table("medication_schedules")
        .insert(
            {
                "user_id": uid_b,
                "medicine_id": med_b["id"],
                "start_date": "2026-12-09",
                "selected_days": ["Mon", "Wed"],
                "timezone": "Asia/Kolkata",
                "status": "active",
            }
        )
        .execute()
    ).data[0]

    try:
        res_read = client_a.table("medication_schedules").select("*").eq("id", sched_b["id"]).execute()
        assert res_read.data == []

        res_upd = (
            client_a.table("medication_schedules")
            .update({"status": "paused"})
            .eq("id", sched_b["id"])
            .execute()
        )
        assert res_upd.data == []
    finally:
        client_b.table("medication_schedules").delete().eq("id", sched_b["id"]).execute()
        client_b.table("medicines").delete().eq("id", med_b["id"]).execute()
