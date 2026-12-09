-- Migration 014: Normalized SIDER 4.1 reference schema, aliases, frequencies, and medicine catalog mappings

-- 1. Refine drug_catalog with STITCH flat ID and drug_name
ALTER TABLE public.drug_catalog
    ADD COLUMN IF NOT EXISTS stitch_flat_id TEXT NULL,
    ADD COLUMN IF NOT EXISTS drug_name TEXT NULL,
    ADD COLUMN IF NOT EXISTS dataset_version TEXT NOT NULL DEFAULT '4.1';

UPDATE public.drug_catalog
SET
    drug_name = COALESCE(drug_name, generic_name),
    stitch_flat_id = COALESCE(stitch_flat_id, external_identifier)
WHERE drug_name IS NULL OR stitch_flat_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_drug_catalog_stitch_version
    ON public.drug_catalog (stitch_flat_id, source, dataset_version)
    WHERE stitch_flat_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_drug_catalog_drug_name_lower
    ON public.drug_catalog (LOWER(drug_name));

-- 2. Side-effect catalog (MedDRA Preferred Terms + UMLS IDs)
CREATE TABLE IF NOT EXISTS public.side_effect_catalog (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    meddra_umls_id TEXT NOT NULL CHECK (char_length(btrim(meddra_umls_id)) BETWEEN 1 AND 64),
    side_effect_name TEXT NOT NULL CHECK (char_length(btrim(side_effect_name)) BETWEEN 1 AND 240),
    normalized_name TEXT NOT NULL CHECK (char_length(btrim(normalized_name)) BETWEEN 1 AND 240),
    meddra_concept_type TEXT NOT NULL DEFAULT 'PT' CHECK (meddra_concept_type IN ('PT', 'LLT', 'OTHER')),
    source TEXT NOT NULL DEFAULT 'SIDER' CHECK (char_length(btrim(source)) BETWEEN 1 AND 60),
    dataset_version TEXT NOT NULL DEFAULT '4.1' CHECK (char_length(btrim(dataset_version)) BETWEEN 1 AND 60),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_side_effect_catalog_umls UNIQUE (meddra_umls_id, source, dataset_version)
);

CREATE INDEX IF NOT EXISTS idx_side_effect_catalog_normalized
    ON public.side_effect_catalog (LOWER(normalized_name));

-- 3. Refine drug_side_effects to link side_effect_catalog + STITCH stereo & label UMLS provenance
ALTER TABLE public.drug_side_effects
    ADD COLUMN IF NOT EXISTS side_effect_id UUID NULL REFERENCES public.side_effect_catalog(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS stitch_stereo_id TEXT NULL,
    ADD COLUMN IF NOT EXISTS label_umls_id TEXT NULL,
    ADD COLUMN IF NOT EXISTS dataset_version TEXT NOT NULL DEFAULT '4.1';

ALTER TABLE public.drug_side_effects
    DROP CONSTRAINT IF EXISTS uq_drug_side_effect_entry;

CREATE UNIQUE INDEX IF NOT EXISTS uq_drug_side_effect_stereo_label
    ON public.drug_side_effects (
        drug_id,
        side_effect_id,
        COALESCE(stitch_stereo_id, ''),
        COALESCE(label_umls_id, ''),
        source,
        dataset_version
    )
    WHERE side_effect_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_drug_side_effects_se_id
    ON public.drug_side_effects (side_effect_id)
    WHERE side_effect_id IS NOT NULL;

-- 4. Drug side-effect frequency evidence (preserves multiple observations & placebo separation)
CREATE TABLE IF NOT EXISTS public.drug_side_effect_frequencies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    association_id UUID NOT NULL REFERENCES public.drug_side_effects(id) ON DELETE CASCADE,
    original_frequency TEXT NULL CHECK (original_frequency IS NULL OR char_length(original_frequency) <= 120),
    lower_bound NUMERIC(7, 6) NULL CHECK (lower_bound IS NULL OR (lower_bound >= 0 AND lower_bound <= 1)),
    upper_bound NUMERIC(7, 6) NULL CHECK (upper_bound IS NULL OR (upper_bound >= 0 AND upper_bound <= 1)),
    normalized_category TEXT NULL CHECK (normalized_category IS NULL OR char_length(normalized_category) <= 60),
    placebo_status TEXT NOT NULL DEFAULT 'non_placebo' CHECK (placebo_status IN ('non_placebo', 'placebo')),
    source TEXT NOT NULL DEFAULT 'SIDER' CHECK (char_length(btrim(source)) BETWEEN 1 AND 60),
    dataset_version TEXT NOT NULL DEFAULT '4.1' CHECK (char_length(btrim(dataset_version)) BETWEEN 1 AND 60),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT chk_freq_bounds_order CHECK (
        lower_bound IS NULL OR upper_bound IS NULL OR upper_bound >= lower_bound
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_drug_se_frequency_entry
    ON public.drug_side_effect_frequencies (
        association_id,
        placebo_status,
        COALESCE(original_frequency, ''),
        COALESCE(lower_bound, -1),
        COALESCE(upper_bound, -1),
        source,
        dataset_version
    );

CREATE INDEX IF NOT EXISTS idx_drug_se_frequencies_assoc
    ON public.drug_side_effect_frequencies (association_id, placebo_status);

-- 5. Verified drug aliases (brand/generic/combination ingredients)
CREATE TABLE IF NOT EXISTS public.drug_aliases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    drug_id UUID NOT NULL REFERENCES public.drug_catalog(id) ON DELETE CASCADE,
    alias_name TEXT NOT NULL CHECK (char_length(btrim(alias_name)) BETWEEN 1 AND 240),
    normalized_alias TEXT NOT NULL CHECK (char_length(btrim(normalized_alias)) BETWEEN 1 AND 240),
    alias_type TEXT NOT NULL DEFAULT 'synonym' CHECK (alias_type IN ('generic', 'brand', 'synonym', 'combination')),
    verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'pending', 'rejected')),
    source TEXT NOT NULL DEFAULT 'curated' CHECK (char_length(btrim(source)) BETWEEN 1 AND 80),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_drug_alias_entry UNIQUE (drug_id, normalized_alias, alias_type)
);

