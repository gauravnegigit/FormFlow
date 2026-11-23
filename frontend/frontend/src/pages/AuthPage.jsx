import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { FluxiaMark } from "../components/SketchIcons";

export default function AuthPage() {
  const [mode, setMode] = useState("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const { login, register, loginDemo } = useAuth();
  const navigate = useNavigate();

  const routeByRole = (role) => {
    navigate(role === "admin" ? "/admin" : "/home", { replace: true });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const loggedInUser =
        mode === "signin"
          ? await login({ email, password })
          : await register({ name, email, password });
      routeByRole(loggedInUser.role);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Backend server is not running yet. Click 'Enter as User' or 'Enter as Admin' below to preview."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAuth = () => {
    const baseUrl = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080/api";
    window.location.href = `${baseUrl}/oauth2/authorization/google`;
  };

  return (
    <div className="min-h-screen bg-[#F6F6F6] flex flex-col justify-between px-4 py-8">
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 font-display font-bold text-lg tracking-tight text-[#111111]"
        >
          <FluxiaMark className="w-7 h-7 text-[#111111]" />
          <span>FLUXIA</span>
        </Link>
        <Link to="/" className="text-sm text-[#666666] hover:text-[#111111]">
          ← Back to home
        </Link>
      </div>

      <div className="w-full max-w-[420px] mx-auto my-auto">
        <div className="rounded-2xl border border-[#E5E5E5] bg-white p-8">
          <div className="mb-6">
            <span className="eyebrow-pill mb-3">Let the Form Flow</span>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#111111]">
              {mode === "signin" ? "Welcome back" : "Create your workspace"}
            </h1>
            <p className="mt-1 text-sm text-[#666666]">
              {mode === "signin"
                ? "Sign in to manage forms, submissions, and approvals."
                : "Start building forms and structured approval flows."}
            </p>
          </div>

          <div className="grid grid-cols-2 rounded-lg bg-[#F6F6F6] p-1 border border-[#E5E5E5] mb-6">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError("");
              }}
              className={`rounded-md py-1.5 text-sm font-medium transition ${mode === "signin"
                  ? "bg-white text-[#111111] border border-[#E5E5E5]"
                  : "text-[#666666] hover:text-[#111111]"
                }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError("");
              }}
              className={`rounded-md py-1.5 text-sm font-medium transition ${mode === "signup"
                  ? "bg-white text-[#111111] border border-[#E5E5E5]"
                  : "text-[#666666] hover:text-[#111111]"
                }`}
            >
              Sign up
            </button>
          </div>

          <button type="button" onClick={handleGoogleAuth} className="btn-secondary w-full mb-4">
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            Continue with Google
          </button>

          <div className="relative my-5 flex items-center justify-center">
            <div className="border-t border-[#E5E5E5] w-full" />
            <span className="bg-white px-3 text-xs text-[#8E8E8E]">or with email</span>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <div>
                <label className="block text-xs font-medium text-[#111111] mb-1.5">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rajat Mishra"
                  className="w-full rounded-md border border-[#E5E5E5] bg-white px-3 py-2 text-sm text-[#111111] placeholder-[#8E8E8E] focus:border-[#161616] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#111111] mb-1.5">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@mnnit.ac.in"
                className="w-full rounded-md border border-[#E5E5E5] bg-white px-3 py-2 text-sm text-[#111111] placeholder-[#8E8E8E] focus:border-[#161616] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#111111] mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-md border border-[#E5E5E5] bg-white px-3 py-2 text-sm text-[#111111] placeholder-[#8E8E8E] focus:border-[#161616] focus:outline-none"
              />
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? "Authenticating..." : mode === "signin" ? "Sign in" : "Create account"}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E5E5E5]">
            <p className="text-[11px] font-medium text-[#666666] mb-2.5 text-center">
              Quick Preview (Test Without Backend)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => routeByRole(loginDemo("user").role)}
                className="rounded-md border border-[#E5E5E5] bg-[#F6F6F6] py-1.5 text-xs font-medium text-[#111111] hover:bg-[#EAEAEA] transition"
              >
                Enter as User
              </button>
              <button
                type="button"
                onClick={() => routeByRole(loginDemo("admin").role)}
                className="rounded-md bg-[#161616] py-1.5 text-xs font-medium text-white hover:bg-[#2A2A2A] transition"
              >
                Enter as Admin
              </button>
            </div>
          </div>
        </div>
      </div>

      <p className="text-center text-xs text-[#8E8E8E]">FLUXIA • Built by Team 4 guys 1 repo</p>
    </div>
  );
}