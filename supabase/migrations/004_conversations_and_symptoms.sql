-- Migration 004: AI conversations, chat messages, symptoms, and associations

CREATE TABLE IF NOT EXISTS public.conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT 'New Conversation' CHECK (
        char_length(btrim(title)) BETWEEN 1 AND 200
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_conversations_id_user UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS public.chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    conversation_id UUID NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL CHECK (char_length(btrim(content)) >= 1),
    processing_status TEXT NOT NULL DEFAULT 'completed' CHECK (
        processing_status IN ('sent', 'pending', 'completed', 'stopped', 'failed')
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_chat_messages_id_user UNIQUE (id, user_id),
    CONSTRAINT fk_chat_messages_conversation_owner FOREIGN KEY (conversation_id, user_id)
        REFERENCES public.conversations (id, user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.symptom_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    conversation_id UUID NULL REFERENCES public.conversations(id) ON DELETE SET NULL,
    source_message_id UUID NULL REFERENCES public.chat_messages(id) ON DELETE SET NULL,
    symptom_name TEXT NOT NULL CHECK (char_length(btrim(symptom_name)) BETWEEN 1 AND 180),
    original_description TEXT NULL,
    summary TEXT NULL,
    severity TEXT NOT NULL DEFAULT 'Not specified' CHECK (
        severity IN ('Mild', 'Moderate', 'Severe', 'Not specified')
    ),
    onset TEXT NULL CHECK (onset IS NULL OR char_length(btrim(onset)) <= 160),
    duration TEXT NULL CHECK (duration IS NULL OR char_length(btrim(duration)) <= 160),
    reported_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    confirmation_status TEXT NOT NULL DEFAULT 'confirmed' CHECK (
        confirmation_status IN ('draft', 'confirmed', 'discarded')
    ),
    resolution_status TEXT NOT NULL DEFAULT 'ongoing' CHECK (
        resolution_status IN ('ongoing', 'resolved')
    ),
    resolved_at TIMESTAMPTZ NULL,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_symptom_records_id_user UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS public.symptom_associations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    symptom_record_id UUID NOT NULL,
    medicine_id UUID NULL REFERENCES public.medicines(id) ON DELETE SET NULL,
    matched_symptom TEXT NOT NULL CHECK (char_length(btrim(matched_symptom)) BETWEEN 1 AND 180),
    association_source TEXT NOT NULL DEFAULT 'SIDER' CHECK (
        char_length(btrim(association_source)) BETWEEN 1 AND 80
    ),
    source_version TEXT NULL CHECK (source_version IS NULL OR char_length(btrim(source_version)) <= 60),
    medicine_name_snapshot TEXT NOT NULL CHECK (
        char_length(btrim(medicine_name_snapshot)) BETWEEN 1 AND 180
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT fk_sym_assoc_record_owner FOREIGN KEY (symptom_record_id, user_id)
        REFERENCES public.symptom_records (id, user_id) ON DELETE CASCADE
);

-- Prevent cross-user links while retaining historical rows when conversations/medicines are deleted
CREATE OR REPLACE FUNCTION public.validate_symptom_record_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NEW.conversation_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.conversations c
            WHERE c.id = NEW.conversation_id AND c.user_id = NEW.user_id
        ) THEN
            RAISE EXCEPTION 'conversation_id does not belong to user';
        END IF;
    END IF;

    IF NEW.source_message_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.chat_messages m
            WHERE m.id = NEW.source_message_id
              AND m.user_id = NEW.user_id
              AND (NEW.conversation_id IS NULL OR m.conversation_id = NEW.conversation_id)
        ) THEN
            RAISE EXCEPTION 'source_message_id does not belong to user or conversation';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_symptom_association_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NEW.medicine_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.medicines m
            WHERE m.id = NEW.medicine_id AND m.user_id = NEW.user_id
        ) THEN
            RAISE EXCEPTION 'medicine_id does not belong to user';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_symptom_records_validate_owner ON public.symptom_records;
CREATE TRIGGER trg_symptom_records_validate_owner
    BEFORE INSERT OR UPDATE ON public.symptom_records
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_symptom_record_ownership();

DROP TRIGGER IF EXISTS trg_symptom_associations_validate_owner ON public.symptom_associations;
CREATE TRIGGER trg_symptom_associations_validate_owner
    BEFORE INSERT OR UPDATE ON public.symptom_associations
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_symptom_association_ownership();

DROP TRIGGER IF EXISTS trg_conversations_set_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_set_updated_at
    BEFORE UPDATE ON public.conversations
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_symptom_records_set_updated_at ON public.symptom_records;
CREATE TRIGGER trg_symptom_records_set_updated_at
    BEFORE UPDATE ON public.symptom_records
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
