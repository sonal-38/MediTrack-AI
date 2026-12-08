-- Migration 000: Core extensions and shared trigger utilities

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared updated_at timestamp maintenance helper with a fixed search_path
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = timezone('utc', now());
    RETURN NEW;
END;
$$;
