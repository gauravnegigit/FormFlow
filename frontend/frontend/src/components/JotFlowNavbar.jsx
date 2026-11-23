import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useWorkflow } from "../context/WorkflowContext";
import { JotFlowLogo } from "./SketchIcons";
import {
  Layers,
  FileText,
  GitBranch,
  Inbox,
  ExternalLink,
  Shield,
  LogOut,
  ChevronRight,
  Server,
  Sparkles,
} from "lucide-react";

export default function JotFlowNavbar() {
  const { user, backendStatus, logout } = useAuth();
  const { getForm } = useWorkflow();
  const location = useLocation();
  const navigate = useNavigate();
  const { id } = useParams();

  const currentForm = id ? getForm(id) : null;
  const isWorkflowRoute = location.pathname.startsWith("/forms/");

  const handleSignOut = () => {
    logout();
    navigate("/auth");
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Left: Brand & Breadcrumb */}
        <div className="flex items-center gap-3">
          <Link
            to="/home"
            className="flex items-center gap-2.5 transition hover:opacity-90"
            title="JotFlow Workflow Manager Home"
          >
            <JotFlowLogo className="h-8 w-8 text-[#FF6100]" />
            <div className="flex flex-col">
              <span className="font-display text-lg font-bold tracking-tight text-[#0A1551]">
                JotFlow
              </span>
              <span className="-mt-1 text-[10px] font-semibold tracking-wider text-[#FF6100] uppercase">
                Workflow Manager
              </span>
            </div>
          </Link>

          {isWorkflowRoute && currentForm && (
            <div className="hidden items-center gap-2 md:flex">
              <ChevronRight className="h-4 w-4 text-slate-300" />
              <Link
                to="/home"
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Workflows
              </Link>
              <ChevronRight className="h-3 w-3 text-slate-300" />
              <span className="max-w-[200px] truncate text-xs font-semibold text-slate-800">
                {currentForm.title}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  currentForm.status === "PUBLISHED"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-amber-50 text-amber-700 border border-amber-200"
                }`}
              >
                {currentForm.status}
              </span>
            </div>
          )}
        </div>

        {/* Center: JotFlow Signature Workflow Tabs (Build / Workflow / Submissions / Publish) */}
        {isWorkflowRoute && currentForm ? (
          <nav className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1">
            <Link
              to={`/forms/${currentForm.id}/edit`}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                location.pathname.endsWith("/edit")
                  ? "bg-white text-[#FF6100] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>BUILD</span>
            </Link>

            <Link
              to={`/forms/${currentForm.id}/workflow`}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                location.pathname.endsWith("/workflow")
                  ? "bg-white text-[#FF6100] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span>WORKFLOW</span>
            </Link>

            <Link
              to={`/forms/${currentForm.id}/submissions`}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                location.pathname.endsWith("/submissions")
                  ? "bg-white text-[#FF6100] shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Inbox className="h-3.5 w-3.5" />
              <span>SUBMISSIONS</span>
            </Link>

            <a
              href={`/f/${currentForm.slug}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
              title="Open Public Form in new tab"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>PREVIEW</span>
            </a>
          </nav>
        ) : (
          <nav className="hidden items-center gap-1 md:flex">
            <Link
              to="/home"
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                location.pathname === "/home"
                  ? "bg-slate-100 text-[#0A1551]"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Layers className="h-3.5 w-3.5 text-[#FF6100]" />
              <span>All Workflows</span>
            </Link>

            {user?.role === "admin" && (
              <Link
                to="/admin"
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  location.pathname === "/admin"
                    ? "bg-slate-100 text-[#0A1551]"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Shield className="h-3.5 w-3.5 text-indigo-600" />
                <span>Admin Console</span>
              </Link>
            )}
          </nav>
        )}

        {/* Right: Backend connectivity, user profile & logout */}
        <div className="flex items-center gap-3">
          {/* Backend Status Pill */}
          <div
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium sm:flex ${
              backendStatus === "online"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-slate-100 text-slate-600"
            }`}
            title={
              backendStatus === "online"
                ? "Spring Boot backend at :8080 is online and responding to API requests"
                : "Backend offline — running in local preview mode. Start backend at :8080 to sync."
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${
                backendStatus === "online" ? "bg-emerald-500 animate-pulse" : "bg-amber-400"
              }`}
            />
            <Server className="h-3 w-3" />
            <span>{backendStatus === "online" ? "API Online" : "Preview Mode"}</span>
          </div>

          {/* User Profile Pill */}
          {user && (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0A1551] text-[11px] font-bold text-white">
                {user.name?.charAt(0)?.toUpperCase() || "U"}
              </div>
              <div className="hidden flex-col text-left sm:flex">
                <span className="text-xs font-semibold text-slate-800 leading-tight">
                  {user.name || "User"}
                </span>
                <span className="text-[10px] font-medium text-[#FF6100] uppercase">
                  {user.role || "ADMIN"}
                </span>
              </div>
            </div>
          )}

          {/* Logout */}
          <button
            onClick={handleSignOut}
            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
