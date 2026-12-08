# MedGuardian AI / MedAware — Flask Backend

Modular REST API backend foundation for **MedAware (MedGuardian AI)**.

> **Phase 7 Scope:** Application factory architecture, environment configuration, standardized REST response formatting, Swagger (Flasgger) API documentation, centralized error handling, CORS/security headers, structured request logging, and automated pytest coverage. External integrations (Supabase, Gemini, SIDER, Twilio) are intentionally **not** connected yet.

## Prerequisites (Windows)

- Python 3.10+ installed (`python --version`)
- PowerShell or Command Prompt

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

4. Create your local environment file from the template:

   ```powershell
   copy .env.example .env
   ```

5. Start the Flask development server:

   ```powershell
   python run.py
   ```

6. Verify local endpoints:
   - API Root: `http://127.0.0.1:5000/`
   - Health Check: `http://127.0.0.1:5000/api/v1/health`
   - Readiness Check: `http://127.0.0.1:5000/api/v1/ready`
   - API Info: `http://127.0.0.1:5000/api/v1/info`
   - Swagger UI: `http://127.0.0.1:5000/apidocs/`
   - Swagger Spec JSON: `http://127.0.0.1:5000/apispec_1.json`

## Running Automated Tests

```powershell
python -m pytest -v
```

*(Production Linux deployment instructions with Gunicorn will be finalized in Step 7.11.)*
