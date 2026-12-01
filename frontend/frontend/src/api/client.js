import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:8080/api",
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 8000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("fluxia_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("fluxia_token");
      localStorage.removeItem("fluxia_user");
      if (window.location.pathname !== "/auth") {
        window.location.href = "/auth";
      }
    }
    return Promise.reject(error);
  }
);

export function normalizeRole(rawRole = "USER") {
  const cleaned = String(rawRole).replace(/^ROLE_/i, "").toUpperCase();
  if (cleaned === "ADMIN") return "admin";
  if (cleaned === "REVIEWER") return "reviewer";
  if (cleaned === "SUPER_ADMIN") return "super_admin";
  return "user";
}

export const authApi = {
  login: (credentials) => api.post("/auth/login", credentials),
  register: (userData) => api.post("/auth/register", userData),
  testPublic: () => api.get("/auth/test-public"),
  testProtected: () => api.get("/auth/test-protected"),
};

export default api;
