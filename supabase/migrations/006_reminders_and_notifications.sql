-- Migration 006: Reminder preferences, reminder delivery jobs, and notifications

CREATE TABLE IF NOT EXISTS public.reminder_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    website_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    whatsapp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    whatsapp_phone TEXT NULL CHECK (
        whatsapp_phone IS NULL
        OR whatsapp_phone ~ '^\+?[0-9][0-9\s\-()]{6,19}$'
    ),
    whatsapp_consent BOOLEAN NOT NULL DEFAULT FALSE,
    reminder_lead_minutes INTEGER NOT NULL DEFAULT 15 CHECK (
        reminder_lead_minutes BETWEEN 0 AND 180
    ),
    missed_dose_grace_minutes INTEGER NOT NULL DEFAULT 60 CHECK (
        missed_dose_grace_minutes BETWEEN 5 AND 720
    ),
    timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata' CHECK (
        char_length(btrim(timezone)) BETWEEN 2 AND 64
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_whatsapp_consent_required CHECK (
        whatsapp_enabled = FALSE
        OR (whatsapp_consent = TRUE AND whatsapp_phone IS NOT NULL)
    )
);

CREATE TABLE IF NOT EXISTS public.reminder_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    dose_record_id UUID NOT NULL,
    delivery_channel TEXT NOT NULL CHECK (
        delivery_channel IN ('website', 'whatsapp', 'email')
    ),
    scheduled_at TIMESTAMPTZ NOT NULL,
    delivery_status TEXT NOT NULL DEFAULT 'queued' CHECK (
        delivery_status IN ('queued', 'sent', 'delivered', 'failed', 'cancelled')
    ),
    attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    provider_message_id TEXT NULL,
    idempotency_key TEXT NOT NULL UNIQUE CHECK (
        char_length(btrim(idempotency_key)) BETWEEN 8 AND 160
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT fk_reminder_jobs_dose_owner FOREIGN KEY (dose_record_id, user_id)
        REFERENCES public.dose_records (id, user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 180),
    message TEXT NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 1000),
    notification_type TEXT NOT NULL DEFAULT 'reminder' CHECK (
        notification_type IN ('reminder', 'missed_dose', 'consultation', 'preferences', 'system')
    ),
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_reminder_preferences_set_updated_at ON public.reminder_preferences;
CREATE TRIGGER trg_reminder_preferences_set_updated_at
    BEFORE UPDATE ON public.reminder_preferences
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_reminder_jobs_set_updated_at ON public.reminder_jobs;
CREATE TRIGGER trg_reminder_jobs_set_updated_at
    BEFORE UPDATE ON public.reminder_jobs
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
