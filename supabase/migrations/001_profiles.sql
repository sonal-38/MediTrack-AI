-- Migration 001: User profiles table and secure registration trigger

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 120),
    phone_number TEXT NULL CHECK (
        phone_number IS NULL
        OR phone_number ~ '^\+?[0-9][0-9\s\-()]{6,19}$'
    ),
    date_of_birth DATE NULL CHECK (
        date_of_birth IS NULL
        OR (date_of_birth >= DATE '1900-01-01' AND date_of_birth <= CURRENT_DATE)
    ),
    timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata' CHECK (
        char_length(btrim(timezone)) BETWEEN 2 AND 64
    ),
    preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (
        preferred_language ~ '^[a-z]{2}(-[A-Z]{2})?$'
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Keep updated_at current on profile modifications
DROP TRIGGER IF EXISTS trg_profiles_set_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_set_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- Initialize public.profiles automatically after Supabase Auth user registration.
-- Uses SECURITY DEFINER with a fixed search_path and validates metadata before insert.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog
AS $$
DECLARE
    v_meta JSONB := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);
    v_full_name TEXT;
    v_phone TEXT;
    v_dob DATE;
    v_timezone TEXT;
    v_language TEXT;
BEGIN
    v_full_name := NULLIF(btrim(COALESCE(v_meta ->> 'full_name', v_meta ->> 'name', '')), '');
    IF v_full_name IS NULL THEN
        v_full_name := COALESCE(NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''), 'MedAware User');
    END IF;
    v_full_name := left(v_full_name, 120);

    v_phone := NULLIF(btrim(COALESCE(v_meta ->> 'phone_number', v_meta ->> 'phone', '')), '');
    IF v_phone IS NOT NULL AND v_phone !~ '^\+?[0-9][0-9\s\-()]{6,19}$' THEN
        v_phone := NULL;
    END IF;

    BEGIN
        v_dob := NULLIF(btrim(COALESCE(v_meta ->> 'date_of_birth', '')), '')::DATE;
        IF v_dob < DATE '1900-01-01' OR v_dob > CURRENT_DATE THEN
            v_dob := NULL;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        v_dob := NULL;
    END;

    v_timezone := NULLIF(btrim(COALESCE(v_meta ->> 'timezone', '')), '');
    IF v_timezone IS NULL OR NOT EXISTS (
        SELECT 1 FROM pg_timezone_names WHERE name = v_timezone
    ) THEN
        v_timezone := 'Asia/Kolkata';
    END IF;

    v_language := NULLIF(btrim(COALESCE(v_meta ->> 'preferred_language', '')), '');
    IF v_language IS NULL OR v_language !~ '^[a-z]{2}(-[A-Z]{2})?$' THEN
        v_language := 'en';
    END IF;

    INSERT INTO public.profiles (
        id,
        full_name,
        phone_number,
        date_of_birth,
        timezone,
        preferred_language
    )
    VALUES (
        NEW.id,
        v_full_name,
        v_phone,
        v_dob,
        v_timezone,
        v_language
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();
