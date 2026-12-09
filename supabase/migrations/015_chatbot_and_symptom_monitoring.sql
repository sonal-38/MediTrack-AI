-- Migration 015: Phase 13 Conversational AI, Symptom Monitoring & Audit Trail
-- Refines tables from 004_conversations_and_symptoms.sql idempotently without dropping data.

-- 1. Conversations archival status
ALTER TABLE public.conversations
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

ALTER TABLE public.conversations
    DROP CONSTRAINT IF EXISTS chk_conversations_status;
ALTER TABLE public.conversations
    ADD CONSTRAINT chk_conversations_status CHECK (status IN ('active', 'archived'));

CREATE INDEX IF NOT EXISTS idx_conversations_user_status_updated
    ON public.conversations (user_id, status, updated_at DESC);

-- 2. Chat messages structured metadata & idempotency
ALTER TABLE public.chat_messages
    ADD COLUMN IF NOT EXISTS message_type TEXT NOT NULL DEFAULT 'text',
    ADD COLUMN IF NOT EXISTS structured_data JSONB NULL,
    ADD COLUMN IF NOT EXISTS client_message_id TEXT NULL;

ALTER TABLE public.chat_messages
    DROP CONSTRAINT IF EXISTS chk_chat_messages_type;
ALTER TABLE public.chat_messages
    ADD CONSTRAINT chk_chat_messages_type CHECK (
        message_type IN (
            'text',
            'symptom_extraction',
            'medication_association',
            'safety_guidance',
            'follow_up'
        )
    );

CREATE UNIQUE INDEX IF NOT EXISTS uq_chat_messages_user_conv_client_id
    ON public.chat_messages (user_id, conversation_id, client_message_id)
    WHERE client_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_chat_messages_conv_created
    ON public.chat_messages (conversation_id, created_at ASC);

-- 3. Symptom records normalized SIDER & Phase 13 fields
ALTER TABLE public.symptom_records
    ADD COLUMN IF NOT EXISTS normalized_symptom_name TEXT NULL,
    ADD COLUMN IF NOT EXISTS side_effect_id UUID NULL REFERENCES public.side_effect_catalog(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS onset_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS onset_description TEXT NULL,
    ADD COLUMN IF NOT EXISTS duration_description TEXT NULL;

-- Replace legacy severity/resolution check constraints safely
ALTER TABLE public.symptom_records
    DROP CONSTRAINT IF EXISTS symptom_records_severity_check;
ALTER TABLE public.symptom_records
    ADD CONSTRAINT symptom_records_severity_check CHECK (
        severity IN ('mild', 'moderate', 'severe', 'unknown', 'Mild', 'Moderate', 'Severe', 'Not specified')
    );

ALTER TABLE public.symptom_records
    DROP CONSTRAINT IF EXISTS symptom_records_resolution_status_check;
ALTER TABLE public.symptom_records
    ADD CONSTRAINT symptom_records_resolution_status_check CHECK (
        resolution_status IN ('ongoing', 'improving', 'resolved', 'unknown')
    );

CREATE INDEX IF NOT EXISTS idx_symptom_records_user_status_reported
    ON public.symptom_records (user_id, confirmation_status, resolution_status, reported_at DESC);

CREATE INDEX IF NOT EXISTS idx_symptom_records_conversation
    ON public.symptom_records (user_id, conversation_id)
    WHERE conversation_id IS NOT NULL;

-- 4. Symptom associations SIDER snapshots
ALTER TABLE public.symptom_associations
    ADD COLUMN IF NOT EXISTS drug_catalog_id UUID NULL REFERENCES public.drug_catalog(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS association_id UUID NULL REFERENCES public.drug_side_effects(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS frequency_evidence_snapshot JSONB NULL,
    ADD COLUMN IF NOT EXISTS dataset_source TEXT NOT NULL DEFAULT 'SIDER',
    ADD COLUMN IF NOT EXISTS dataset_version TEXT NOT NULL DEFAULT '4.1',
    ADD COLUMN IF NOT EXISTS matched_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now());

CREATE INDEX IF NOT EXISTS idx_symptom_associations_record
    ON public.symptom_associations (user_id, symptom_record_id);

-- 5. Symptom updates audit trail
CREATE TABLE IF NOT EXISTS public.symptom_updates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    symptom_record_id UUID NOT NULL,
    source_message_id UUID NULL REFERENCES public.chat_messages(id) ON DELETE SET NULL,
    previous_values JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_values JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT fk_symptom_updates_record_owner FOREIGN KEY (symptom_record_id, user_id)
        REFERENCES public.symptom_records (id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_symptom_updates_record_created
    ON public.symptom_updates (user_id, symptom_record_id, created_at DESC);

ALTER TABLE public.symptom_updates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own symptom updates" ON public.symptom_updates;
CREATE POLICY "Users can view own symptom updates"
    ON public.symptom_updates FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own symptom updates" ON public.symptom_updates;
CREATE POLICY "Users can insert own symptom updates"
    ON public.symptom_updates FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);
