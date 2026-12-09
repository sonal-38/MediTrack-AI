-- Migration 013: Refine medical_documents, ocr_extractions, and idempotent OCR medicine confirmation

-- 1. medical_documents enhancements: document_type, updated_at, and 'completed' status
ALTER TABLE public.medical_documents
    ADD COLUMN IF NOT EXISTS document_type TEXT NOT NULL DEFAULT 'unknown';

ALTER TABLE public.medical_documents
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now());

UPDATE public.medical_documents
SET processing_status = 'completed'
WHERE processing_status = 'extracted';

ALTER TABLE public.medical_documents
    DROP CONSTRAINT IF EXISTS medical_documents_document_type_check;
ALTER TABLE public.medical_documents
    ADD CONSTRAINT medical_documents_document_type_check
    CHECK (document_type IN ('prescription', 'medical_bill', 'unknown'));

ALTER TABLE public.medical_documents
    DROP CONSTRAINT IF EXISTS medical_documents_processing_status_check;
ALTER TABLE public.medical_documents
    ADD CONSTRAINT medical_documents_processing_status_check
    CHECK (processing_status IN ('uploaded', 'processing', 'completed', 'failed'));

DROP TRIGGER IF EXISTS trg_medical_documents_set_updated_at ON public.medical_documents;
CREATE TRIGGER trg_medical_documents_set_updated_at
    BEFORE UPDATE ON public.medical_documents
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- 2. ocr_extractions enhancements: model_name, error_code, and standardized review_status values
ALTER TABLE public.ocr_extractions
    ADD COLUMN IF NOT EXISTS model_name TEXT NULL,
    ADD COLUMN IF NOT EXISTS error_code TEXT NULL;

UPDATE public.ocr_extractions
SET review_status = CASE
    WHEN review_status = 'pending' THEN 'pending_review'
    WHEN review_status = 'partially_accepted' THEN 'partially_confirmed'
    WHEN review_status = 'accepted' THEN 'confirmed'
    ELSE review_status
END;

ALTER TABLE public.ocr_extractions
    DROP CONSTRAINT IF EXISTS chk_ocr_confirmed_at;
ALTER TABLE public.ocr_extractions
    DROP CONSTRAINT IF EXISTS ocr_extractions_review_status_check;

ALTER TABLE public.ocr_extractions
    ALTER COLUMN review_status SET DEFAULT 'pending_review';

ALTER TABLE public.ocr_extractions
    ADD CONSTRAINT ocr_extractions_review_status_check
    CHECK (review_status IN ('pending_review', 'partially_confirmed', 'confirmed', 'rejected'));

ALTER TABLE public.ocr_extractions
    ADD CONSTRAINT chk_ocr_confirmed_at CHECK (
        (review_status = 'pending_review' AND confirmed_at IS NULL)
        OR review_status IN ('partially_confirmed', 'confirmed', 'rejected')
    );

-- 3. Idempotent OCR medicine confirmation references & unique guard
ALTER TABLE public.medicines
    ADD COLUMN IF NOT EXISTS ocr_extraction_id UUID NULL,
    ADD COLUMN IF NOT EXISTS ocr_item_id TEXT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_medicines_ocr_item_idempotent
    ON public.medicines (user_id, ocr_extraction_id, ocr_item_id)
    WHERE ocr_extraction_id IS NOT NULL AND ocr_item_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_medical_documents_user_created
    ON public.medical_documents (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ocr_extractions_document_user
    ON public.ocr_extractions (document_id, user_id, created_at DESC);
