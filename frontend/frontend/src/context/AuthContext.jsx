/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect } from "react";
import { authApi, normalizeRole } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("fluxia_user");
    return saved ? JSON.parse(saved) : null;
  });

  const [backendStatus, setBackendStatus] = useState("checking"); // 'online' | 'offline' | 'checking'

  const checkBackendHealth = async () => {
    try {
      await authApi.testPublic();
      setBackendStatus("online");
    } catch {
      setBackendStatus("offline");
    }
  };

  useEffect(() => {
    checkBackendHealth();
    const interval = setInterval(checkBackendHealth, 30000);
    return () => clearInterval(interval);
  }, []);

  const persistSession = (token, userData) => {
    const normalizedUser = {
      ...userData,
      role: normalizeRole(userData.role),
    };
    localStorage.setItem("fluxia_token", token);
    localStorage.setItem("fluxia_user", JSON.stringify(normalizedUser));
    setUser(normalizedUser);
    return normalizedUser;
  };

  const login = async ({ email, password }) => {
    const { data } = await authApi.login({ email, password });
    const token = data.accessToken || data.token;
    const userPayload = {
      id: data.userId || data.id,
      name: data.name || email.split("@")[0],
      email: data.email || email,
      role: data.role || "ADMIN",
    };
    return persistSession(token, userPayload);
  };

  const register = async ({ name, email, password }) => {
    const { data } = await authApi.register({ name, email, password });
    // After register (UserResponse), attempt immediate login to obtain the JWT accessToken
    try {
      return await login({ email, password });
    } catch {
      const userPayload = {
        id: data.id,
        name: data.name || name,
        email: data.email || email,
        role: data.role || "ADMIN",
      };
      return persistSession("mock-jwt-session", userPayload);
    }
  };

  const loginDemo = (role = "admin") => {
    const mockUser = {
      id: role === "admin" ? "usr_admin_01" : "usr_user_01",
      name: role === "admin" ? "Admin Lead" : "Team Member",
      email: role === "admin" ? "admin@jotflow.io" : "user@jotflow.io",
      role: normalizeRole(role),
    };
    return persistSession(`demo-jwt-${role}`, mockUser);
  };

  const logout = () => {
    localStorage.removeItem("fluxia_token");
    localStorage.removeItem("fluxia_user");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        backendStatus,
        checkBackendHealth,
        login,
        register,
        loginDemo,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

export default AuthContext;
