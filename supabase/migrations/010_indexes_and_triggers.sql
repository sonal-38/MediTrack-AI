-- Migration 010: Query performance indexes and database integrity triggers

-- User-scoped query indexes
CREATE INDEX IF NOT EXISTS idx_medicines_user_status
    ON public.medicines (user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_medical_documents_user_created
    ON public.medical_documents (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ocr_extractions_doc_status
    ON public.ocr_extractions (user_id, document_id, review_status);

CREATE INDEX IF NOT EXISTS idx_schedules_user_medicine_status
    ON public.medication_schedules (user_id, medicine_id, status);

CREATE INDEX IF NOT EXISTS idx_schedule_times_schedule
    ON public.schedule_times (schedule_id, medication_time);

CREATE INDEX IF NOT EXISTS idx_dose_records_user_scheduled
    ON public.dose_records (user_id, scheduled_at DESC);

CREATE INDEX IF NOT EXISTS idx_dose_records_user_status_scheduled
    ON public.dose_records (user_id, status, scheduled_at);

CREATE INDEX IF NOT EXISTS idx_conversations_user_updated
    ON public.conversations (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_chat_messages_conv_created
    ON public.chat_messages (conversation_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_symptom_records_user_reported
    ON public.symptom_records (user_id, reported_at DESC);

CREATE INDEX IF NOT EXISTS idx_symptom_assoc_record
    ON public.symptom_associations (symptom_record_id);

CREATE INDEX IF NOT EXISTS idx_reminder_jobs_user_scheduled
    ON public.reminder_jobs (user_id, scheduled_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_created
    ON public.notifications (user_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_health_reports_user_created
    ON public.health_reports (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_consultations_user_preferred
    ON public.consultations (user_id, preferred_at DESC);

-- Prevent ownership tampering on UPDATE for user-owned records
CREATE OR REPLACE FUNCTION public.prevent_user_id_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
        RAISE EXCEPTION 'Changing user_id ownership is forbidden';
    END IF;
    RETURN NEW;
END;
$$;

DO $$
DECLARE
    tbl TEXT;
    user_tables TEXT[] := ARRAY[
        'medicines',
        'medical_documents',
        'ocr_extractions',
        'medication_schedules',
        'schedule_times',
        'dose_records',
        'conversations',
        'chat_messages',
        'symptom_records',
        'symptom_associations',
        'reminder_preferences',
        'reminder_jobs',
        'notifications',
        'health_reports',
        'consultations'
    ];
BEGIN
    FOREACH tbl IN ARRAY user_tables LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_immutable_user ON public.%I', tbl, tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_%I_immutable_user BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change()',
            tbl, tbl
        );
    END LOOP;
END
$$;

-- Defense-in-depth trigger preventing non-worker writes to reminder delivery state
CREATE OR REPLACE FUNCTION public.guard_reminder_jobs_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, auth
AS $$
BEGIN
    IF COALESCE(auth.role(), '') = 'authenticated' THEN
        RAISE EXCEPTION 'Authenticated clients cannot directly mutate reminder delivery jobs';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reminder_jobs_guard_writes ON public.reminder_jobs;
CREATE TRIGGER trg_reminder_jobs_guard_writes
    BEFORE INSERT OR UPDATE ON public.reminder_jobs
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_reminder_jobs_privileged_fields();
