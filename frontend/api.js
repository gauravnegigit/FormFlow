/**
 * Fluxia Frontend API Client
 *
 * Connected to Spring Boot (http://localhost:8080), which proxies /api/ai/*
 * server-side to FastAPI ai_service (http://localhost:8001) using X-API-Key.
 */

const FLUXIA_CONFIG = {
  API_BASE_URL: localStorage.getItem("fluxia_api_base_url") || "http://localhost:8080",
  USE_MOCK_DATA: localStorage.getItem("fluxia_use_mock_data") === "true",
  TOKEN_STORAGE_KEY: "fluxia_jwt_token",
  USER_STORAGE_KEY: "fluxia_user",
  RECENT_TOKENS_KEY: "fluxia_recent_tokens",
};

function getRecentTokens() {
  try {
    const raw = localStorage.getItem(FLUXIA_CONFIG.RECENT_TOKENS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

function addRecentToken(entry) {
  try {
    const key = entry?.trackingToken || entry?.token;
    if (!key) return;
    const curr = getRecentTokens().filter((x) => (x.trackingToken || x.token) !== key);
    curr.unshift(entry);
    localStorage.setItem(FLUXIA_CONFIG.RECENT_TOKENS_KEY, JSON.stringify(curr.slice(0, 10)));
  } catch (e) {}
}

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

function getStoredUser() {
  try {
    const raw = localStorage.getItem(FLUXIA_CONFIG.USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function setStoredUser(user) {
  try {
    if (user) localStorage.setItem(FLUXIA_CONFIG.USER_STORAGE_KEY, JSON.stringify(user));
    else localStorage.removeItem(FLUXIA_CONFIG.USER_STORAGE_KEY);
  } catch (e) {}
}

function clearSession() {
  setAuthToken("");
  setStoredUser(null);
}

function setMockMode(enabled) {
  FLUXIA_CONFIG.USE_MOCK_DATA = Boolean(enabled);
  try {
    localStorage.setItem("fluxia_use_mock_data", enabled ? "true" : "false");
  } catch (e) {}
}

function getRecentTokens() {
  try {
    const raw = localStorage.getItem("fluxia_recent_tokens");
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function addRecentToken(entry) {
  try {
    const list = getRecentTokens().filter(x => x.trackingToken !== entry.trackingToken);
    list.unshift(entry);
    localStorage.setItem("fluxia_recent_tokens", JSON.stringify(list.slice(0, 10)));
  } catch (e) {}
}

function extractErrorMessage(rawText, statusCode, statusText) {
  if (!rawText) return `HTTP ${statusCode} ${statusText || ""}`.trim();
  try {
    const parsed = JSON.parse(rawText);
    if (parsed.errors && typeof parsed.errors === "object" && !Array.isArray(parsed.errors)) {
      const details = Object.entries(parsed.errors).map(([k, v]) => `${k}: ${v}`).join("; ");
      if (details) return details;
    }
    if (Array.isArray(parsed.errors) && parsed.errors.length) {
      return parsed.errors.join("; ");
    }
    return parsed.message || parsed.detail || parsed.error || rawText;
  } catch (e) {
    return rawText;
  }
}

async function apiRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getAuthToken();
  if (token && !options.skipAuth) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData) && options.body !== undefined && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  let res;
  try {
    res = await fetch(`${FLUXIA_CONFIG.API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch (networkErr) {
    throw new Error(
      `Cannot reach backend at ${FLUXIA_CONFIG.API_BASE_URL}. Make sure Spring Boot is running on port 8080.`
    );
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    const err = new Error(extractErrorMessage(errText, res.status, res.statusText));
    err.status = res.status;
    throw err;
  }
  if (res.status === 204) return null;
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    return text;
  }
}

window.FLUXIA_API = {
  config: FLUXIA_CONFIG,
  getAuthToken,
  setAuthToken,
  getStoredUser,
  setStoredUser,
  clearSession,
  setMockMode,
  getRecentTokens,
  addRecentToken,
  getRecentTokens,
  addRecentToken,

  // --- Auth (Spring Security + JJWT) ---
  login: (email, password) =>
    apiRequest("/api/auth/login", {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify({ email, password }),
    }),

  register: (name, email, password, invitationToken) =>
    apiRequest("/api/auth/register", {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify({ name, email, password, invitationToken }),
    }),

  // --- Platform Owner (SUPER_ADMIN) ---
  listOrganizations: (page = 0, size = 100) =>
    apiRequest(`/api/platform/organizations?page=${page}&size=${size}`),

  createOrganization: (name, description = "") =>
    apiRequest("/api/platform/organizations", {
      method: "POST",
      body: JSON.stringify({ name, description }),
    }),

  createAdminInvitation: (organizationId, email = null, expiresInHours = 48) =>
    apiRequest(`/api/platform/organizations/${encodeURIComponent(organizationId)}/invitations`, {
      method: "POST",
      body: JSON.stringify({
        ...(email ? { email } : {}),
        expiresInHours,
      }),
    }),

  // --- Admin Reviewers ---
  listReviewers: () => apiRequest("/api/admin/reviewers"),

  createReviewer: (name, email, password) =>
    apiRequest("/api/admin/reviewers", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    }),

  // --- Forms CRUD (FormController) ---
  listForms: async (status = null) => {
    const qs = new URLSearchParams({ size: "100" });
    if (status) qs.set("status", status);
    const data = await apiRequest(`/api/forms?${qs.toString()}`);
    return Array.isArray(data) ? data : (data?.content || []);
  },

  getForm: (id) => apiRequest(`/api/forms/${encodeURIComponent(id)}`),

  getPublicForm: (slug) =>
    apiRequest(`/api/forms/public/${encodeURIComponent(slug)}`, { skipAuth: true }),

  createForm: (payload) =>
    apiRequest("/api/forms", { method: "POST", body: JSON.stringify(payload) }),

  updateForm: (id, payload) =>
    apiRequest(`/api/forms/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteForm: (id) =>
    apiRequest(`/api/forms/${encodeURIComponent(id)}`, { method: "DELETE" }),

  publishForm: (id) =>
    apiRequest(`/api/forms/${encodeURIComponent(id)}/publish`, { method: "PATCH" }),

  closeForm: (id) =>
    apiRequest(`/api/forms/${encodeURIComponent(id)}/close`, { method: "PATCH" }),

  // --- Submissions & Public Tracking ---
  submitPublicForm: (slug, answers, category = null) =>
    apiRequest(`/api/submissions/public/${encodeURIComponent(slug)}`, {
      method: "POST",
      skipAuth: true,
      body: JSON.stringify(category ? { answers, category } : { answers }),
    }),

  trackSubmission: (trackingToken) =>
    apiRequest(`/api/submissions/track/${encodeURIComponent(trackingToken)}`, {
      skipAuth: true,
    }),

  listFormSubmissions: async (formId, status = null) => {
    const qs = new URLSearchParams({ size: "100" });
    if (status) qs.set("status", status);
    const data = await apiRequest(`/api/forms/${encodeURIComponent(formId)}/submissions?${qs.toString()}`);
    return Array.isArray(data) ? data : (data?.content || []);
  },

  getSubmission: (id) => apiRequest(`/api/submissions/${encodeURIComponent(id)}`),

  assignSubmissionReviewer: (submissionId, reviewerId) =>
    apiRequest(`/api/admin/submissions/${encodeURIComponent(submissionId)}/assign`, {
      method: "PATCH",
      body: JSON.stringify({ reviewerId }),
    }),

  // --- Reviewer Endpoints ---
  listReviewerSubmissions: async (status = null) => {
    const qs = new URLSearchParams({ size: "100" });
    if (status) qs.set("status", status);
    const data = await apiRequest(`/api/reviewer/submissions?${qs.toString()}`);
    return Array.isArray(data) ? data : (data?.content || []);
  },

  approveReviewerSubmission: (id) =>
    apiRequest(`/api/reviewer/submissions/${encodeURIComponent(id)}/approve`, { method: "PATCH" }),

  rejectReviewerSubmission: (id, rejectionReason) =>
    apiRequest(`/api/reviewer/submissions/${encodeURIComponent(id)}/reject`, {
      method: "PATCH",
      body: JSON.stringify({ rejectionReason }),
    }),

  listReviewerWorkflowTasks: async (status = null) => {
    const qs = new URLSearchParams({ size: "100" });
    if (status) qs.set("status", status);
    const data = await apiRequest(`/api/reviewer/workflow-tasks?${qs.toString()}`);
    return Array.isArray(data) ? data : (data?.content || []);
  },

  approveWorkflowTask: (taskId) =>
    apiRequest(`/api/reviewer/workflow-tasks/${encodeURIComponent(taskId)}/approve`, {
      method: "PATCH",
    }),

  rejectWorkflowTask: (taskId, rejectionReason) =>
    apiRequest(`/api/reviewer/workflow-tasks/${encodeURIComponent(taskId)}/reject`, {
      method: "PATCH",
      body: JSON.stringify({ rejectionReason }),
    }),

  // --- Workflows (WorkflowAdminController) ---
  createWorkflowDraft: (formId, payload) =>
    apiRequest(`/api/forms/${encodeURIComponent(formId)}/workflow`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getWorkflowDraft: (formId) =>
    apiRequest(`/api/forms/${encodeURIComponent(formId)}/workflow/draft`),

  updateWorkflowDraft: (formId, payload) =>
    apiRequest(`/api/forms/${encodeURIComponent(formId)}/workflow/draft`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  saveWorkflow: async (formId, payload) => {
    try {
      return await apiRequest(`/api/forms/${encodeURIComponent(formId)}/workflow/draft`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (err.status === 404 || err.status === 400 || err.status === 409) {
        return apiRequest(`/api/forms/${encodeURIComponent(formId)}/workflow`, {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      throw err;
    }
  },

  validateWorkflow: (formId, graph) =>
    apiRequest(`/api/forms/${encodeURIComponent(formId)}/workflow/validate`, {
      method: "POST",
      body: JSON.stringify({ graph }),
    }),

  publishWorkflow: (formId) =>
    apiRequest(`/api/forms/${encodeURIComponent(formId)}/workflow/publish`, {
      method: "PATCH",
    }),

  getPublishedWorkflow: (formId) =>
    apiRequest(`/api/forms/${encodeURIComponent(formId)}/workflow/published`),

  getWorkflowVersions: (formId) =>
    apiRequest(`/api/forms/${encodeURIComponent(formId)}/workflow/versions`),

  getSubmissionWorkflowHistory: (submissionId) =>
    apiRequest(`/api/submissions/${encodeURIComponent(submissionId)}/workflow`),

  // --- AI Service Proxy Endpoints (Spring Boot -> FastAPI with X-API-Key) ---
  aiGenerateForm: (prompt, organizationContext = null, locale = "en") =>
    apiRequest("/api/ai/generate-form", {
      method: "POST",
      body: JSON.stringify({ prompt, organizationContext, locale }),
    }),

  aiVerifyDocument: (file, documentType, formDataObj) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("document_type", documentType || "Document");
    fd.append("form_data", JSON.stringify(formDataObj || {}));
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
