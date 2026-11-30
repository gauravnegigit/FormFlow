/**
 * Fluxia Frontend API Client
 *
 * Default mode uses built-in demo data so the frontend can be reviewed
 * immediately after pulling from GitHub.
 *
 * Backend integration steps:
 * 1. Start Spring Boot on http://localhost:8080 with FRONTEND_ORIGIN=http://localhost:5173
 * 2. Update any endpoint paths below if your controllers differ
 * 3. Set USE_MOCK_DATA = false
 */

const FLUXIA_CONFIG = {
  API_BASE_URL: "http://localhost:8080",
  USE_MOCK_DATA: true,
  TOKEN_STORAGE_KEY: "fluxia_jwt_token",
};

function getAuthToken() {
  try {
    return localStorage.getItem(FLUXIA_CONFIG.TOKEN_STORAGE_KEY) || "";
  } catch (e) {
    return "";
  }
}

function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(FLUXIA_CONFIG.TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(FLUXIA_CONFIG.TOKEN_STORAGE_KEY);
  } catch (e) {}
}

async function apiRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getAuthToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData) && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${FLUXIA_CONFIG.API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(errText || `HTTP ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

window.FLUXIA_API = {
  config: FLUXIA_CONFIG,
  getAuthToken,
  setAuthToken,

  // --- Auth (Spring Security + JJWT) ---
  login: (email, password) =>
    apiRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  register: (name, email, password) =>
    apiRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    }),

  // --- Forms CRUD (adjust paths to match your FormController) ---
  listForms: () => apiRequest("/api/forms"),
  getForm: (id) => apiRequest(`/api/forms/${id}`),
  createForm: (payload) =>
    apiRequest("/api/forms", { method: "POST", body: JSON.stringify(payload) }),
  updateForm: (id, payload) =>
    apiRequest(`/api/forms/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  publishForm: (id) =>
    apiRequest(`/api/forms/${id}/publish`, { method: "POST" }),

  // --- Submissions & Public Tracking ---
  submitPublicForm: (slug, answers) =>
    apiRequest(`/api/submissions/public/${encodeURIComponent(slug)}`, {
      method: "POST",
      body: JSON.stringify({ answers }),
    }),

  trackSubmission: (trackingToken) =>
    apiRequest(`/api/submissions/track/${encodeURIComponent(trackingToken)}`),

  listSubmissions: (formId) =>
    apiRequest(formId ? `/api/forms/${formId}/submissions` : "/api/submissions"),

  reviewSubmission: (submissionId, status, rejectionReason = "") =>
    apiRequest(`/api/submissions/${submissionId}/review`, {
      method: "POST",
      body: JSON.stringify({ status, rejectionReason }),
    }),

  // --- Workflows (Visual Flow Editor graph) ---
  saveWorkflow: (formId, workflowGraph) =>
    apiRequest(`/api/forms/${formId}/workflow`, {
      method: "PUT",
      body: JSON.stringify(workflowGraph),
    }),

  // --- AI Service Proxy Endpoints (Spring Boot -> FastAPI with x-api-key) ---
  aiGenerateForm: (prompt, organizationContext = null, locale = "en") =>
    apiRequest("/api/ai/generate-form", {
      method: "POST",
      body: JSON.stringify({ prompt, organizationContext, locale }),
    }),

  aiVerifyDocument: (file, documentType, formDataObj) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("document_type", documentType);
    fd.append("form_data", JSON.stringify(formDataObj));
    return apiRequest("/api/ai/verify-document", { method: "POST", body: fd });
  },

  aiDetectDuplicates: (payload) =>
    apiRequest("/api/ai/detect-duplicates", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  aiRouteSubmission: (payload) =>
    apiRequest("/api/ai/route-submission", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  aiGenerateWorkflow: (payload) =>
    apiRequest("/api/ai/generate-workflow", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  aiGenerateReport: (submissions, formTitle = "All forms", period = "All time") =>
    apiRequest("/api/ai/generate-report", {
      method: "POST",
      body: JSON.stringify({ submissions, formTitle, period }),
    }),
};
