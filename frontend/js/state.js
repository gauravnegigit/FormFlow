// FLUXIA MULTI-PAGE FRONTEND (Backend-Aligned State & AI Service Simulation)

const BACKEND_FIELD_TYPES = [
  { type: 'text', label: 'Short Text', icon: 'type', color: '#FFD6E8' },
  { type: 'textarea', label: 'Long Text', icon: 'align-left', color: '#D7F542' },
  { type: 'number', label: 'Number', icon: 'hash', color: '#8FE3FF' },
  { type: 'email', label: 'Email', icon: 'mail', color: '#FFD166' },
  { type: 'phone', label: 'Phone', icon: 'phone', color: '#FFD6E8' },
  { type: 'date', label: 'Date', icon: 'calendar', color: '#D7F542' },
  { type: 'datetime', label: 'Date & Time', icon: 'clock', color: '#8FE3FF' },
  { type: 'url', label: 'Website URL', icon: 'link', color: '#FFD166' },
  { type: 'checkbox', label: 'Checkbox', icon: 'check-square', color: '#FFD6E8' },
  { type: 'select', label: 'Dropdown', icon: 'chevron-down-circle', color: '#D7F542' },
  { type: 'multiselect', label: 'Multi-Select', icon: 'list-checks', color: '#8FE3FF' },
  { type: 'file', label: 'Document Upload', icon: 'file-up', color: '#FFD166' }
];

    const WORKFLOW_BLOCKS = [
  { kind: 'ai_ocr', name: 'AI OCR Verification', icon: 'scan-text', color: '#D7F542', desc: 'AI Document OCR — extract & compare fields' },
  { kind: 'dup_guard', name: 'Duplicate Guard', icon: 'copy-check', color: '#FFD166', desc: 'Duplicate Guard — hash & similarity check' },
  { kind: 'route_rule', name: 'AI Reviewer Routing', icon: 'git-fork', color: '#8FE3FF', desc: 'AI Reviewer Routing — match to open reviewer' },
  { kind: 'review_stage', name: 'Reviewer Decision', icon: 'user-check', color: '#FFD6E8', desc: 'Final Approve or Reject with reviewer notes' }
];

const STATUS_META = {
  PENDING:  { label: 'Pending',  bg: '#FFD166', text: '#111111' },
  APPROVED: { label: 'Approved', bg: '#D7F542', text: '#111111' },
  REJECTED: { label: 'Rejected', bg: '#FF4FA3', text: '#FFFFFF' }
};

const DEMO_USERS = [
  { id: 'u-1', name: 'Aarav Sharma', email: 'aarav@fluxia.io', role: 'USER', status: 'ACTIVE', openCases: 0, joined: '2026-10-12' },
  { id: 'u-2', name: 'Meera Nair', email: 'meera.admin@fluxia.io', role: 'ADMIN', status: 'ACTIVE', openCases: 2, joined: '2026-09-03' },
  { id: 'u-3', name: 'Rohan Verma', email: 'rohan.rev@fluxia.io', role: 'ADMIN', status: 'ACTIVE', openCases: 4, joined: '2026-09-18' },
  { id: 'u-4', name: 'Platform Owner', email: 'owner@fluxia.io', role: 'SUPER_ADMIN', status: 'ACTIVE', openCases: 1, joined: '2026-08-01' },
  { id: 'u-5', name: 'Priya Singh', email: 'priya@campus.edu', role: 'USER', status: 'ACTIVE', openCases: 0, joined: '2026-11-02' }
];

