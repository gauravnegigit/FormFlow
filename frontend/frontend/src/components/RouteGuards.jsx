import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function getDefaultRouteForRole(role) {
  if (role === "super_admin") return "/platform";
  if (role === "admin") return "/admin";
  if (role === "reviewer") return "/forms/all/submissions";
  return "/home";
}

export function RequireAuth({ allowedRoles }) {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  return <Outlet />;
}

export function RedirectIfAuthenticated() {
  const { user } = useAuth();

  if (user) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
  }

  return <Outlet />;
}

export default { RequireAuth, RedirectIfAuthenticated };
