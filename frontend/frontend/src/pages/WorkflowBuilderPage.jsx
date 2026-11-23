import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import JotFlowNavbar from "../components/JotFlowNavbar";
import { useWorkflow } from "../context/WorkflowContext";
import {
  GitBranch,
  FileText,
  CheckCircle2,
  XCircle,
  Plus,
  Play,
  Save,
  Clock,
  Mail,
  User,
  Settings,
  ChevronDown,
  ArrowDown,
  Sparkles,
  ExternalLink,
  ShieldAlert,
} from "lucide-react";

export default function WorkflowBuilderPage() {
  const { id } = useParams();
  const { getForm, getWorkflow, saveWorkflow, toggleFormStatus } = useWorkflow();

  const form = getForm(id);
  const workflow = getWorkflow(id);

  const [steps, setSteps] = useState(workflow.steps);
  const [selectedStepId, setSelectedStepId] = useState(steps[1]?.id || steps[0]?.id);
  const [saveToast, setSaveToast] = useState(false);
  const [simulationState, setSimulationState] = useState(null); // null | 'trigger' | 'approval' | 'done'

  if (!form) {
    return (
      <div className="min-h-screen bg-slate-50">
        <JotFlowNavbar />
        <div className="mx-auto max-w-md py-20 text-center">
          <p className="text-slate-500">Workflow not found.</p>
          <Link to="/home" className="btn-jotflow-primary mt-4">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const selectedStep = steps.find((s) => s.id === selectedStepId) || steps[0];

  const handleSave = () => {
    saveWorkflow(form.id, steps);
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 3000);
  };

  const handleAddApprovalStep = () => {
    const newStep = {
      id: `step-${Date.now()}`,
      type: "approval",
      title: `${steps.length}. Additional Executive Review`,
      subtitle: "Requires secondary sign-off from department admin",
      badge: "APPROVAL",
      icon: "CheckCircle2",
      config: {
        assignee: "Executive Director (ADMIN)",
        dueInDays: 3,
        allowComments: true,
        actions: ["Approve", "Reject"],
      },
    };
    const updated = [...steps];
    // Insert before the conditional outcome if present
    const branchIndex = updated.findIndex((s) => s.type === "branch");
    if (branchIndex !== -1) {
      updated.splice(branchIndex, 0, newStep);
    } else {
      updated.push(newStep);
    }
    setSteps(updated);
    setSelectedStepId(newStep.id);
  };

  const handleUpdateSelectedConfig = (key, val) => {
    setSteps((prev) =>
      prev.map((s) =>
        s.id === selectedStepId
          ? { ...s, config: { ...(s.config || {}), [key]: val } }
          : s
      )
    );
  };

  const handleRunSimulation = () => {
    setSimulationState("trigger");
    setTimeout(() => {
      setSimulationState("approval");
      setTimeout(() => {
        setSimulationState("done");
        setTimeout(() => setSimulationState(null), 3500);
      }, 1500);
    }, 1200);
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-100">
      <JotFlowNavbar />

      {/* Workflow Builder Subheader */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-100 text-[#FF6100]">
            <GitBranch className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-[#0A1551]">
                {form.title} — Workflow Flowchart
              </h2>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  form.status === "PUBLISHED"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-slate-100 text-slate-600 border border-slate-200"
                }`}
              >
                {form.status}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Visual approval sequence triggered upon form submission
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => toggleFormStatus(form.id)}
            className="btn-jotflow-secondary text-xs"
          >
            {form.status === "PUBLISHED" ? "Switch to Draft" : "Publish Workflow"}
          </button>

          <button
            onClick={handleRunSimulation}
            disabled={simulationState !== null}
            className="flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5 text-indigo-600 fill-indigo-600" />
            <span>{simulationState ? "Simulating..." : "Simulate Flow"}</span>
          </button>

          <button
            onClick={handleSave}
            className="btn-jotflow-primary flex items-center gap-1.5 text-xs"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Workflow</span>
          </button>

          {saveToast && (
            <span className="text-xs font-semibold text-emerald-600 animate-fade-in">
              ✓ Saved!
            </span>
          )}
        </div>
      </div>

      {/* Main Canvas & Right Inspector Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* Visual Workflow Canvas */}
        <div className="canvas-grid relative flex-1 overflow-y-auto p-12">
          <div className="mx-auto flex max-w-xl flex-col items-center">
            {steps.map((step, idx) => {
              const isSelected = selectedStepId === step.id;
              const isSimActive =
                (simulationState === "trigger" && step.type === "trigger") ||
                (simulationState === "approval" && step.type === "approval") ||
                (simulationState === "done" && step.type === "branch");

              return (
                <div key={step.id} className="w-full flex flex-col items-center">
                  {/* Node Card */}
                  <div
                    onClick={() => setSelectedStepId(step.id)}
                    className={`group relative w-full cursor-pointer rounded-2xl border-2 bg-white p-5 shadow-sm transition-all hover:shadow-md ${
                      isSelected
                        ? "border-[#FF6100] shadow-md ring-2 ring-orange-100"
                        : "border-slate-200 hover:border-slate-300"
                    } ${isSimActive ? "ring-4 ring-emerald-400 border-emerald-500 scale-105" : ""}`}
                  >
                    {/* Top Node Pill */}
                    <div className="flex items-center justify-between">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase ${
                          step.type === "trigger"
                            ? "bg-blue-50 text-blue-700 border border-blue-200"
                            : step.type === "approval"
                            ? "bg-orange-50 text-[#FF6100] border border-orange-200"
                            : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        }`}
                      >
                        {step.badge || step.type}
                      </span>

                      <span className="text-[11px] font-semibold text-slate-400">
                        Step {idx + 1}
                      </span>
                    </div>

                    {/* Node Content */}
                    <div className="mt-3 flex items-start gap-3">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          step.type === "trigger"
                            ? "bg-blue-100 text-blue-600"
                            : step.type === "approval"
                            ? "bg-orange-100 text-[#FF6100]"
                            : "bg-emerald-100 text-emerald-600"
                        }`}
                      >
                        {step.type === "trigger" && <FileText className="h-5 w-5" />}
                        {step.type === "approval" && <CheckCircle2 className="h-5 w-5" />}
                        {step.type === "branch" && <GitBranch className="h-5 w-5" />}
                      </div>

                      <div className="flex-1">
                        <h4 className="text-sm font-bold text-[#0A1551]">{step.title}</h4>
                        <p className="mt-0.5 text-xs text-slate-500">{step.subtitle}</p>

                        {/* Step Details Preview */}
                        {step.type === "approval" && (
                          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-600">
                            <span className="flex items-center gap-1 font-medium text-slate-700">
                              <User className="h-3.5 w-3.5 text-[#FF6100]" />
                              {step.config?.assignee || "Admin Reviewer"}
                            </span>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3 text-slate-400" />
                              Due in {step.config?.dueInDays || 2} days
                            </span>
                            <span>•</span>
                            <span className="font-semibold text-emerald-600">Approve</span>
                            <span>/</span>
                            <span className="font-semibold text-rose-600">Reject</span>
                          </div>
                        )}

                        {step.type === "branch" && (
                          <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2 text-emerald-800">
                              <span className="font-bold">✓ Approved Branch</span>
                              <p className="mt-0.5 text-[10px] text-emerald-700 leading-tight">
                                Notification email & calendar sync
                              </p>
                            </div>
                            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2 text-rose-800">
                              <span className="font-bold">✕ Rejected Branch</span>
                              <p className="mt-0.5 text-[10px] text-rose-700 leading-tight">
                                Notification with reviewer feedback
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Flow Connector Arrow */}
                  {idx < steps.length - 1 && (
                    <div className="my-3 flex flex-col items-center">
                      <div className="h-6 w-0.5 bg-slate-300" />
                      <div className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-400 shadow-sm">
                        <ArrowDown className="h-3.5 w-3.5" />
                      </div>
                      <div className="h-6 w-0.5 bg-slate-300" />
                    </div>
                  )}
                </div>
              );
            })}

            {/* Add Step Button */}
            <div className="mt-6 flex flex-col items-center">
              <button
                onClick={handleAddApprovalStep}
                className="flex items-center gap-2 rounded-xl border-2 border-dashed border-[#FF6100]/40 bg-white px-5 py-3 text-xs font-semibold text-[#FF6100] shadow-sm transition hover:border-[#FF6100] hover:bg-orange-50/50"
              >
                <Plus className="h-4 w-4" />
                <span>Add Additional Reviewer Step</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Step Inspector Panel */}
        <aside className="w-80 border-l border-slate-200 bg-white p-6 overflow-y-auto">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Settings className="h-4 w-4 text-slate-400" />
            <h3 className="text-xs font-bold text-[#0A1551] uppercase tracking-wider">
              Step Configuration
            </h3>
          </div>

          <div className="mt-4 space-y-4 text-xs">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">Step Label</label>
              <input
                type="text"
                value={selectedStep.title}
                onChange={(e) => {
                  const val = e.target.value;
                  setSteps((prev) =>
                    prev.map((s) => (s.id === selectedStep.id ? { ...s, title: val } : s))
                  );
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-800 focus:border-[#FF6100] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-700">Step Description</label>
              <textarea
                rows={2}
                value={selectedStep.subtitle}
                onChange={(e) => {
                  const val = e.target.value;
                  setSteps((prev) =>
                    prev.map((s) => (s.id === selectedStep.id ? { ...s, subtitle: val } : s))
                  );
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-800 focus:border-[#FF6100] focus:outline-none"
              />
            </div>

            {selectedStep.type === "approval" && (
              <>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Assigned Approver Role
                  </label>
                  <select
                    value={selectedStep.config?.assignee || "Manager / Lead (ADMIN)"}
                    onChange={(e) => handleUpdateSelectedConfig("assignee", e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-800 focus:border-[#FF6100] focus:outline-none"
                  >
                    <option value="Manager / Lead (ADMIN)">Manager / Lead (ADMIN)</option>
                    <option value="Finance Director (ADMIN)">Finance Director (ADMIN)</option>
                    <option value="Security Lead (ADMIN)">Security Lead (ADMIN)</option>
                    <option value="Team Member (USER)">Team Member (USER)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Decision Deadline (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={selectedStep.config?.dueInDays || 2}
                    onChange={(e) =>
                      handleUpdateSelectedConfig("dueInDays", parseInt(e.target.value) || 1)
                    }
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-slate-800 focus:border-[#FF6100] focus:outline-none"
                  />
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <span className="font-semibold text-slate-700">Approval Actions</span>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="rounded bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800 text-[10px]">
                      APPROVE
                    </span>
                    <span className="rounded bg-rose-100 px-2 py-0.5 font-bold text-rose-800 text-[10px]">
                      REJECT
                    </span>
                  </div>
                </div>
              </>
            )}

            {selectedStep.type === "trigger" && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-blue-900">
                <span className="font-bold">Form Connected</span>
                <p className="mt-1 text-[11px] text-blue-800 leading-tight">
                  This trigger starts automatically whenever a respondent submits{" "}
                  <strong>"{form.title}"</strong>.
                </p>
                <Link
                  to={`/forms/${form.id}/edit`}
                  className="mt-2.5 inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                >
                  <span>Edit Form Fields</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            )}

            {selectedStep.type === "branch" && (
              <div className="space-y-3">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                  <span className="font-bold text-emerald-800">Approved Outcome:</span>
                  <p className="mt-1 text-[11px] text-emerald-700">
                    Sends approval confirmation email to submitter and records status as{" "}
                    <strong>APPROVED</strong> in database.
                  </p>
                </div>
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-900">
                  <span className="font-bold text-rose-800">Rejected Outcome:</span>
                  <p className="mt-1 text-[11px] text-rose-700">
                    Sends rejection notification with reviewer comments and marks status as{" "}
                    <strong>REJECTED</strong>.
                  </p>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
