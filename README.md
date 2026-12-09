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

---

## Phase 13: Groq AI Chatbot & Intelligent Symptom Monitoring

### Architecture & Workflow

1. **Configuration (`MedAware/backend/.env.example`)**:
   - `GROQ_TEXT_MODEL=openai/gpt-oss-20b`
   - `CHAT_REQUEST_TIMEOUT_SECONDS=60`, `CHAT_MAX_RETRIES=2`, `CHAT_MAX_HISTORY_MESSAGES=12`, `CHAT_MAX_MESSAGE_LENGTH=4000`
2. **Database Schema (`supabase/migrations/015_chatbot_and_symptom_monitoring.sql`)**:
   - Refines `conversations`, `chat_messages` (idempotency via `client_message_id`), `symptom_records`, and `symptom_associations` (SIDER snapshot preservation), and adds `symptom_updates` audit history with Row Level Security.
3. **Orchestration Pipeline (`chat_orchestrator.py`)**:
   - Validates JWT ownership, input length, `ai_consent`, and `client_message_id` idempotency.
   - Runs a fast pre-LLM rule-based safety check (`symptom_safety_service.py`) so urgent/emergency indicators are prioritized immediately without waiting on external APIs.
   - Calls Groq (`symptom_extraction_service.py`) for structured intent classification and symptom extraction (filtering out negated, hypothetical, historical, and third-party symptoms).
   - Retrieves minimized active medication context (`medication_context_service.py`) without PII and queries Phase 12 SIDER 4.1 side-effect matching (`side_effect_service.py`).
   - Persists draft symptom records or updates unambiguous open episodes (`symptom_service.py`), then generates an evidence-grounded response (`chat_response_service.py`).

### Chatbot & Symptom History REST APIs

- **Conversations & Messages**:
  - `POST /api/v1/chat/conversations`, `GET /api/v1/chat/conversations`, `GET /api/v1/chat/conversations/{id}`
  - `PATCH /api/v1/chat/conversations/{id}`, `.../archive`, `.../restore`, `DELETE /api/v1/chat/conversations/{id}` (preserves confirmed symptom records)
  - `POST /api/v1/chat/conversations/{id}/messages`, `GET /api/v1/chat/conversations/{id}/messages`, `POST /api/v1/chat/messages/{message_id}/retry`
- **Symptom Records**:
  - `POST /api/v1/symptoms`, `GET /api/v1/symptoms`, `GET /api/v1/symptoms/summary`, `GET /api/v1/symptoms/{id}`
  - `PATCH /api/v1/symptoms/{id}`, `.../confirm`, `.../discard`, `.../resolve`
  - `GET /api/v1/symptoms/{id}/associations`, `GET /api/v1/symptoms/{id}/updates`

### Privacy & Medical Limitations

- Only the bounded recent conversation window (`CHAT_MAX_HISTORY_MESSAGES`) and minimized medication context (no email, phone, or user IDs) are sent to Groq when `ai_consent=true`.
- Private medical conversations are never logged in backend logs.
- Emergency rule detection is conservative and independent of SIDER frequency; absence of detected indicators does not establish safety.

---

## Phase 14: Automated Medication Reminders, Two-Way WhatsApp & Website Notifications

### 1. Twilio & WhatsApp Sandbox Setup

1. Create a Twilio account and enable the **WhatsApp Sandbox** in Twilio Console (`Messaging -> Try it out -> Send a WhatsApp message`).
2. Add the following environment variables to `MedAware/backend/.env` (see `MedAware/backend/.env.example`):

```env
TWILIO_ENABLED=true
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_WHATSAPP_NUMBER=whatsapp:+14155238886
TWILIO_WEBHOOK_URL=https://<your-ngrok-domain>.ngrok-free.app/api/v1/webhooks/whatsapp
TWILIO_SANDBOX_MODE=true
TWILIO_REMINDER_TEMPLATE_SID=

REMINDER_CHECK_INTERVAL_SECONDS=60
REMINDER_MAX_RETRIES=3
REMINDER_RETRY_INTERVAL_SECONDS=60
```

3. Apply `supabase/migrations/016_whatsapp_reminders_and_notifications.sql` in the Supabase SQL Editor (creates `phone_verifications`, `whatsapp_reminders`, `whatsapp_reminder_items`, `incoming_whatsapp_messages`, extends `reminder_preferences`, `dose_records`, `reminder_jobs`, `notifications`, and enables Supabase Realtime for `dose_records` and `notifications`).

### 2. Running Locally (Flask + Dedicated Worker + ngrok + React)

```powershell
# Terminal 1: Flask Web API (MedAware/backend)
.\venv\Scripts\python.exe run.py

# Terminal 2: Dedicated APScheduler Worker (MedAware/backend)
.\venv\Scripts\python.exe worker.py

# Terminal 3: React Frontend (MedAware/frontend)
npm run dev

# Terminal 4: Expose local Flask webhook to Twilio (for Sandbox replies)
ngrok http 5000
```

Set your Twilio Sandbox "When a message comes in" webhook URL to:
`https://<your-ngrok-domain>.ngrok-free.app/api/v1/webhooks/whatsapp` (HTTP POST).
Twilio requests are authenticated via `X-Twilio-Signature` using `RequestValidator` (no Supabase JWT is required on `/api/v1/webhooks/*`).

### 3. Supported WhatsApp Reply Formats (Deterministic Parser, No LLM)

- `1. Yes` / `2. Skip` / `3. No` (or inline `1 yes 2 skip`)
- `ALL YES` (confirms all pending items in the matched reminder)
- `R7K2 1. Yes 2. No` (explicit 4-character reminder reference when multiple reminders are active)
- `STOP` (revokes WhatsApp reminder consent immediately while keeping medication schedules active)

### 4. Sandbox Limitations & Production Notes

- **Sandbox:** Users must send the Twilio Sandbox join code to `+14155238886` before verification codes or reminders can be delivered, and free-form messages require an active 24-hour customer service window.
- **Production:** Register a dedicated WhatsApp Business sender and configure `TWILIO_REMINDER_TEMPLATE_SID` (`TWILIO_SANDBOX_MODE=false`) for approved template delivery outside the 24-hour window.
- **Privacy:** `include_medicine_names` defaults to `false`, omitting medicine names from WhatsApp payloads unless the user explicitly enables it in Settings.