const STARTER_TEMPLATES = [
  {
    id: 'tpl-scholarship',
    title: 'Merit Scholarship Application',
    slug: 'merit-scholarship-2026',
    badge: 'Education',
    color: '#FFD6E8',
    description: 'Collect student credentials, percentile scores, and verifiable scorecard documents.',
    fields: [
      { id: 'full_name', label: 'Applicant Full Name', type: 'text', placeholder: 'e.g. Gaurav Negi', required: true, options: [], condition: null },
      { id: 'email', label: 'Email Address', type: 'email', placeholder: 'student@college.edu', required: true, options: [], condition: null },
      { id: 'application_number', label: 'Exam Application Number', type: 'text', placeholder: '250310151216', required: true, options: [], condition: null },
      { id: 'category', label: 'Category', type: 'select', placeholder: '', required: true, options: ['General', 'OBC', 'SC', 'ST', 'EWS'], condition: null },
      { id: 'percentile', label: 'Exam Percentile', type: 'number', placeholder: '99.23', required: true, options: [], condition: null },
    ]
  },
  {
    id: 'tpl-leave',
    title: 'Employee Leave Request',
    slug: 'employee-leave-request',
    badge: 'HR Ops',
    color: '#D7F542',
    description: 'Structured time-off request with manager approval routing and reason tracking.',
    fields: [
      { id: 'employee_name', label: 'Employee Name', type: 'text', placeholder: 'Your full name', required: true, options: [], condition: null },
      { id: 'department', label: 'Department', type: 'select', placeholder: '', required: true, options: ['Engineering', 'Design', 'Operations', 'Finance'], condition: null },
      { id: 'leave_type', label: 'Leave Type', type: 'select', placeholder: '', required: true, options: ['Annual Leave', 'Sick Leave', 'Parental', 'Unpaid'], condition: null },
      { id: 'start_date', label: 'Start Date', type: 'date', placeholder: '', required: true, options: [], condition: null },
      { id: 'days_count', label: 'Number of Days', type: 'number', placeholder: '3', required: true, options: [], condition: null },
      { id: 'medical_note', label: 'Medical Certificate Note', type: 'textarea', placeholder: 'Explain if sick leave exceeds 2 days', required: false, options: [], condition: { dependsOn: 'leave_type', operator: 'equals', value: 'Sick Leave' } }
    ]
  },
  {
    id: 'tpl-vendor',
    title: 'Vendor Onboarding & KYC',
    slug: 'vendor-onboarding-kyc',
    badge: 'Procurement',
    color: '#8FE3FF',
    description: 'Verify business tax IDs, bank details, and compliance certificates automatically.',
    fields: [
      { id: 'company_name', label: 'Legal Company Name', type: 'text', placeholder: 'Acme Supplies Pvt Ltd', required: true, options: [], condition: null },
      { id: 'contact_email', label: 'Billing Email', type: 'email', placeholder: 'billing@company.com', required: true, options: [], condition: null },
      { id: 'tax_id', label: 'GST / Tax ID', type: 'text', placeholder: '09AAACH7409R1ZZ', required: true, options: [], condition: null },
      { id: 'website', label: 'Company Website', type: 'url', placeholder: 'https://company.com', required: false, options: [], condition: null },
      { id: 'services', label: 'Service Categories', type: 'multiselect', placeholder: '', required: true, options: ['Hardware', 'Cloud SaaS', 'Logistics', 'Consulting'], condition: null }
    ]
  },
  {
    id: 'tpl-event',
    title: 'Summit Speaker & Pass Registration',
    slug: 'summit-registration',
    badge: 'Events',
    color: '#E2D6FF',
    description: 'Fast single-column registration with conditional workshop selection.',
    fields: [
      { id: 'attendee_name', label: 'Full Name', type: 'text', placeholder: 'Jane Doe', required: true, options: [], condition: null },
      { id: 'email', label: 'Work Email', type: 'email', placeholder: 'jane@studio.co', required: true, options: [], condition: null },
      { id: 'pass_type', label: 'Pass Tier', type: 'select', placeholder: '', required: true, options: ['Standard Pass', 'VIP All-Access', 'Speaker'], condition: null },
      { id: 'talk_title', label: 'Proposed Talk Title', type: 'text', placeholder: 'Designing AI Workflows', required: false, options: [], condition: { dependsOn: 'pass_type', operator: 'equals', value: 'Speaker' } }
    ]
  }
];

