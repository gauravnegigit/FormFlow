import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import JotFlowNavbar from "../components/JotFlowNavbar";
import { useWorkflow } from "../context/WorkflowContext";
import { useAuth } from "../context/AuthContext";
import {
  Layers,
  Plus,
  GitBranch,
  FileText,
  Inbox,
  ExternalLink,
  Clock,
  CheckCircle2,
  AlertCircle,
  MoreVertical,
  Trash2,
  Power,
  Sparkles,
  ArrowRight,
  Search,
} from "lucide-react";

export default function DashboardPage() {
  const { forms, submissions, createWorkflow, toggleFormStatus, deleteWorkflow } = useWorkflow();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");

  const pendingSubmissions = submissions.filter((s) => s.status === "PENDING").length;
  const approvedSubmissions = submissions.filter((s) => s.status === "APPROVED").length;
  const publishedForms = forms.filter((f) => f.status === "PUBLISHED").length;

  const filteredForms = forms.filter((form) => {
    const matchesSearch =
      form.title.toLowerCase().includes(search.toLowerCase()) ||
      form.description.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = filterStatus === "ALL" || form.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const handleCreateNew = (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const created = createWorkflow({ title: newTitle.trim(), description: newDesc.trim() });
    setShowCreateModal(false);
    setNewTitle("");
    setNewDesc("");
    navigate(`/forms/${created.id}/workflow`);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <JotFlowNavbar />

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Welcome Header */}
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A1551] sm:text-3xl">
              Workflow Workspace
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage your approval workflows, build responsive forms, and review incoming submissions.
            </p>
          </div>

          <button
            onClick={() => setShowCreateModal(true)}
            className="btn-jotflow-primary flex items-center gap-2 self-start md:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Create New Workflow</span>
          </button>
        </div>

        {/* Metrics Grid */}
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Total Workflows</span>
              <Layers className="h-4 w-4 text-[#FF6100]" />
            </div>
            <div className="mt-2 text-2xl font-bold text-[#0A1551]">{forms.length}</div>
            <span className="text-[11px] font-medium text-emerald-600">
              {publishedForms} Active & Published
            </span>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Pending Approvals</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 text-2xl font-bold text-amber-600">{pendingSubmissions}</div>
            <span className="text-[11px] font-medium text-slate-400">Requires reviewer sign-off</span>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Approved Requests</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2 text-2xl font-bold text-emerald-600">{approvedSubmissions}</div>
            <span className="text-[11px] font-medium text-slate-400">Resolved successfully</span>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-medium">Total Submissions</span>
              <Inbox className="h-4 w-4 text-indigo-500" />
            </div>
            <div className="mt-2 text-2xl font-bold text-[#0A1551]">{submissions.length}</div>
            <span className="text-[11px] font-medium text-slate-400">All-time form responses</span>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search workflows by title or keywords..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-4 text-xs text-slate-800 placeholder-slate-400 focus:border-[#FF6100] focus:outline-none focus:ring-1 focus:ring-[#FF6100]"
            />
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1 text-xs">
            {["ALL", "PUBLISHED", "DRAFT"].map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`rounded-md px-3 py-1 font-medium transition ${
                  filterStatus === status
                    ? "bg-[#0A1551] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Workflows Grid */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredForms.map((form) => {
            const formSubmissions = submissions.filter((s) => s.formId === form.id);
            const formPending = formSubmissions.filter((s) => s.status === "PENDING").length;

            return (
              <div
                key={form.id}
                className="group flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-6 shadow-sm transition hover:border-[#FF6100]/60 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        form.status === "PUBLISHED"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-600 border border-slate-200"
                      }`}
                    >
                      {form.status}
                    </span>

                    <button
                      onClick={() => toggleFormStatus(form.id)}
                      className="text-xs text-slate-400 hover:text-slate-700"
                      title={form.status === "PUBLISHED" ? "Unpublish to Draft" : "Publish Form"}
                    >
                      <Power
                        className={`h-4 w-4 ${
                          form.status === "PUBLISHED" ? "text-emerald-500" : "text-slate-400"
                        }`}
                      />
                    </button>
                  </div>

                  <h3 className="mt-3 font-display text-base font-bold text-[#0A1551] group-hover:text-[#FF6100] transition">
                    {form.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                    {form.description}
                  </p>

                  <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-3 text-[11px] text-slate-400">
                    <span>{form.fields.length} form questions</span>
                    <span>•</span>
                    <span>{formSubmissions.length} submissions</span>
                    {formPending > 0 && (
                      <>
                        <span>•</span>
                        <span className="font-semibold text-amber-600">
                          {formPending} pending
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Card Action Buttons */}
                <div className="mt-6 border-t border-slate-100 pt-4">
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      to={`/forms/${form.id}/workflow`}
                      className="flex items-center justify-center gap-1.5 rounded-lg bg-orange-50 px-3 py-1.5 text-xs font-semibold text-[#FF6100] transition hover:bg-[#FF6100] hover:text-white"
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                      <span>Workflow</span>
                    </Link>

                    <Link
                      to={`/forms/${form.id}/submissions`}
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <Inbox className="h-3.5 w-3.5 text-slate-500" />
                      <span>Submissions</span>
                    </Link>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                    <Link
                      to={`/forms/${form.id}/edit`}
                      className="hover:text-slate-700 hover:underline"
                    >
                      Edit Fields
                    </Link>

                    <a
                      href={`/f/${form.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 hover:text-[#FF6100]"
                    >
                      <span>Public Form</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {filteredForms.length === 0 && (
          <div className="mt-12 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Layers className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 font-display text-base font-bold text-slate-800">
              No workflows found
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Try adjusting your search filters or create a brand new workflow.
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="btn-jotflow-primary mt-4"
            >
              Create New Workflow
            </button>
          </div>
        )}
      </main>

      {/* Create Workflow Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#FF6100]" />
                <h3 className="font-display text-lg font-bold text-[#0A1551]">
                  Create Workflow
                </h3>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateNew} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Workflow Name
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Equipment Request & Approval"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 placeholder-slate-400 focus:border-[#FF6100] focus:outline-none focus:ring-1 focus:ring-[#FF6100]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Briefly describe what this workflow is used for..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 placeholder-slate-400 focus:border-[#FF6100] focus:outline-none focus:ring-1 focus:ring-[#FF6100]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn-jotflow-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-jotflow-primary">
                  <span>Create & Launch Builder</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
