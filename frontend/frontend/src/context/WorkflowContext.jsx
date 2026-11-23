/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect } from "react";

const WorkflowContext = createContext(null);

const INITIAL_FORMS = [
  {
    id: "wf-leave-01",
    slug: "leave-request",
    title: "Employee Leave & PTO Request",
    description: "Standard workflow for vacation, medical, and personal time-off approvals.",
    status: "PUBLISHED",
    updatedAt: "Today, 10:45 AM",
    fields: [
      { id: "f1", label: "Full Name", type: "text", required: true, placeholder: "e.g. John Doe" },
      { id: "f2", label: "Work Email", type: "email", required: true, placeholder: "john@company.com" },
      { id: "f3", label: "Leave Type", type: "select", required: true, options: ["Vacation / PTO", "Sick Leave", "Parental Leave", "Unpaid Leave"] },
      { id: "f4", label: "Start Date", type: "date", required: true },
      { id: "f5", label: "End Date", type: "date", required: true },
      { id: "f6", label: "Reason for Time-Off", type: "textarea", required: false, placeholder: "Brief notes for team planning..." },
    ],
  },
  {
    id: "wf-purchase-02",
    slug: "purchase-approval",
    title: "Vendor Purchase & Expense Approval",
    description: "Procurement review routing for invoices, software licenses, and capital expenditures.",
    status: "PUBLISHED",
    updatedAt: "Yesterday, 3:20 PM",
    fields: [
      { id: "p1", label: "Requester Name", type: "text", required: true, placeholder: "e.g. Sarah Miller" },
      { id: "p2", label: "Department", type: "select", required: true, options: ["Engineering", "Product", "Marketing", "Sales", "HR"] },
      { id: "p3", label: "Vendor / Merchant", type: "text", required: true, placeholder: "e.g. AWS, Figma, Google" },
      { id: "p4", label: "Estimated Amount ($)", type: "number", required: true, placeholder: "5000" },
      { id: "p5", label: "Business Need & Justification", type: "textarea", required: true, placeholder: "Describe why this purchase is required..." },
    ],
  },
  {
    id: "wf-access-03",
    slug: "it-access-request",
    title: "IT System & Production Access",
    description: "Multi-level security approval for internal databases, AWS IAM, and VPN permissions.",
    status: "DRAFT",
    updatedAt: "Nov 21, 2026",
    fields: [
      { id: "a1", label: "Staff Member", type: "text", required: true },
      { id: "a2", label: "System Name", type: "select", required: true, options: ["Production DB", "Kubernetes Cluster", "Internal Admin Panel", "Customer Stripe Dashboard"] },
      { id: "a3", label: "Access Level", type: "select", required: true, options: ["Read-Only", "Read/Write", "Full Administrator"] },
      { id: "a4", label: "Access Duration (Days)", type: "number", required: true, placeholder: "14" },
    ],
  },
];

const INITIAL_WORKFLOWS = {
  "wf-leave-01": {
    steps: [
      {
        id: "step-1",
        type: "trigger",
        title: "1. Form Submission Trigger",
        subtitle: "Runs automatically when user submits Leave Request",
        badge: "TRIGGER",
        icon: "FileText",
        config: { formTitle: "Employee Leave & PTO Request", notifySubmitter: true },
      },
      {
        id: "step-2",
        type: "approval",
        title: "2. Manager & Lead Approval",
        subtitle: "Assigned to Team Manager (requires review decision)",
        badge: "APPROVAL",
        icon: "CheckCircle2",
        config: {
          assignee: "Manager / Lead (ADMIN)",
          dueInDays: 2,
          allowComments: true,
          actions: ["Approve", "Reject"],
        },
      },
      {
        id: "step-3",
        type: "branch",
        title: "3. Conditional Outcomes",
        subtitle: "Routes dynamically based on manager review decision",
        badge: "BRANCH",
        icon: "GitBranch",
        branches: [
          {
            outcome: "APPROVED",
            label: "If Approved",
            action: "Send Approval Confirmation Email to Submitter & Log Calendar Event",
            color: "emerald",
          },
          {
            outcome: "REJECTED",
            label: "If Rejected",
            action: "Send Rejection Notice with Reviewer Notes to Submitter",
            color: "rose",
          },
        ],
      },
    ],
  },
  "wf-purchase-02": {
    steps: [
      {
        id: "step-1",
        type: "trigger",
        title: "1. Purchase Request Submitted",
        subtitle: "When a new expense or invoice is logged",
        badge: "TRIGGER",
        icon: "FileText",
        config: { formTitle: "Vendor Purchase & Expense Approval" },
      },
      {
        id: "step-2",
        type: "approval",
        title: "2. Department Head Sign-off",
        subtitle: "Reviews budget alignment and vendor quotes",
        badge: "APPROVAL",
        icon: "CheckCircle2",
        config: { assignee: "Finance Director (ADMIN)", dueInDays: 3, actions: ["Approve", "Reject"] },
      },
      {
        id: "step-3",
        type: "branch",
        title: "3. Outcome Automation",
        subtitle: "Automatic notifications and ERP synchronization",
        badge: "BRANCH",
        icon: "GitBranch",
        branches: [
          { outcome: "APPROVED", label: "If Approved", action: "Trigger PO Generation & Notify Vendor", color: "emerald" },
          { outcome: "REJECTED", label: "If Rejected", action: "Notify Requester with Reason", color: "rose" },
        ],
      },
    ],
  },
  "wf-access-03": {
    steps: [
      {
        id: "step-1",
        type: "trigger",
        title: "1. Access Request Submitted",
        subtitle: "Triggered on IT Access Form submission",
        badge: "TRIGGER",
        icon: "FileText",
      },
      {
        id: "step-2",
        type: "approval",
        title: "2. Security Operations Review",
        subtitle: "Verifies MFA and compliance requirements",
        badge: "APPROVAL",
        icon: "CheckCircle2",
        config: { assignee: "Security Lead (ADMIN)", dueInDays: 1 },
      },
    ],
  },
};

