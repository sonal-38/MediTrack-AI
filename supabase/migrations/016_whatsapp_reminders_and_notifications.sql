-- Migration 016: Phase 14 Two-Way WhatsApp Reminders, Phone Verification & Website Notifications
-- Extends 003_schedules_and_doses.sql and 006_reminders_and_notifications.sql idempotently.

-- 1. Extend reminder_preferences for verified WhatsApp ownership & privacy controls
ALTER TABLE public.reminder_preferences
    ADD COLUMN IF NOT EXISTS whatsapp_phone_number TEXT NULL,
    ADD COLUMN IF NOT EXISTS whatsapp_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS whatsapp_verified_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS whatsapp_consent_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS consent_revoked_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS website_notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS include_medicine_names BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.reminder_preferences
    DROP CONSTRAINT IF EXISTS chk_whatsapp_consent_required;
ALTER TABLE public.reminder_preferences
    ADD CONSTRAINT chk_whatsapp_consent_required CHECK (
        whatsapp_enabled = FALSE
        OR (
            whatsapp_consent = TRUE
            AND whatsapp_verified = TRUE
            AND whatsapp_phone_number IS NOT NULL
        )
    );

-- Prevent two accounts from claiming the same verified WhatsApp number
CREATE UNIQUE INDEX IF NOT EXISTS uq_reminder_prefs_verified_phone
    ON public.reminder_preferences (whatsapp_phone_number)
    WHERE whatsapp_verified = TRUE AND whatsapp_phone_number IS NOT NULL;

-- 2. Phone verification records (never store plaintext OTPs)
CREATE TABLE IF NOT EXISTS public.phone_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    phone_number TEXT NOT NULL CHECK (phone_number ~ '^\+[1-9][0-9]{6,14}$'),
    verification_code_hash TEXT NOT NULL CHECK (char_length(verification_code_hash) >= 32),
    expires_at TIMESTAMPTZ NOT NULL,
    attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        verification_status IN ('pending', 'verified', 'expired', 'failed', 'cancelled')
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_phone_verifications_user_created
    ON public.phone_verifications (user_id, created_at DESC);

ALTER TABLE public.phone_verifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own phone verifications" ON public.phone_verifications;
CREATE POLICY "Users can view own phone verifications"
    ON public.phone_verifications FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own phone verifications" ON public.phone_verifications;
CREATE POLICY "Users can insert own phone verifications"
    ON public.phone_verifications FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own phone verifications" ON public.phone_verifications;
CREATE POLICY "Users can update own phone verifications"
    ON public.phone_verifications FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 3. Grouped WhatsApp reminder batches
CREATE TABLE IF NOT EXISTS public.whatsapp_reminders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    scheduled_at TIMESTAMPTZ NOT NULL,
    reminder_code TEXT NOT NULL CHECK (char_length(btrim(reminder_code)) BETWEEN 3 AND 16),
    recipient_phone TEXT NOT NULL CHECK (recipient_phone ~ '^\+[1-9][0-9]{6,14}$'),
    twilio_message_sid TEXT NULL UNIQUE,
    delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        delivery_status IN ('pending', 'queued', 'sent', 'delivered', 'read', 'failed', 'undelivered', 'cancelled')
    ),
    sent_at TIMESTAMPTZ NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_whatsapp_reminders_id_user UNIQUE (id, user_id),
    CONSTRAINT uq_whatsapp_reminders_user_scheduled UNIQUE (user_id, scheduled_at)
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_reminders_user_code
    ON public.whatsapp_reminders (user_id, reminder_code, expires_at DESC);

DROP TRIGGER IF EXISTS trg_whatsapp_reminders_set_updated_at ON public.whatsapp_reminders;
CREATE TRIGGER trg_whatsapp_reminders_set_updated_at
    BEFORE UPDATE ON public.whatsapp_reminders
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.whatsapp_reminders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own whatsapp reminders" ON public.whatsapp_reminders;
CREATE POLICY "Users can view own whatsapp reminders"
    ON public.whatsapp_reminders FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- 4. Numbered WhatsApp reminder items (permanent item_number -> dose_id mapping)
