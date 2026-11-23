import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { RequireAuth, RedirectIfAuthenticated } from "./components/RouteGuards";
import AuthPage from "./pages/AuthPage";

const Placeholder = ({ title }) => (
  <div className="p-8 font-display text-xl font-bold">{title}</div>
);

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/auth" replace />} />
          <Route path="/f/:slug" element={<Placeholder title="Public Form (/f/:slug)" />} />

          <Route element={<RedirectIfAuthenticated />}>
            <Route path="/auth" element={<AuthPage />} />
          </Route>

          <Route element={<RequireAuth allowedRoles={["user"]} />}>
            <Route path="/home" element={<Placeholder title="User Home Dashboard (/home)" />} />
          </Route>

          <Route element={<RequireAuth allowedRoles={["user", "admin"]} />}>
            <Route path="/forms/:id/edit" element={<Placeholder title="Form Builder (/forms/:id/edit)" />} />
            <Route path="/forms/:id/submissions" element={<Placeholder title="Submissions & Review Drawer" />} />
          </Route>

          <Route element={<RequireAuth allowedRoles={["admin"]} />}>
            <Route path="/admin" element={<Placeholder title="Admin Dashboard (/admin)" />} />
            <Route path="/forms/:id/workflow" element={<Placeholder title="Workflow Creation (/forms/:id/workflow)" />} />
            <Route path="/admin/users" element={<Placeholder title="Manage Users (/admin/users)" />} />
            <Route path="/admin/audit" element={<Placeholder title="Audit Log (/admin/audit)" />} />
          </Route>

          <Route path="*" element={<Navigate to="/auth" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}