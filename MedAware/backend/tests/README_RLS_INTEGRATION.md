# Opt-In Supabase RLS & Storage Isolation Integration Procedure

Automated unit tests (`python -m pytest -v`) mock external network dependencies so they run offline in milliseconds.

To execute the real two-user PostgreSQL Row Level Security integration tests against a **dedicated non-production Supabase test project**:

1. Apply all SQL migrations (`supabase/migrations/000_extensions.sql` through `010_indexes_and_triggers.sql`) to your Supabase test project.
2. Create two confirmed test accounts (`USER_A` and `USER_B`) in Supabase Auth.
3. Export the test environment variables (do not commit credentials):

   ```powershell
   $env:RUN_SUPABASE_RLS_TESTS="1"
   $env:SUPABASE_URL="https://<your-test-project-ref>.supabase.co"
   $env:SUPABASE_PUBLISHABLE_KEY="<your-test-publishable-or-anon-key>"
   $env:TEST_USER_A_EMAIL="test-a@example.com"
   $env:TEST_USER_A_PASSWORD="<password-a>"
   $env:TEST_USER_B_EMAIL="test-b@example.com"
   $env:TEST_USER_B_PASSWORD="<password-b>"
   ```

4. Run the integration test module:

   ```powershell
   .\venv\Scripts\python.exe -m pytest tests/test_supabase_rls_integration.py -v
   ```
