-- Migration 003: Medication schedules, timings, and historical dose records

CREATE TABLE IF NOT EXISTS public.medication_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    medicine_id UUID NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NULL,
    selected_days TEXT[] NOT NULL CHECK (
        cardinality(selected_days) >= 1
        AND selected_days <@ ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']::TEXT[]
    ),
    timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata' CHECK (
        char_length(btrim(timezone)) BETWEEN 2 AND 64
    ),
    status TEXT NOT NULL DEFAULT 'active' CHECK (
        status IN ('active', 'paused', 'upcoming', 'completed', 'archived')
    ),
    reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_schedules_date_range CHECK (
        end_date IS NULL OR end_date >= start_date
    ),
    CONSTRAINT uq_schedules_id_user UNIQUE (id, user_id),
    CONSTRAINT fk_schedules_medicine_owner FOREIGN KEY (medicine_id, user_id)
        REFERENCES public.medicines (id, user_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.schedule_times (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    schedule_id UUID NOT NULL,
    medication_time TIME NOT NULL,
    prescribed_dosage TEXT NULL CHECK (prescribed_dosage IS NULL OR char_length(btrim(prescribed_dosage)) <= 160),
    food_instruction TEXT NULL CHECK (food_instruction IS NULL OR char_length(btrim(food_instruction)) <= 120),
    notes TEXT NULL,
    CONSTRAINT uq_schedule_times_id_user UNIQUE (id, user_id),
    CONSTRAINT uq_schedule_time_per_schedule UNIQUE (schedule_id, medication_time),
    CONSTRAINT fk_schedule_times_owner FOREIGN KEY (schedule_id, user_id)
        REFERENCES public.medication_schedules (id, user_id) ON DELETE CASCADE
);

-- Historical dose_records are preserved across schedule updates/archival via RESTRICT on schedule_id
-- and SET NULL on replaced schedule_time_id rows.
CREATE TABLE IF NOT EXISTS public.dose_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    medicine_id UUID NOT NULL,
    schedule_id UUID NULL,
    schedule_time_id UUID NULL REFERENCES public.schedule_times(id) ON DELETE SET NULL,
    scheduled_at TIMESTAMPTZ NOT NULL,
    actual_taken_at TIMESTAMPTZ NULL,
    status TEXT NOT NULL DEFAULT 'upcoming' CHECK (
        status IN ('upcoming', 'pending', 'taken', 'skipped', 'missed', 'cancelled')
    ),
    skip_reason TEXT NULL CHECK (skip_reason IS NULL OR char_length(btrim(skip_reason)) <= 240),
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_dose_records_id_user UNIQUE (id, user_id),
    CONSTRAINT uq_dose_records_unique_slot UNIQUE (user_id, schedule_time_id, scheduled_at),
    CONSTRAINT fk_dose_medicine_owner FOREIGN KEY (medicine_id, user_id)
        REFERENCES public.medicines (id, user_id) ON DELETE RESTRICT,
    CONSTRAINT fk_dose_schedule_owner FOREIGN KEY (schedule_id, user_id)
        REFERENCES public.medication_schedules (id, user_id) ON DELETE RESTRICT
);

-- Prevent cross-user schedule_time_id assignment while allowing NULL after slot edits
CREATE OR REPLACE FUNCTION public.validate_dose_record_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NEW.schedule_time_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1
            FROM public.schedule_times st
            WHERE st.id = NEW.schedule_time_id
              AND st.user_id = NEW.user_id
              AND (NEW.schedule_id IS NULL OR st.schedule_id = NEW.schedule_id)
        ) THEN
            RAISE EXCEPTION 'schedule_time_id does not belong to user or schedule';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_dose_records_validate_owner ON public.dose_records;
CREATE TRIGGER trg_dose_records_validate_owner
    BEFORE INSERT OR UPDATE ON public.dose_records
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_dose_record_ownership();

DROP TRIGGER IF EXISTS trg_medication_schedules_set_updated_at ON public.medication_schedules;
CREATE TRIGGER trg_medication_schedules_set_updated_at
    BEFORE UPDATE ON public.medication_schedules
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_dose_records_set_updated_at ON public.dose_records;
CREATE TRIGGER trg_dose_records_set_updated_at
    BEFORE UPDATE ON public.dose_records
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
