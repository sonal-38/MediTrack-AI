# MedAware (MedGuardian AI)

AI-Powered Medication Management, Adherence Tracking, Prescription OCR & SIDER 4.1 Side-Effect Reference System.

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS, React Router, Recharts, Lucide React
- **Backend:** Flask (modular app factory), Pydantic, Flasgger (Swagger UI at `/apidocs/`), APScheduler
- **Database & Auth:** Supabase PostgreSQL (Row Level Security), Supabase Auth (JWT), Supabase Storage
- **AI / OCR:** Groq Vision & Text APIs (`GROQ_VISION_MODEL`, `GROQ_TEXT_MODEL`)
- **Side-Effect Reference:** SIDER 4.1 (Side Effect Resource, EMBL)

---

## SIDER 4.1 Integration & Side-Effect Matching Workflow

MedAware uses deterministic dataset preprocessing, normalized PostgreSQL/Supabase reference tables, and rule-based MedDRA symptom normalization (no ML model training).

### 1. Dataset Source & Licensing

Download the official SIDER 4.1 files from [https://sideeffects.embl.de/download/](https://sideeffects.embl.de/download/):

- `drug_names.tsv` — STITCH flat compound IDs and drug names (`stitch_flat_id`, `drug_name`)
- `meddra_all_se.tsv.gz` — Drug–side-effect associations (`stitch_flat_id`, `stitch_stereo_id`, `label_umls_id`, `meddra_concept_type`, `meddra_umls_id`, `side_effect_name`)
- `meddra_freq.tsv.gz` — Drug–side-effect frequencies (`stitch_flat_id`, `stitch_stereo_id`, `label_umls_id`, `placebo`, `frequency`, `lower_bound`, `upper_bound`, `meddra_concept_type`, `meddra_umls_id`, `side_effect_name`)

Place the raw files in `MedAware/backend/data/sider/` (excluded from Git via `.gitignore`).

> **Attribution & License Notice:** SIDER 4.1 is developed by Kuhn et al. (EMBL) and is distributed under the **Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0)** license. Always verify redistribution terms before publishing raw datasets.

---

### 2. Preprocessing & Quality Inspection (Windows PowerShell)

From `MedAware/backend`:

```powershell
# 1. Inspect raw SIDER 4.1 files (writes data/reports/sider_inspection_summary.json)
.\venv\Scripts\python.exe -m scripts.sider.inspect_dataset

# 2. Preprocess and integrate drug catalog, PT/LLT concepts, associations & frequencies
.\venv\Scripts\python.exe -m scripts.sider.preprocess_sider
```

Processed CSVs are written to `MedAware/backend/data/processed/`:
- `drug_catalog.csv`
- `side_effect_catalog.csv` (MedDRA Preferred Terms)
- `side_effect_llt_synonyms.csv` (MedDRA Lower Level Terms)
- `drug_side_effects.csv`
- `drug_side_effect_frequencies.csv` (keeps non-placebo and placebo rows distinct; invalid bounds are logged in `data/reports/sider_frequency_quality_report.json`)

---

### 3. Supabase Schema & Batch Import

1. Apply database migrations in `supabase/migrations/` in order through `014_sider_reference_schema.sql` using the Supabase SQL Editor or CLI.
2. Ensure `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (for admin batch ingestion only) are set in `MedAware/backend/.env`.
3. Import the preprocessed CSVs and validate row counts:

```powershell
cd MedAware\backend
.\venv\Scripts\python.exe -m scripts.sider.import_sider
.\venv\Scripts\python.exe -m scripts.sider.validate_import
```

All SIDER reference tables enforce Row Level Security (`authenticated` read-only access); user-owned `medicines` remain strictly isolated per `user_id`.

---

### 4. Authenticated SIDER REST APIs

All endpoints require `Authorization: Bearer <supabase_access_token>` and return the standardized `{ "success": true, "message": "...", "data": ... }` envelope:

- `GET /api/v1/drugs/search?q=metformin&page=1&limit=20` — Search `drug_catalog` & verified `drug_aliases`
- `GET /api/v1/drugs/{drug_id}` — Fetch SIDER drug metadata
- `GET /api/v1/drugs/{drug_id}/side-effects?search=nausea&page=1&limit=20` — Paginated documented PT side effects and non-placebo frequency evidence
- `POST /api/v1/medicines/{medicine_id}/resolve` — Resolve an owned medicine against SIDER catalog candidates
- `PATCH /api/v1/medicines/{medicine_id}/catalog-mapping` — Confirm a `catalog_drug_id` or mark `manual_entry` / `unmapped`
- `GET /api/v1/side-effects/search?q=headache` — Search MedDRA PT concepts & verified aliases
- `GET /api/v1/side-effects/{side_effect_id}` — Fetch side-effect concept metadata
- `POST /api/v1/side-effects/match` — Match reported symptoms against the user's active mapped medicines
- `GET /api/v1/side-effects/dataset-info` — Active SIDER version & attribution metadata

Example match request:

```json
POST /api/v1/side-effects/match
{
  "symptoms": ["loose stools", "head hurts"]
}
```

---

### 5. Running Automated Tests

**Backend (`MedAware/backend`):**

```powershell
.\venv\Scripts\python.exe -m pytest -v
```

**Frontend (`MedAware/frontend`):**

```powershell
npm run lint
npm run build
```

---

### 6. Clinical Safety & Dataset Limitations

- Documented associations in SIDER 4.1 reflect published drug label data and **do not establish causation** or measure individual clinical risk.
- Missing frequency records are reported as `"Frequency not reported"` and never fabricated or averaged across studies.
- Unmatched medicines and unrecognized symptom terms are surfaced explicitly rather than guessed.
- MedAware never recommends adjusting dosages or discontinuing prescribed medications; always consult a qualified healthcare professional.