const state = {
  route: '#/',
  user: null, // null = Guest, or one of DEMO_USERS
  mobileNavOpen: false,
  mobileSidebarOpen: false,
  avatarMenuOpen: false,
  activeFaq: 0,
  authMode: 'login', // 'login' | 'register'
  forms: [
    {
      id: 'form-101',
      title: 'JEE Merit Scholarship 2026',
      slug: 'jee-merit-scholarship',
      description: 'Submit your JEE scorecard and details for automated OCR verification and fast-track review.',
      status: 'PUBLISHED',
      ownerId: 'u-2',
      updatedAt: '2026-11-28',
      fields: JSON.parse(JSON.stringify(STARTER_TEMPLATES[0].fields)),
      workflow: {
        rules: [
          { id: 'r-1', field: 'percentile', operator: 'greater_or_equal', value: '98', assigneeId: 'u-2' },
          { id: 'r-2', field: 'category', operator: 'equals', value: 'OBC', assigneeId: 'u-3' }
        ],
        stages: [
          { id: 'st-1', name: 'Submitted & AI Check', assigneeId: 'u-2', notify: true },
          { id: 'st-2', name: 'Document & Eligibility Review', assigneeId: 'u-2', notify: true },
          { id: 'st-3', name: 'Final Committee Sign-off', assigneeId: 'u-4', notify: true }
        ]
      }
    },
    {
      id: 'form-102',
      title: 'Employee Leave Request',
      slug: 'employee-leave-request',
      description: 'Quick internal leave form routed to HR & department leads.',
      status: 'PUBLISHED',
      ownerId: 'u-1',
      updatedAt: '2026-11-26',
      fields: JSON.parse(JSON.stringify(STARTER_TEMPLATES[1].fields)),
      workflow: {
        rules: [
          { id: 'r-3', field: 'days_count', operator: 'greater_or_equal', value: '5', assigneeId: 'u-4' }
        ],
        stages: [
          { id: 'st-4', name: 'Submitted', assigneeId: 'u-3', notify: true },
          { id: 'st-5', name: 'Manager Review', assigneeId: 'u-2', notify: true }
        ]
      }
    },
    {
      id: 'form-103',
      title: 'Vendor KYC & Onboarding',
      slug: 'vendor-onboarding-kyc',
      description: 'Draft procurement intake form with GST validation.',
      status: 'DRAFT',
      ownerId: 'u-1',
      updatedAt: '2026-11-29',
      fields: JSON.parse(JSON.stringify(STARTER_TEMPLATES[2].fields)),
      workflow: {
        rules: [],
        stages: [
          { id: 'st-6', name: 'Compliance Screening', assigneeId: 'u-3', notify: true }
        ]
      }
    }
  ],
  submissions: [
    {
      id: 'sub-901',
      trackingToken: 'TRK-8492-JEE',
      formId: 'form-101',
      submitterId: 'u-1',
      submitterName: 'Aarav Sharma',
      submitterEmail: 'aarav@fluxia.io',
      status: 'PENDING',
      assigneeId: 'u-2',
      category: 'General',
      submittedAt: '2026-11-29T09:15:00',
      reviewedAt: null,
      rejectionReason: null,
      duplicateFlag: false,
      answers: {
        full_name: 'Aarav Sharma',
        email: 'aarav@fluxia.io',
        application_number: '250310151216',
        category: 'General',
        percentile: '99.23',
        scorecard_file: 'jee_scorecard_aarav.pdf'
      },
      verification: {
        matched: ['full_name', 'application_number', 'category', 'percentile'],
        mismatched: [],
        notInDocument: ['email'],
        issues: [],
        confidence: 0.96,
        fileHash: '8a4f9c2e1b7d...3f10',
        summary: '4 matched, 0 mismatched, 1 not found in document. High confidence match.'
      },
      duplicates: [],
      aiRouting: {
        recommendedAssigneeId: 'u-2',
        reason: 'Percentile 99.23 >= 98 fast-track threshold; Meera Nair has lowest open queue (2).'
      },
      history: [
        { at: '2026-11-29 09:15', actor: 'Aarav Sharma', action: 'SUBMITTED', comment: 'Form submitted via /f/jee-merit-scholarship' },
        { at: '2026-11-29 09:16', actor: 'Fluxia AI', action: 'ROUTED', comment: 'Assigned to Meera Nair (96% OCR confidence)' }
      ]
    },
    {
      id: 'sub-902',
      trackingToken: 'TRK-7710-JEE',
      formId: 'form-101',
      submitterId: 'u-5',
      submitterName: 'Priya Singh',
      submitterEmail: 'priya@campus.edu',
      status: 'PENDING',
      assigneeId: 'u-3',
      category: 'OBC',
      submittedAt: '2026-11-29T14:40:00',
      reviewedAt: null,
      rejectionReason: null,
      duplicateFlag: true,
      answers: {
        full_name: 'Priya Singh',
        email: 'priya@campus.edu',
        application_number: '250310198811',
        category: 'OBC',
        percentile: '94.80',
        scorecard_file: 'scan_photo_blurry.jpg'
      },
      verification: {
        matched: ['application_number', 'category'],
        mismatched: [
          { field: 'percentile', formValue: '94.80', documentValue: '91.80' }
        ],
        notInDocument: ['email'],
        issues: ['Blurry scan on top-right score table'],
        confidence: 0.48,
        fileHash: '5c19e04d9a2b...8e41',
        summary: '2 matched, 1 mismatched, 1 issue detected (blurry scan).'
      },
      duplicates: [
        { submissionId: 'sub-904', score: 0.92, reasons: ['Same application_number', 'Very similar full_name'] }
      ],
      aiRouting: {
        recommendedAssigneeId: 'u-3',
        reason: 'Low OCR confidence (0.48) and duplicate flag require manual document verification.'
      },
      history: [
        { at: '2026-11-29 14:40', actor: 'Priya Singh', action: 'SUBMITTED', comment: 'Form submitted via /f/jee-merit-scholarship' },
        { at: '2026-11-29 14:40', actor: 'Fluxia AI', action: 'FLAGGED', comment: 'Flagged percentile mismatch & potential duplicate of sub-904' }
      ]
    },
    {
      id: 'sub-903',
      trackingToken: 'TRK-5521-LVE',
      formId: 'form-102',
      submitterId: 'u-1',
      submitterName: 'Aarav Sharma',
      submitterEmail: 'aarav@fluxia.io',
      status: 'APPROVED',
      assigneeId: 'u-2',
      category: 'Engineering',
      submittedAt: '2026-11-25T10:00:00',
      reviewedAt: '2026-11-25T13:20:00',
      rejectionReason: null,
      duplicateFlag: false,
      answers: {
        employee_name: 'Aarav Sharma',
        department: 'Engineering',
        leave_type: 'Annual Leave',
        start_date: '2026-12-10',
        days_count: '3'
      },
      verification: null,
      duplicates: [],
      aiRouting: null,
      history: [
        { at: '2026-11-25 10:00', actor: 'Aarav Sharma', action: 'SUBMITTED', comment: 'Submitted leave request' },
        { at: '2026-11-25 13:20', actor: 'Meera Nair', action: 'APPROVED', comment: 'Approved. Sprint handoff already covered.' }
      ]
    },
    {
      id: 'sub-904',
      trackingToken: 'TRK-6104-JEE',
      formId: 'form-101',
      submitterId: 'u-5',
      submitterName: 'Priya Singh',
      submitterEmail: 'priya@campus.edu',
      status: 'REJECTED',
      assigneeId: 'u-3',
      category: 'OBC',
      submittedAt: '2026-11-24T11:10:00',
      reviewedAt: '2026-11-25T09:10:00',
      rejectionReason: 'Blurry document scan — percentile unreadable',
      duplicateFlag: false,
      answers: {
        full_name: 'Priya Singh',
        email: 'priya@campus.edu',
        application_number: '250310198811',
        category: 'OBC',
        percentile: '94.80',
        scorecard_file: 'old_scan.jpg'
      },
      verification: {
        matched: ['full_name'],
        mismatched: [{ field: 'percentile', formValue: '94.80', documentValue: 'unreadable' }],
        notInDocument: [],
        issues: ['Blurry scan'],
        confidence: 0.35,
        fileHash: '1a88b3f20c1d...99c2',
        summary: '1 matched, 1 mismatched. Blurry scan.'
      },
      duplicates: [],
      aiRouting: null,
      history: [
        { at: '2026-11-24 11:10', actor: 'Priya Singh', action: 'SUBMITTED', comment: 'Initial submission' },
        { at: '2026-11-25 09:10', actor: 'Rohan Verma', action: 'REJECTED', comment: 'Blurry document scan — percentile unreadable. Please re-upload clean PDF.' }
      ]
    }
  ],
  users: JSON.parse(JSON.stringify(DEMO_USERS)),
  auditLog: [
    { id: 'aud-1', at: '2026-11-29 14:40', actor: 'Fluxia AI', role: 'SYSTEM', action: 'AI_DUPLICATE_FLAG', target: 'TRK-7710-JEE', comment: 'Detected 92% match with TRK-6104-JEE' },
    { id: 'aud-2', at: '2026-11-29 09:16', actor: 'Fluxia AI', role: 'SYSTEM', action: 'AI_ROUTE', target: 'TRK-8492-JEE', comment: 'Auto-assigned to Meera Nair based on percentile rule' },
    { id: 'aud-3', at: '2026-11-25 13:20', actor: 'Meera Nair', role: 'ADMIN', action: 'SUBMISSION_APPROVED', target: 'TRK-5521-LVE', comment: 'Approved. Sprint handoff already covered.' },
    { id: 'aud-4', at: '2026-11-25 09:10', actor: 'Rohan Verma', role: 'ADMIN', action: 'SUBMISSION_REJECTED', target: 'TRK-6104-JEE', comment: 'Blurry document scan — percentile unreadable.' },
    { id: 'aud-5', at: '2026-11-24 16:05', actor: 'Platform Owner', role: 'SUPER_ADMIN', action: 'FORM_PUBLISHED', target: 'jee-merit-scholarship', comment: 'Published v1.0 with OCR document verification' }
  ],
  // Transient UI & Live Backend state
  selectedFieldId: null,
  builderAiOpen: false,
  builderTab: 'fields', // 'fields' | 'workflow'
  dragPayload: null,
  selectedNodeId: null,
  selectedEdgeId: null,
  connectingFrom: null,
  pendingRoute: null,
  pendingAiPrompt: sessionStorage.getItem('fluxia_pending_ai_prompt') || '',
  inviteTokenParam: '',
  organizations: [],
  lastGeneratedInvite: null,
  workflowTasks: [],
  loadedPublicForms: {},
  currentPublicSlug: null,
  trackResult: null,
  trackError: '',
  aiReport: null,
  isSyncing: false,
  helpTab: 'user',
  helpFaqOpen: 0,
  portalSlugInput: '',
  recentTokens: (window.FLUXIA_API && window.FLUXIA_API.getRecentTokens) ? window.FLUXIA_API.getRecentTokens() : [],
  stickers: { starburst: { dx: 0, dy: 0 }, megaphone: { dx: 0, dy: 0 } },
  flowCam: { panX: 40, panY: 20, zoom: 1 },
  submissionSearch: '',
  submissionStatusFilter: 'ALL',
  submissionFormFilter: 'ALL',
  activeDrawerSubmissionId: null,
  publicFormValues: {},
  publicFormFiles: {},
  publicFormErrors: {},
  publicSubmittedToken: null,
  trackQuery: '',
  reportFormId: 'ALL',
  reportPeriod: 'Nov 2026',
  reportGeneratedAt: 'Just now',
  charts: []
};