CREATE TABLE IF NOT EXISTS public.whatsapp_reminder_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reminder_id UUID NOT NULL,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    dose_id UUID NOT NULL,
    item_number INTEGER NOT NULL CHECK (item_number >= 1),
    medicine_name_snapshot TEXT NOT NULL CHECK (char_length(btrim(medicine_name_snapshot)) BETWEEN 1 AND 180),
    response_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        response_status IN ('pending', 'taken', 'not_taken_yet', 'skipped', 'expired')
    ),
    responded_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_whatsapp_item_number UNIQUE (reminder_id, item_number),
    CONSTRAINT uq_whatsapp_item_dose UNIQUE (reminder_id, dose_id),
    CONSTRAINT fk_whatsapp_item_reminder_owner FOREIGN KEY (reminder_id, user_id)
        REFERENCES public.whatsapp_reminders (id, user_id) ON DELETE CASCADE,
    CONSTRAINT fk_whatsapp_item_dose_owner FOREIGN KEY (dose_id, user_id)
        REFERENCES public.dose_records (id, user_id) ON DELETE CASCADE
);

ALTER TABLE public.whatsapp_reminder_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own whatsapp reminder items" ON public.whatsapp_reminder_items;
CREATE POLICY "Users can view own whatsapp reminder items"
    ON public.whatsapp_reminder_items FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- 5. Incoming WhatsApp webhook messages (minimal retention, unique MessageSid idempotency)
CREATE TABLE IF NOT EXISTS public.incoming_whatsapp_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    twilio_message_sid TEXT NOT NULL UNIQUE,
    reminder_id UUID NULL REFERENCES public.whatsapp_reminders(id) ON DELETE SET NULL,
    processing_status TEXT NOT NULL DEFAULT 'received' CHECK (
        processing_status IN ('received', 'processed', 'ignored', 'failed')
    ),
    received_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    processed_at TIMESTAMPTZ NULL,
    error_code TEXT NULL CHECK (error_code IS NULL OR char_length(btrim(error_code)) <= 64)
);

CREATE INDEX IF NOT EXISTS idx_incoming_whatsapp_user_received
    ON public.incoming_whatsapp_messages (user_id, received_at DESC);

ALTER TABLE public.incoming_whatsapp_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own incoming whatsapp metadata" ON public.incoming_whatsapp_messages;
CREATE POLICY "Users can view own incoming whatsapp metadata"
    ON public.incoming_whatsapp_messages FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- 6. Extend dose_records with confirmation metadata (preserving actual_taken_at separately)
ALTER TABLE public.dose_records
    ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS confirmation_source TEXT NULL;

ALTER TABLE public.dose_records
    DROP CONSTRAINT IF EXISTS chk_dose_confirmation_source;
ALTER TABLE public.dose_records
    ADD CONSTRAINT chk_dose_confirmation_source CHECK (
        confirmation_source IS NULL OR confirmation_source IN ('website', 'whatsapp')
    );

-- 7. Extend reminder_jobs for atomic job claiming, leases, retries, and batch linking
ALTER TABLE public.reminder_jobs
    ADD COLUMN IF NOT EXISTS reminder_batch_id UUID NULL REFERENCES public.whatsapp_reminders(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS last_error_code TEXT NULL;

ALTER TABLE public.reminder_jobs
    DROP CONSTRAINT IF EXISTS reminder_jobs_delivery_status_check;
ALTER TABLE public.reminder_jobs
    ADD CONSTRAINT reminder_jobs_delivery_status_check CHECK (
        delivery_status IN (
            'pending',
            'queued',
            'processing',
            'submitted',
            'sent',
            'delivered',
            'read',
            'failed',
            'undelivered',
            'cancelled'
        )
    );

CREATE INDEX IF NOT EXISTS idx_reminder_jobs_dispatch_queue
    ON public.reminder_jobs (delivery_channel, delivery_status, scheduled_at, next_retry_at);

-- 8. Extend notifications for persistent website alerts and idempotency
ALTER TABLE public.notifications
    ADD COLUMN IF NOT EXISTS related_entity_type TEXT NULL,
    ADD COLUMN IF NOT EXISTS related_entity_id UUID NULL,
    ADD COLUMN IF NOT EXISTS action_url TEXT NULL,
    ADD COLUMN IF NOT EXISTS idempotency_key TEXT NULL;

ALTER TABLE public.notifications
    DROP CONSTRAINT IF EXISTS notifications_notification_type_check;
ALTER TABLE public.notifications
    ADD CONSTRAINT notifications_notification_type_check CHECK (
        notification_type IN (
            'reminder',
            'upcoming_medication',
            'medication_confirmation',
            'missed_dose',
            'whatsapp_failure',
            'consultation',
            'preferences',
            'system'
        )
    );

CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_user_idempotency
    ON public.notifications (user_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_created
    ON public.notifications (user_id, is_read, created_at DESC);

-- Enable UPDATE on notifications for authenticated users (mark as read)
DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Users can update own notifications"
    ON public.notifications FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 9. Enable Supabase Realtime publication for authorized dose_records & notifications
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.dose_records;
EXCEPTION WHEN duplicate_object THEN
    NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN
    NULL;
END $$;
