-- Migration 002: Medicines, medical documents, and OCR review schema

CREATE TABLE IF NOT EXISTS public.medicines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    medicine_name TEXT NOT NULL CHECK (char_length(btrim(medicine_name)) BETWEEN 1 AND 180),
    generic_name TEXT NULL CHECK (generic_name IS NULL OR char_length(btrim(generic_name)) <= 180),
    strength TEXT NULL CHECK (strength IS NULL OR char_length(btrim(strength)) <= 80),
    medicine_form TEXT NOT NULL DEFAULT 'Tablet' CHECK (char_length(btrim(medicine_form)) BETWEEN 1 AND 60),
    prescribed_dosage TEXT NULL CHECK (prescribed_dosage IS NULL OR char_length(btrim(prescribed_dosage)) <= 160),
    prescribed_by TEXT NULL CHECK (prescribed_by IS NULL OR char_length(btrim(prescribed_by)) <= 160),
    purpose TEXT NULL CHECK (purpose IS NULL OR char_length(btrim(purpose)) <= 240),
    start_date DATE NULL,
    end_date DATE NULL,
    instructions TEXT NULL,
    source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'ocr_confirmed')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_medicines_date_range CHECK (
        end_date IS NULL OR start_date IS NULL OR end_date >= start_date
    ),
    CONSTRAINT uq_medicines_id_user UNIQUE (id, user_id)
);

CREATE TABLE IF NOT EXISTS public.medical_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    original_filename TEXT NOT NULL CHECK (char_length(btrim(original_filename)) BETWEEN 1 AND 255),
    storage_path TEXT NOT NULL UNIQUE CHECK (
        storage_path ~ '^[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}/.+$'
    ),
    mime_type TEXT NOT NULL CHECK (
        mime_type IN ('image/jpeg', 'image/png', 'application/pdf')
    ),
    file_size BIGINT NOT NULL CHECK (file_size > 0 AND file_size <= 10485760),
    processing_status TEXT NOT NULL DEFAULT 'uploaded' CHECK (
        processing_status IN ('uploaded', 'processing', 'extracted', 'failed')
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_medical_documents_id_user UNIQUE (id, user_id)
);

-- Unconfirmed OCR extractions remain isolated here; medicines are only inserted upon explicit user review.
CREATE TABLE IF NOT EXISTS public.ocr_extractions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    document_id UUID NOT NULL,
    extracted_data JSONB NOT NULL DEFAULT '[]'::jsonb,
    review_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        review_status IN ('pending', 'accepted', 'rejected', 'partially_accepted')
    ),
    confirmed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_ocr_confirmed_at CHECK (
        (review_status = 'pending' AND confirmed_at IS NULL)
        OR review_status IN ('accepted', 'rejected', 'partially_accepted')
    ),
    CONSTRAINT fk_ocr_document_owner FOREIGN KEY (document_id, user_id)
        REFERENCES public.medical_documents (id, user_id) ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_medicines_set_updated_at ON public.medicines;
CREATE TRIGGER trg_medicines_set_updated_at
    BEFORE UPDATE ON public.medicines
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_ocr_extractions_set_updated_at ON public.ocr_extractions;
CREATE TRIGGER trg_ocr_extractions_set_updated_at
    BEFORE UPDATE ON public.ocr_extractions
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
