# Fluxia Frontend

Multi-page frontend for **Fluxia** (landing page, JWT auth, user & admin dashboards, drag-and-drop form builder, infinite-canvas visual workflow editor, submission review drawer with OCR & duplicate alerts, token tracker, and AI analytics reports).

## Quick Start (Port 5173)

Your Spring Boot backend defaults `FRONTEND_ORIGIN` to `http://localhost:5173`. Serve this folder on port `5173` with either command:

**Using Python (zero install):**
```bash
cd frontend
python -m http.server 5173
```

**Using Node.js:**
```bash
cd frontend
npx serve -l 5173
```

Then open `http://localhost:5173` in your browser.

## Connecting to Spring Boot + FastAPI AI Service

1. **Run Spring Boot** on `http://localhost:8080` with `FRONTEND_ORIGIN=http://localhost:5173` and required env vars (`DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`).
2. **Run FastAPI AI Service** (e.g. `uvicorn api:app --port 8001`) with `AI_SERVICE_KEY` set.
3. **Proxy AI calls server-side:** Never put `AI_SERVICE_KEY` in frontend code. Forward `/api/ai/*` in Spring Boot to FastAPI with the `x-api-key` header.
4. **Configure `api.js`:** Update any controller paths in `frontend/api.js` if they differ from your Spring Boot controllers, and set `USE_MOCK_DATA: false` once wired.
5. **Production cleanup:** Remove the `#role-dock` preview switcher in `index.html` before deploying so role switching happens strictly via JWT login.

## Expected Endpoints (`api.js`)

| Feature | Method & Path | Service |
|---|---|---|
| Login | `POST /api/auth/login` | Spring Boot |
| Register | `POST /api/auth/register` | Spring Boot |
| Public Form Submit | `POST /api/submissions/public/{slug}` | Spring Boot |
| Public Token Track | `GET /api/submissions/track/{trackingToken}` | Spring Boot |
| Forms CRUD | `GET/POST/PUT /api/forms` | Spring Boot |
| Workflow Save | `PUT /api/forms/{id}/workflow` | Spring Boot |
| Submission Review | `POST /api/submissions/{id}/review` | Spring Boot |
| AI Form Generator | `POST /api/ai/generate-form` -> `/ai/generate-form` | FastAPI proxy |
| AI OCR Verification | `POST /api/ai/verify-document` -> `/ai/verify-document` | FastAPI proxy |
| AI Duplicate Check | `POST /api/ai/detect-duplicates` -> `/ai/detect-duplicates` | FastAPI proxy |
| AI Submission Routing | `POST /api/ai/route-submission` -> `/ai/route-submission` | FastAPI proxy |
| AI Workflow Generator | `POST /api/ai/generate-workflow` -> `/ai/generate-workflow` | FastAPI proxy |
| AI Analytics Report | `POST /api/ai/generate-report` -> `/ai/generate-report` | FastAPI proxy |