CREATE INDEX IF NOT EXISTS idx_drug_aliases_normalized
    ON public.drug_aliases (LOWER(normalized_alias));

-- 6. Verified side-effect aliases & LLT synonyms
CREATE TABLE IF NOT EXISTS public.side_effect_aliases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    side_effect_id UUID NOT NULL REFERENCES public.side_effect_catalog(id) ON DELETE CASCADE,
    alias_name TEXT NOT NULL CHECK (char_length(btrim(alias_name)) BETWEEN 1 AND 240),
    normalized_alias TEXT NOT NULL CHECK (char_length(btrim(normalized_alias)) BETWEEN 1 AND 240),
    verification_status TEXT NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'pending', 'rejected')),
    source TEXT NOT NULL DEFAULT 'curated' CHECK (char_length(btrim(source)) BETWEEN 1 AND 80),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    CONSTRAINT uq_side_effect_alias_entry UNIQUE (side_effect_id, normalized_alias)
);

CREATE INDEX IF NOT EXISTS idx_side_effect_aliases_normalized
    ON public.side_effect_aliases (LOWER(normalized_alias));

-- 7. Dataset import provenance & version tracking
CREATE TABLE IF NOT EXISTS public.dataset_imports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dataset_name TEXT NOT NULL,
    dataset_version TEXT NOT NULL,
    source_url TEXT NOT NULL,
    file_checksums JSONB NOT NULL DEFAULT '{}'::jsonb,
    import_status TEXT NOT NULL DEFAULT 'in_progress' CHECK (import_status IN ('in_progress', 'completed', 'failed')),
    imported_records JSONB NOT NULL DEFAULT '{}'::jsonb,
    imported_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 8. Confirmed catalog mapping on user medicines (never auto-merged without confirmation)
ALTER TABLE public.medicines
    ADD COLUMN IF NOT EXISTS catalog_drug_id UUID NULL REFERENCES public.drug_catalog(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS catalog_mapping_status TEXT NOT NULL DEFAULT 'unmapped';

ALTER TABLE public.medicines
    DROP CONSTRAINT IF EXISTS medicines_catalog_mapping_status_check;
ALTER TABLE public.medicines
    ADD CONSTRAINT medicines_catalog_mapping_status_check
    CHECK (catalog_mapping_status IN ('unmapped', 'matched', 'ambiguous', 'confirmed', 'unmatched'));

-- 9. Row Level Security: authenticated read-only access to shared SIDER reference tables
DO $$
DECLARE
    ref_tbl TEXT;
    ref_tables TEXT[] := ARRAY[
        'side_effect_catalog',
        'drug_side_effect_frequencies',
        'drug_aliases',
        'side_effect_aliases',
        'dataset_imports'
    ];
BEGIN
    FOREACH ref_tbl IN ARRAY ref_tables LOOP
        EXECUTE format('REVOKE ALL ON public.%I FROM anon', ref_tbl);
        EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON public.%I FROM authenticated', ref_tbl);
        EXECUTE format('GRANT SELECT ON public.%I TO authenticated', ref_tbl);
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', ref_tbl);
        EXECUTE format('DROP POLICY IF EXISTS %I_read_authenticated ON public.%I', ref_tbl, ref_tbl);
        EXECUTE format(
            'CREATE POLICY %I_read_authenticated ON public.%I FOR SELECT TO authenticated USING (true)',
            ref_tbl, ref_tbl
        );
    END LOOP;
END
$$;