const DEMO_SEED_FORMS = JSON.parse(JSON.stringify(state.forms));
const DEMO_SEED_SUBMISSIONS = JSON.parse(JSON.stringify(state.submissions));
const DEMO_SEED_AUDIT = JSON.parse(JSON.stringify(state.auditLog));

function resetWorkspaceState(forDemo = false) {
  state.user = null;
  state.mobileNavOpen = false;
  state.mobileSidebarOpen = false;
  state.avatarMenuOpen = false;
  state.selectedFieldId = null;
  state.selectedNodeId = null;
  state.selectedEdgeId = null;
  state.connectingFrom = null;
  state.activeDrawerSubmissionId = null;
  state.loadedPublicForms = {};
  state.currentPublicSlug = null;
  state.publicFormValues = {};
  state.publicFormFiles = {};
  state.publicSubmittedToken = null;
  state.trackResult = null;
  state.trackError = '';
  state.trackQuery = '';
  state.aiReport = null;
  state.lastGeneratedInvite = null;
  state.workflowTasks = [];
  state.organizations = [];
  if (forDemo) {
    state.forms = JSON.parse(JSON.stringify(DEMO_SEED_FORMS));
    state.submissions = JSON.parse(JSON.stringify(DEMO_SEED_SUBMISSIONS));
    state.users = JSON.parse(JSON.stringify(DEMO_USERS.filter(u => u.role === 'ADMIN' || u.role === 'SUPER_ADMIN')));
    state.auditLog = JSON.parse(JSON.stringify(DEMO_SEED_AUDIT));
    state.user = state.users[0];
  } else {
    state.forms = [];
    state.submissions = [];
    state.users = [];
    state.auditLog = [];
  }
}

// BACKEND ADAPTER & HELPERS

