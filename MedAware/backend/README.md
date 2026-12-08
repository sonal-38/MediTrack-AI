# MedGuardian AI / MedAware — Flask Backend

Modular REST API backend foundation for **MedAware (MedGuardian AI)**.

> **Phase 7 Scope:** Application factory architecture, environment configuration, standardized REST response formatting, Swagger (Flasgger) API documentation, centralized error handling, CORS/security headers, structured request logging, and automated pytest coverage. External integrations (Supabase, Gemini, SIDER, Twilio) are intentionally **not** connected yet.

## Prerequisites

- Python 3.10+ installed (`python --version`)
- PowerShell / Command Prompt (local Windows development)

## Windows Local Setup

1. Navigate to the backend directory:

   ```powershell
   cd MedAware\backend
   ```

2. Create and activate the Python virtual environment:

   ```powershell
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   ```

   *(If PowerShell blocks script execution, run `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser` or activate via `venv\Scripts\activate.bat` in Command Prompt.)*

3. Install dependencies:

   ```powershell
   pip install -r requirements.txt
   ```

4. Create your local `.env` file from `.env.example`:

   ```powershell
   copy .env.example .env
   ```

5. Start the Flask local development server (**do not use Gunicorn on Windows**):

   ```powershell
   python run.py
   ```

   *(Supports `HOST` and `PORT` environment variables, defaulting to `127.0.0.1:5000`.)*

6. Verify local endpoints:
   - API Root: `http://127.0.0.1:5000/`
   - Health Check: `http://127.0.0.1:5000/api/v1/health`
   - Readiness Check: `http://127.0.0.1:5000/api/v1/ready`
   - API Info: `http://127.0.0.1:5000/api/v1/info`
   - Swagger UI: `http://127.0.0.1:5000/apidocs/`
   - OpenAPI Spec JSON: `http://127.0.0.1:5000/apispec_1.json`

## Automated Testing

Run pytest locally without external service credentials:

```powershell
python -m pytest -v
```

## Linux Production Deployment (e.g., Render)

When deploying to a Linux hosting platform such as Render (Web Service):

- **Root Directory:** `MedAware/backend`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:**

  ```bash
  gunicorn --bind 0.0.0.0:$PORT wsgi:app
  ```

- **Required Environment Variables in Production:**
  - `APP_ENV=production`
  - `SECRET_KEY=<strong-random-secret-at-least-16-chars>`
  - `CORS_ORIGINS=<https://your-deployed-frontend-origin>`
  - `PORT` (provided automatically by the hosting platform)
  - `LOG_LEVEL=INFO`
  - `MAX_CONTENT_LENGTH=10485760`

Production startup fails safely if `SECRET_KEY` is weak/missing or if `CORS_ORIGINS` is empty or contains `*`. Debug mode (`DEBUG=False`) is disabled automatically in production.
