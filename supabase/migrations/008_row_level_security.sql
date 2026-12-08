-- Migration 008: Row Level Security (RLS) and strict per-user data isolation

-- Ensure anonymous callers cannot directly query or mutate private healthcare tables
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.medicines FROM anon;
REVOKE ALL ON public.medical_documents FROM anon;
REVOKE ALL ON public.ocr_extractions FROM anon;
REVOKE ALL ON public.medication_schedules FROM anon;
REVOKE ALL ON public.schedule_times FROM anon;
REVOKE ALL ON public.dose_records FROM anon;
REVOKE ALL ON public.conversations FROM anon;
REVOKE ALL ON public.chat_messages FROM anon;
REVOKE ALL ON public.symptom_records FROM anon;
REVOKE ALL ON public.symptom_associations FROM anon;
REVOKE ALL ON public.reminder_preferences FROM anon;
REVOKE ALL ON public.reminder_jobs FROM anon;
REVOKE ALL ON public.notifications FROM anon;
REVOKE ALL ON public.health_reports FROM anon;
REVOKE ALL ON public.consultations FROM anon;
REVOKE ALL ON public.drug_catalog FROM anon;
REVOKE ALL ON public.drug_side_effects FROM anon;

-- Restrict write operations on shared drug catalog & worker-managed reminder_jobs
REVOKE INSERT, UPDATE, DELETE ON public.drug_catalog FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.drug_side_effects FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.reminder_jobs FROM authenticated;

-- Enable RLS across all application tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medical_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ocr_extractions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedule_times ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dose_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.symptom_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.symptom_associations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drug_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drug_side_effects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consultations ENABLE ROW LEVEL SECURITY;

-- 1. Profiles (owner identified by auth.uid() = id)
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
    FOR SELECT TO authenticated
    USING (auth.uid() = id);

DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles
    FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
    FOR UPDATE TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- 2. User-owned tables with full owner CRUD
DO $$
DECLARE
    tbl TEXT;
    crud_tables TEXT[] := ARRAY[
        'medicines',
        'medical_documents',
        'ocr_extractions',
        'medication_schedules',
        'schedule_times',
        'conversations',
        'symptom_records',
        'symptom_associations',
        'reminder_preferences',
        'notifications',
        'health_reports',
        'consultations'
    ];
BEGIN
    FOREACH tbl IN ARRAY crud_tables LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I_select_own ON public.%I', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY %I_select_own ON public.%I FOR SELECT TO authenticated USING (auth.uid() = user_id)',
            tbl, tbl
        );

        EXECUTE format('DROP POLICY IF EXISTS %I_insert_own ON public.%I', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY %I_insert_own ON public.%I FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id)',
            tbl, tbl
        );

        EXECUTE format('DROP POLICY IF EXISTS %I_update_own ON public.%I', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY %I_update_own ON public.%I FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)',
            tbl, tbl
        );

        EXECUTE format('DROP POLICY IF EXISTS %I_delete_own ON public.%I', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY %I_delete_own ON public.%I FOR DELETE TO authenticated USING (auth.uid() = user_id)',
            tbl, tbl
        );
    END LOOP;
END
$$;

-- 3. Dose records (preserve audit/history: SELECT, INSERT, UPDATE only — no direct user DELETE)
DROP POLICY IF EXISTS dose_records_select_own ON public.dose_records;
CREATE POLICY dose_records_select_own ON public.dose_records
    FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS dose_records_insert_own ON public.dose_records;
CREATE POLICY dose_records_insert_own ON public.dose_records
    FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS dose_records_update_own ON public.dose_records;
CREATE POLICY dose_records_update_own ON public.dose_records
    FOR UPDATE TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 4. Chat messages (append-only conversation audit per owner: SELECT, INSERT, UPDATE)
DROP POLICY IF EXISTS chat_messages_select_own ON public.chat_messages;
CREATE POLICY chat_messages_select_own ON public.chat_messages
    FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS chat_messages_insert_own ON public.chat_messages;
CREATE POLICY chat_messages_insert_own ON public.chat_messages
    FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS chat_messages_update_own ON public.chat_messages;
CREATE POLICY chat_messages_update_own ON public.chat_messages
    FOR UPDATE TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 5. Reminder jobs: users may read their own delivery status; only trusted workers (service_role) write
DROP POLICY IF EXISTS reminder_jobs_select_own ON public.reminder_jobs;
CREATE POLICY reminder_jobs_select_own ON public.reminder_jobs
    FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

-- 6. Shared drug catalog & side effects: authenticated read-only; admin/service writes only
DROP POLICY IF EXISTS drug_catalog_read_authenticated ON public.drug_catalog;
CREATE POLICY drug_catalog_read_authenticated ON public.drug_catalog
    FOR SELECT TO authenticated
    USING (true);

DROP POLICY IF EXISTS drug_side_effects_read_authenticated ON public.drug_side_effects;
CREATE POLICY drug_side_effects_read_authenticated ON public.drug_side_effects
    FOR SELECT TO authenticated
    USING (true);
