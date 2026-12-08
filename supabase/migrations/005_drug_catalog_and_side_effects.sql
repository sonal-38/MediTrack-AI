-- Migration 005: Shared drug catalog and SIDER side-effect reference schema
-- No fabricated associations are inserted here; official dataset ingestion runs in a later phase.

CREATE TABLE IF NOT EXISTS public.drug_catalog (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    generic_name TEXT NOT NULL CHECK (char_length(btrim(generic_name)) BETWEEN 1 AND 240),
    normalized_name TEXT NOT NULL CHECK (char_length(btrim(normalized_name)) BETWEEN 1 AND 240),
    external_identifier TEXT NULL CHECK (
        external_identifier IS NULL OR char_length(btrim(external_identifier)) <= 120
    ),
    source TEXT NOT NULL DEFAULT 'SIDER' CHECK (char_length(btrim(source)) BETWEEN 1 AND 60),
    source_version TEXT NOT NULL DEFAULT '4.1' CHECK (
        char_length(btrim(source_version)) BETWEEN 1 AND 60
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_drug_catalog_identity UNIQUE (normalized_name, source, source_version)
);

CREATE TABLE IF NOT EXISTS public.drug_side_effects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    drug_id UUID NOT NULL REFERENCES public.drug_catalog(id) ON DELETE CASCADE,
    side_effect_name TEXT NOT NULL CHECK (
        char_length(btrim(side_effect_name)) BETWEEN 1 AND 240
    ),
    normalized_side_effect TEXT NOT NULL CHECK (
        char_length(btrim(normalized_side_effect)) BETWEEN 1 AND 240
    ),
    frequency_category TEXT NULL CHECK (
        frequency_category IS NULL OR char_length(btrim(frequency_category)) <= 80
    ),
    frequency_lower_bound NUMERIC(6, 5) NULL CHECK (
        frequency_lower_bound IS NULL
        OR (frequency_lower_bound >= 0 AND frequency_lower_bound <= 1)
    ),
    frequency_upper_bound NUMERIC(6, 5) NULL CHECK (
        frequency_upper_bound IS NULL
        OR (frequency_upper_bound >= 0 AND frequency_upper_bound <= 1)
    ),
    source TEXT NOT NULL DEFAULT 'SIDER' CHECK (char_length(btrim(source)) BETWEEN 1 AND 60),
    source_version TEXT NOT NULL DEFAULT '4.1' CHECK (
        char_length(btrim(source_version)) BETWEEN 1 AND 60
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_drug_se_freq_range CHECK (
        frequency_lower_bound IS NULL
        OR frequency_upper_bound IS NULL
        OR frequency_upper_bound >= frequency_lower_bound
    ),
    CONSTRAINT uq_drug_side_effect_entry UNIQUE (
        drug_id,
        normalized_side_effect,
        source,
        source_version
    )
);

-- Search indexes for catalog lookups
CREATE INDEX IF NOT EXISTS idx_drug_catalog_normalized_name
    ON public.drug_catalog (LOWER(normalized_name));

CREATE INDEX IF NOT EXISTS idx_drug_catalog_external_id
    ON public.drug_catalog (external_identifier)
    WHERE external_identifier IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_drug_side_effects_drug_id
    ON public.drug_side_effects (drug_id);

CREATE INDEX IF NOT EXISTS idx_drug_side_effects_normalized
    ON public.drug_side_effects (LOWER(normalized_side_effect));