const INITIAL_SUBMISSIONS = [
  {
    id: "sub-101",
    formId: "wf-leave-01",
    formTitle: "Employee Leave & PTO Request",
    submitterName: "Alex Rivera",
    submitterEmail: "alex.rivera@company.com",
    submittedAt: "2026-11-22 14:15",
    status: "PENDING",
    responses: {
      "Full Name": "Alex Rivera",
      "Work Email": "alex.rivera@company.com",
      "Leave Type": "Vacation / PTO",
      "Start Date": "2026-12-01",
      "End Date": "2026-12-08",
      "Reason for Time-Off": "Annual family holiday trip. Handover notes shared with team.",
    },
    reviewNote: "",
  },
  {
    id: "sub-102",
    formId: "wf-leave-01",
    formTitle: "Employee Leave & PTO Request",
    submitterName: "Priya Sharma",
    submitterEmail: "priya.s@company.com",
    submittedAt: "2026-11-21 09:30",
    status: "APPROVED",
    responses: {
      "Full Name": "Priya Sharma",
      "Work Email": "priya.s@company.com",
      "Leave Type": "Sick Leave",
      "Start Date": "2026-11-21",
      "End Date": "2026-11-23",
      "Reason for Time-Off": "Flu recovery. Available via Slack for urgent blockers.",
    },
    reviewedBy: "Admin Lead",
    reviewedAt: "2026-11-21 11:00",
    reviewNote: "Approved. Take rest and recover quickly!",
  },
  {
    id: "sub-103",
    formId: "wf-purchase-02",
    formTitle: "Vendor Purchase & Expense Approval",
    submitterName: "David Chen",
    submitterEmail: "david.c@company.com",
    submittedAt: "2026-11-22 16:40",
    status: "PENDING",
    responses: {
      "Requester Name": "David Chen",
      "Department": "Engineering",
      "Vendor / Merchant": "Datadog APM License",
      "Estimated Amount ($)": "7,800",
      "Business Need & Justification": "Annual renewal for production log monitoring and alert latency reduction.",
    },
    reviewNote: "",
  },
  {
    id: "sub-104",
    formId: "wf-purchase-02",
    formTitle: "Vendor Purchase & Expense Approval",
    submitterName: "Marcus Vance",
    submitterEmail: "marcus.v@company.com",
    submittedAt: "2026-11-20 18:10",
    status: "REJECTED",
    responses: {
      "Requester Name": "Marcus Vance",
      "Department": "Marketing",
      "Vendor / Merchant": "Custom Swag Vendor",
      "Estimated Amount ($)": "12,500",
      "Business Need & Justification": "Q1 conference merchandise.",
    },
    reviewedBy: "Admin Lead",
    reviewedAt: "2026-11-21 08:45",
    reviewNote: "Exceeds quarterly discretionary budget. Please get a revised quote under $5,000.",
  },
];

