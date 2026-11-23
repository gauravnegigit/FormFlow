import { useState } from "react";
import { useParams, Link } from "react-router-dom";
import JotFlowNavbar from "../components/JotFlowNavbar";
import { useWorkflow } from "../context/WorkflowContext";
import {
  FileText,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  Type,
  Mail,
  Calendar,
  Hash,
  List,
  AlignLeft,
  Upload,
  Eye,
} from "lucide-react";

const FIELD_TEMPLATES = [
  { type: "text", label: "Single-line Text", icon: Type },
  { type: "email", label: "Email Address", icon: Mail },
  { type: "number", label: "Number Input", icon: Hash },
  { type: "select", label: "Dropdown Select", icon: List },
  { type: "date", label: "Date Picker", icon: Calendar },
  { type: "textarea", label: "Long Textarea", icon: AlignLeft },
];

export default function FormBuilderPage() {
  const { id } = useParams();
  const { getForm, saveFormFields } = useWorkflow();

  const form = getForm(id);

  const [title, setTitle] = useState(form?.title || "");
  const [description, setDescription] = useState(form?.description || "");
  const [fields, setFields] = useState(form?.fields || []);
  const [saveToast, setSaveToast] = useState(false);

  if (!form) {
    return (
      <div className="min-h-screen bg-slate-50">
        <JotFlowNavbar />
        <div className="mx-auto max-w-md py-20 text-center">
          <p className="text-slate-500">Form not found.</p>
          <Link to="/home" className="btn-jotflow-primary mt-4">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const handleAddField = (type) => {
    const template = FIELD_TEMPLATES.find((t) => t.type === type);
    const newField = {
      id: `f-${Date.now()}`,
      label: template ? `New ${template.label}` : "New Question",
      type,
      required: false,
      placeholder: "Enter response here...",
      options: type === "select" ? ["Option 1", "Option 2", "Option 3"] : undefined,
    };
    setFields([...fields, newField]);
  };

  const handleRemoveField = (fieldId) => {
    setFields(fields.filter((f) => f.id !== fieldId));
  };

  const handleUpdateField = (fieldId, key, val) => {
    setFields(fields.map((f) => (f.id === fieldId ? { ...f, [key]: val } : f)));
  };

  const handleSave = () => {
    saveFormFields(form.id, fields, { title, description });
    setSaveToast(true);
    setTimeout(() => setSaveToast(false), 3000);
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-100">
      <JotFlowNavbar />

      {/* Form Builder Subheader */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-100 text-[#FF6100]">
            <FileText className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#0A1551]">{title || "Untitled Form"}</h2>
            <p className="text-[11px] text-slate-400">
              Form Builder • {fields.length} questions configured
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <a
            href={`/f/${form.slug}`}
            target="_blank"
            rel="noreferrer"
            className="btn-jotflow-secondary flex items-center gap-1.5 text-xs"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Preview Form</span>
          </a>

          <button
            onClick={handleSave}
            className="btn-jotflow-primary flex items-center gap-1.5 text-xs"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Changes</span>
          </button>

          {saveToast && (
            <span className="text-xs font-semibold text-emerald-600 animate-fade-in">
              ✓ Saved!
            </span>
          )}
        </div>
      </div>

      {/* Main Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Elements Sidebar */}
        <aside className="w-72 border-r border-slate-200 bg-white p-5 overflow-y-auto">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Form Elements
          </h3>
          <p className="mt-1 text-[11px] text-slate-500">Click to add a field to your form</p>

          <div className="mt-4 space-y-2">
            {FIELD_TEMPLATES.map((tmpl) => {
              const Icon = tmpl.icon;
              return (
                <button
                  key={tmpl.type}
                  onClick={() => handleAddField(tmpl.type)}
                  className="flex w-full items-center gap-3 rounded-lg border border-slate-200/90 bg-slate-50/60 p-2.5 text-left text-xs font-semibold text-slate-700 transition hover:border-[#FF6100] hover:bg-orange-50/50 hover:text-[#0A1551]"
                >
                  <Icon className="h-4 w-4 text-[#FF6100]" />
                  <span>{tmpl.label}</span>
                  <Plus className="ml-auto h-3.5 w-3.5 text-slate-400" />
                </button>
              );
            })}
          </div>

          <div className="mt-8 border-t border-slate-100 pt-5">
            <h4 className="text-xs font-bold text-[#0A1551]">Form Settings</h4>
            <div className="mt-3 space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-600">Form Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-[#FF6100] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs focus:border-[#FF6100] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </aside>

        {/* Center Live Form Canvas */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-8 sm:p-12">
          <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            {/* Header banner */}
            <div className="border-b border-slate-100 pb-5">
              <span className="text-[10px] font-bold tracking-wider text-[#FF6100] uppercase">
                Interactive Form Preview
              </span>
              <h1 className="mt-1 font-display text-2xl font-bold text-[#0A1551]">
                {title || "Untitled Form"}
              </h1>
              {description && <p className="mt-1 text-xs text-slate-500">{description}</p>}
            </div>

            {/* Questions List */}
            <div className="mt-6 space-y-5">
              {fields.map((field, index) => (
                <div
                  key={field.id}
                  className="group relative rounded-xl border border-slate-200/90 bg-white p-4 transition-all hover:border-[#FF6100] hover:shadow-sm"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
                        {index + 1}
                      </span>
                      <input
                        type="text"
                        value={field.label}
                        onChange={(e) => handleUpdateField(field.id, "label", e.target.value)}
                        className="font-semibold text-xs text-slate-800 border-b border-transparent hover:border-slate-300 focus:border-[#FF6100] focus:outline-none px-1 py-0.5"
                      />
                      {field.required && <span className="text-rose-500 text-xs font-bold">*</span>}
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <label className="flex items-center gap-1 text-[11px] text-slate-500 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={field.required}
                          onChange={(e) =>
                            handleUpdateField(field.id, "required", e.target.checked)
                          }
                          className="rounded border-slate-300 text-[#FF6100] focus:ring-[#FF6100]"
                        />
                        <span>Required</span>
                      </label>

                      <button
                        onClick={() => handleRemoveField(field.id)}
                        className="text-slate-400 transition hover:text-rose-600"
                        title="Remove question"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Input Rendering Preview */}
                  <div className="mt-3">
                    {field.type === "textarea" ? (
                      <textarea
                        disabled
                        rows={2}
                        placeholder={field.placeholder || "User enters text here..."}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-400"
                      />
                    ) : field.type === "select" ? (
                      <select
                        disabled
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-400"
                      >
                        {field.options?.map((opt, i) => (
                          <option key={i}>{opt}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        disabled
                        type={field.type}
                        placeholder={field.placeholder || "User enters answer..."}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs text-slate-400"
                      />
                    )}
                  </div>
                </div>
              ))}

              {fields.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-400">
                  No questions added yet. Click an element on the left toolbar to add questions.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
