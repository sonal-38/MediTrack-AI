# MedGuardian AI / MedAware — Supabase Database Migrations

Version-controlled PostgreSQL schema, Row Level Security (RLS) policies, private Storage bucket policies, triggers, and performance indexes for Supabase.

## Ordered Migration Files

Apply files strictly in numerical order inside `supabase/migrations/`:

1. `000_extensions.sql` — Required PostgreSQL extensions and shared `updated_at` trigger function.
2. `001_profiles.sql` — `public.profiles` table + `auth.users` registration trigger (`handle_new_user`).
3. `002_medicines_and_documents.sql` — `public.medicines`, `public.medical_documents`, and `public.ocr_extractions`.
4. `003_schedules_and_doses.sql` — `public.medication_schedules`, `public.schedule_times`, and `public.dose_records`.
5. `004_conversations_and_symptoms.sql` — `public.conversations`, `public.chat_messages`, `public.symptom_records`, and `public.symptom_associations`.
6. `005_drug_catalog_and_side_effects.sql` — Shared `public.drug_catalog` and `public.drug_side_effects` tables (no fabricated records populated).
7. `006_reminders_and_notifications.sql` — `public.reminder_preferences`, `public.reminder_jobs`, and `public.notifications`.
8. `007_reports_and_consultations.sql` — `public.health_reports` and `public.consultations`.
9. `008_row_level_security.sql` — Strict RLS policies across all private user-owned tables and read-only authenticated access to shared drug catalog tables.
10. `009_storage_policies.sql` — Private `medical-documents` and `health-reports` storage buckets and owner-scoped storage object policies.
11. `010_indexes_and_triggers.sql` — Additional query indexes, `updated_at` triggers, cross-user ownership guards, and privileged reminder-worker field protections.
12. `011_medicine_refinements.sql` — Additive medicine search, source summary, and symptom-reference deletion-check indexes.
13. `012_schedule_dose_refinements.sql` — Adds `cancelled` schedule status, `dose_records` medicine/dosage snapshots, `corrected_at` & `status_history` audit trail, and status/history indexes.
14. `013_ocr_documents_refinements.sql` — Adds `document_type`, `updated_at`, and `completed` status to `medical_documents`; `model_name`, `error_code`, and standardized `review_status` to `ocr_extractions`; and idempotent OCR confirmation uniqueness index on `medicines`.
15. `014_sider_reference_schema.sql` — Refines `drug_catalog` & `drug_side_effects` and adds `side_effect_catalog`, `drug_side_effect_frequencies`, `drug_aliases`, `side_effect_aliases`, `dataset_imports`, medicine `catalog_drug_id` mapping, and read-only RLS policies.

## How to Apply Migrations

### Option 1: Supabase Dashboard SQL Editor (Recommended for Manual Setup)

1. Open your Supabase project dashboard -> **SQL Editor**.
2. Create a new query for each migration file in exact numeric order (`000` through `010`).
3. Run each script and verify it completes with no errors before moving to the next file.

### Option 2: Supabase CLI

From the repository root (`e:\medaware`):

```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase db push
```

> **Safety Note:** Never execute destructive `DROP` scripts against an existing database unless performing a deliberate clean reset on a non-production test project.
