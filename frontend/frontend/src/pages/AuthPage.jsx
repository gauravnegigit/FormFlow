import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { JotFlowLogo } from "../components/SketchIcons";
import { CheckCircle2, ShieldCheck, ArrowRight, Server, Sparkles, UserCheck } from "lucide-react";

export default function AuthPage() {
  const [mode, setMode] = useState("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const { login, register, loginDemo, backendStatus } = useAuth();
  const navigate = useNavigate();

  const routeByRole = (role) => {
    navigate(role === "admin" ? "/home" : "/home", { replace: true });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (mode === "signup" && password.length < 8) {
      setError("Password must be at least 8 characters (required by backend).");
      return;
    }

    setLoading(true);
    try {
      const loggedInUser =
        mode === "signin"
          ? await login({ email, password })
          : await register({ name, email, password });
      routeByRole(loggedInUser.role);
    } catch (err) {
      const backendMessage =
        err.response?.data?.message ||
        (err.code === "ERR_NETWORK"
          ? "Spring Boot backend at :8080 is not running yet. Use the 'Instant Demo Preview' buttons below to test all workflows and features!"
          : "Invalid email or password. Please check your credentials.");
      setError(backendMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-50 px-4 py-8">
      {/* Top Brand Header */}
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <div className="flex items-center gap-2.5">
          <JotFlowLogo className="h-8 w-8 text-[#FF6100]" />
          <div className="flex flex-col">
            <span className="font-display text-lg font-bold tracking-tight text-[#0A1551]">
              JotFlow
            </span>
            <span className="-mt-1 text-[10px] font-semibold tracking-wider text-[#FF6100] uppercase">
              Workflow Manager
            </span>
          </div>
        </div>

        {/* Backend health status pill */}
        <div
          className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
            backendStatus === "online"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-slate-200 bg-white text-slate-600 shadow-sm"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              backendStatus === "online" ? "bg-emerald-500 animate-pulse" : "bg-amber-400"
            }`}
          />
          <Server className="h-3.5 w-3.5" />
          <span>{backendStatus === "online" ? "Backend Online (8080)" : "Backend Preview Mode"}</span>
        </div>
      </div>

      {/* Main Authentication Card */}
      <div className="mx-auto my-auto w-full max-w-[420px]">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-8 shadow-xl shadow-slate-200/50">
          {/* Header */}
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-[#FF6100]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Streamline Your Approvals</span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A1551]">
              {mode === "signin" ? "Welcome to JotFlow" : "Create JotFlow Account"}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              {mode === "signin"
                ? "Sign in to manage forms, review submissions, and orchestrate approval flows."
                : "Register to build structured multi-step approval workflows."}
            </p>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="mb-6 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError("");
              }}
              className={`rounded-md py-1.5 text-xs font-semibold transition ${
                mode === "signin"
                  ? "border border-slate-200 bg-white text-[#0A1551] shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError("");
              }}
              className={`rounded-md py-1.5 text-xs font-semibold transition ${
                mode === "signup"
                  ? "border border-slate-200 bg-white text-[#0A1551] shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Sign Up
            </button>
          </div>

          {/* Error Notice */}
          {error && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              {error}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rajat Mishra"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF6100] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#FF6100]"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rajat@mnnit.ac.in"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF6100] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#FF6100]"
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700">
                  Password
                </label>
                {mode === "signup" && (
                  <span className="text-[10px] text-slate-400">Min 8 characters</span>
                )}
              </div>
              <input
                type="password"
                required
                minLength={mode === "signup" ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-[#FF6100] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#FF6100]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-jotflow-primary w-full py-2.5 font-semibold"
            >
              {loading ? (
                "Connecting to Server..."
              ) : (
                <span className="flex items-center justify-center gap-1.5">
                  {mode === "signin" ? "Sign In to Workflows" : "Create Account"}
                  <ArrowRight className="h-4 w-4" />
                </span>
              )}
            </button>
          </form>

          {/* Quick Demo Preview Section */}
          <div className="mt-6 border-t border-slate-100 pt-5">
            <p className="mb-2.5 text-center text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Quick Preview (Test Without Backend)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => routeByRole(loginDemo("admin").role)}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white py-2 text-xs font-semibold text-[#0A1551] shadow-sm transition hover:bg-slate-50 hover:border-slate-300"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#FF6100]" />
                <span>Enter as Admin</span>
              </button>
              <button
                type="button"
                onClick={() => routeByRole(loginDemo("user").role)}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <UserCheck className="h-3.5 w-3.5 text-slate-500" />
                <span>Enter as User</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="text-center text-xs text-slate-400">
        JotFlow Workflow Manager • Connected to Spring Boot API (:8080)
      </footer>
    </div>
  );
}

export { AuthPage };
