-- Migration 012: Schedule status support ('cancelled') and dose snapshot/audit columns
-- Non-destructive additive migration preserving all existing schedules and dose history.

-- 1. Allow 'cancelled' schedule lifecycle status alongside active/paused/upcoming/completed/archived
ALTER TABLE public.medication_schedules
    DROP CONSTRAINT IF EXISTS medication_schedules_status_check;

ALTER TABLE public.medication_schedules
    ADD CONSTRAINT medication_schedules_status_check
    CHECK (status IN ('active', 'paused', 'upcoming', 'completed', 'cancelled', 'archived'));

-- 2. Add historical snapshots and status correction audit trail columns to dose_records
ALTER TABLE public.dose_records
    ADD COLUMN IF NOT EXISTS medicine_name_snapshot TEXT NULL,
    ADD COLUMN IF NOT EXISTS strength_snapshot TEXT NULL,
    ADD COLUMN IF NOT EXISTS medicine_form_snapshot TEXT NULL,
    ADD COLUMN IF NOT EXISTS prescribed_dosage_snapshot TEXT NULL,
    ADD COLUMN IF NOT EXISTS food_instruction_snapshot TEXT NULL,
    ADD COLUMN IF NOT EXISTS corrected_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS status_history JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 3. Helpful query indexes for background status transitions and history retrieval
CREATE INDEX IF NOT EXISTS idx_dose_records_status_scheduled_at
    ON public.dose_records (status, scheduled_at);

CREATE INDEX IF NOT EXISTS idx_dose_records_user_medicine_scheduled
    ON public.dose_records (user_id, medicine_id, scheduled_at DESC);

CREATE INDEX IF NOT EXISTS idx_schedules_status_end_date
    ON public.medication_schedules (status, end_date)
    WHERE end_date IS NOT NULL;