export function WorkflowProvider({ children }) {
  const [forms, setForms] = useState(() => {
    const saved = localStorage.getItem("jotflow_forms");
    return saved ? JSON.parse(saved) : INITIAL_FORMS;
  });

  const [workflows, setWorkflows] = useState(() => {
    const saved = localStorage.getItem("jotflow_workflows");
    return saved ? JSON.parse(saved) : INITIAL_WORKFLOWS;
  });

  const [submissions, setSubmissions] = useState(() => {
    const saved = localStorage.getItem("jotflow_submissions");
    return saved ? JSON.parse(saved) : INITIAL_SUBMISSIONS;
  });

  useEffect(() => {
    localStorage.setItem("jotflow_forms", JSON.stringify(forms));
  }, [forms]);

  useEffect(() => {
    localStorage.setItem("jotflow_workflows", JSON.stringify(workflows));
  }, [workflows]);

  useEffect(() => {
    localStorage.setItem("jotflow_submissions", JSON.stringify(submissions));
  }, [submissions]);

  const getForm = (idOrSlug) => {
    return forms.find((f) => f.id === idOrSlug || f.slug === idOrSlug) || null;
  };

  const getWorkflow = (formId) => {
    return (
      workflows[formId] || {
        steps: [
          {
            id: "step-1",
            type: "trigger",
            title: "1. Form Submission Trigger",
            subtitle: "Runs automatically when user submits form",
            badge: "TRIGGER",
          },
          {
            id: "step-2",
            type: "approval",
            title: "2. Manager Approval Step",
            subtitle: "Assigned to Admin Reviewer",
            badge: "APPROVAL",
          },
        ],
      }
    );
  };

  const saveWorkflow = (formId, updatedSteps) => {
    setWorkflows((prev) => ({
      ...prev,
      [formId]: { ...prev[formId], steps: updatedSteps },
    }));
  };

  const saveFormFields = (formId, updatedFields, meta = {}) => {
    setForms((prev) =>
      prev.map((f) =>
        f.id === formId
          ? {
              ...f,
              fields: updatedFields,
              title: meta.title || f.title,
              description: meta.description !== undefined ? meta.description : f.description,
              updatedAt: "Just now",
            }
          : f
      )
    );
  };

  const createWorkflow = ({ title, description }) => {
    const id = `wf-${Date.now()}`;
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    const newForm = {
      id,
      slug: slug || `form-${Date.now()}`,
      title,
      description: description || "Automated form and workflow approval flow.",
      status: "DRAFT",
      updatedAt: "Just now",
      fields: [
        { id: "f1", label: "Full Name", type: "text", required: true, placeholder: "e.g. John Doe" },
        { id: "f2", label: "Email Address", type: "email", required: true, placeholder: "john@company.com" },
        { id: "f3", label: "Details / Message", type: "textarea", required: true, placeholder: "Type your request here..." },
      ],
    };

    const newWorkflow = {
      steps: [
        {
          id: "step-1",
          type: "trigger",
          title: "1. Form Submission Trigger",
          subtitle: `Runs when someone fills "${title}"`,
          badge: "TRIGGER",
        },
        {
          id: "step-2",
          type: "approval",
          title: "2. Approval Decision",
          subtitle: "Assigned to ADMIN reviewer",
          badge: "APPROVAL",
          config: { assignee: "ADMIN", dueInDays: 2, actions: ["Approve", "Reject"] },
        },
        {
          id: "step-3",
          type: "branch",
          title: "3. Workflow Outcomes",
          subtitle: "Routes based on reviewer action",
          badge: "BRANCH",
          branches: [
            { outcome: "APPROVED", label: "If Approved", action: "Send Approval Email & Finalize", color: "emerald" },
            { outcome: "REJECTED", label: "If Rejected", action: "Send Rejection Email", color: "rose" },
          ],
        },
      ],
    };

    setForms((prev) => [newForm, ...prev]);
    setWorkflows((prev) => ({ ...prev, [id]: newWorkflow }));
    return newForm;
  };

  const toggleFormStatus = (formId) => {
    setForms((prev) =>
      prev.map((f) => {
        if (f.id === formId) {
          const nextStatus = f.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
          return { ...f, status: nextStatus, updatedAt: "Just now" };
        }
        return f;
      })
    );
  };

  const deleteWorkflow = (formId) => {
    setForms((prev) => prev.filter((f) => f.id !== formId));
    setSubmissions((prev) => prev.filter((s) => s.formId !== formId));
  };

  const submitFormResponse = (formId, responses, submitter = {}) => {
    const form = getForm(formId);
    const newSub = {
      id: `sub-${Math.floor(1000 + Math.random() * 9000)}`,
      formId: form ? form.id : formId,
      formTitle: form ? form.title : "Form Submission",
      submitterName: submitter.name || responses["Full Name"] || responses["Requester Name"] || "Guest User",
      submitterEmail: submitter.email || responses["Work Email"] || responses["Email Address"] || "guest@user.com",
      submittedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
      status: "PENDING",
      responses,
      reviewNote: "",
    };

    setSubmissions((prev) => [newSub, ...prev]);
    return newSub;
  };

  const reviewSubmission = (submissionId, status, note = "", reviewerName = "Admin") => {
    setSubmissions((prev) =>
      prev.map((sub) =>
        sub.id === submissionId
          ? {
              ...sub,
              status,
              reviewNote: note,
              reviewedBy: reviewerName,
              reviewedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
            }
          : sub
      )
    );
  };

  return (
    <WorkflowContext.Provider
      value={{
        forms,
        workflows,
        submissions,
        getForm,
        getWorkflow,
        saveWorkflow,
        saveFormFields,
        createWorkflow,
        toggleFormStatus,
        deleteWorkflow,
        submitFormResponse,
        reviewSubmission,
      }}
    >
      {children}
    </WorkflowContext.Provider>
  );
}

export const useWorkflow = () => useContext(WorkflowContext);

export default WorkflowContext;
