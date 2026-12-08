-- Migration 011: Non-destructive medicine search, source, and deletion-check indexes

-- Fast per-user summary counts by source ('manual' vs 'ocr_confirmed')
CREATE INDEX IF NOT EXISTS idx_medicines_user_source
    ON public.medicines (user_id, source);

-- Case-insensitive medicine name / duplicate check lookup per user
CREATE INDEX IF NOT EXISTS idx_medicines_user_name_lower
    ON public.medicines (user_id, LOWER(medicine_name));

-- Fast lookup when verifying whether symptom associations reference a medicine before deletion
CREATE INDEX IF NOT EXISTS idx_symptom_associations_user_medicine
    ON public.symptom_associations (user_id, medicine_id)
    WHERE medicine_id IS NOT NULL;
