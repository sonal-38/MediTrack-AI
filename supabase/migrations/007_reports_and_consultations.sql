-- Migration 007: Exportable health reports and consultation preparation records

CREATE TABLE IF NOT EXISTS public.health_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    selected_sections JSONB NOT NULL DEFAULT '{}'::jsonb,
    report_snapshot JSONB NOT NULL,
    storage_path TEXT NULL UNIQUE CHECK (
        storage_path IS NULL
        OR storage_path ~ '^[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}/.+$'
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_health_reports_date_range CHECK (end_date >= start_date),
    CONSTRAINT uq_health_reports_id_user UNIQUE (id, user_id)
);

-- Unconfirmed consultation plans must remain distinguishable from confirmed clinical bookings.
CREATE TABLE IF NOT EXISTS public.consultations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    doctor_name TEXT NOT NULL CHECK (char_length(btrim(doctor_name)) BETWEEN 1 AND 180),
    specialization TEXT NOT NULL CHECK (char_length(btrim(specialization)) BETWEEN 1 AND 120),
    clinic_name TEXT NULL CHECK (clinic_name IS NULL OR char_length(btrim(clinic_name)) <= 200),
    consultation_type TEXT NOT NULL DEFAULT 'In-person' CHECK (
        consultation_type IN ('In-person', 'Video', 'Phone')
    ),
    preferred_at TIMESTAMPTZ NOT NULL,
    reason TEXT NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 1 AND 1000),
    report_id UUID NULL REFERENCES public.health_reports(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'demo_request_saved' CHECK (
        status IN (
            'draft',
            'demo_request_saved',
            'user_confirmed_appointment',
            'completed',
            'cancelled'
        )
    ),
    notes TEXT NULL,
    follow_up_date DATE NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Guard against attaching another user's private health report to a consultation
CREATE OR REPLACE FUNCTION public.validate_consultation_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    IF NEW.report_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.health_reports r
            WHERE r.id = NEW.report_id AND r.user_id = NEW.user_id
        ) THEN
            RAISE EXCEPTION 'report_id does not belong to user';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_consultations_validate_owner ON public.consultations;
CREATE TRIGGER trg_consultations_validate_owner
    BEFORE INSERT OR UPDATE ON public.consultations
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_consultation_ownership();

DROP TRIGGER IF EXISTS trg_consultations_set_updated_at ON public.consultations;
CREATE TRIGGER trg_consultations_set_updated_at
    BEFORE UPDATE ON public.consultations
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
