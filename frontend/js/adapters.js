function isLiveMode() {
  return Boolean(window.FLUXIA_API && !window.FLUXIA_API.config.USE_MOCK_DATA);
}

function buildPublicFormLink(slug) {
  const base = window.location.href.split('#')[0];
  return `${base}#/f/${encodeURIComponent(slug || '')}`;
}

function isReviewer(user = state.user) {
  return user && user.role === 'REVIEWER';
}

function isSuperAdmin(user = state.user) {
  return user && user.role === 'SUPER_ADMIN';
}

function normalizeOptionList(rawOpts) {
  if (!Array.isArray(rawOpts)) return [];
  return rawOpts.map(o => {
    if (typeof o === 'string') return o;
    if (o && typeof o === 'object') return o.value || o.label || '';
    return '';
  }).filter(Boolean);
}

function extractFieldsFromSchema(schema) {
  if (!schema || typeof schema !== 'object') return [];
  let rawFields = [];
  if (Array.isArray(schema.fields)) {
    rawFields = schema.fields;
  } else if (Array.isArray(schema.sections)) {
    schema.sections.forEach(sec => {
      if (sec && Array.isArray(sec.fields)) rawFields.push(...sec.fields);
    });
  }
  return rawFields.map(f => ({
    id: f.id || snakeCase(f.label || 'field'),
    label: f.label || f.id || 'Field',
    type: (f.type || 'text').toLowerCase(),
    placeholder: f.placeholder || '',
    required: Boolean(f.required),
    options: normalizeOptionList(f.options),
    condition: f.condition || (Array.isArray(f.conditions) && f.conditions[0] ? f.conditions[0] : null),
    validation: (f.validation && typeof f.validation === 'object' && !Array.isArray(f.validation)) ? { ...f.validation } : {}
  }));
}

function normalizeFieldsForBackend(fields) {
  const seen = new Set();
  return (fields || []).map((f, idx) => {
    let baseId = snakeCase(f.id || f.label || `field_${idx + 1}`);
    let finalId = baseId;
    let suffix = 2;
    while (seen.has(finalId)) {
      finalId = `${baseId}_${suffix++}`;
    }
    seen.add(finalId);
    const fType = BACKEND_FIELD_TYPES.some(t => t.type === f.type) ? f.type : 'text';
    const out = {
      id: finalId,
      label: (f.label || finalId).trim(),
      type: fType,
      required: Boolean(f.required)
    };
    if (f.placeholder) out.placeholder = String(f.placeholder);
    if (['select', 'multiselect', 'checkbox'].includes(fType)) {
      const opts = normalizeOptionList(f.options);
      if (['select', 'multiselect'].includes(fType)) {
        out.options = opts.length ? opts : ['Option 1', 'Option 2'];
      } else if (opts.length) {
        out.options = opts;
      }
    }
    if (f.condition && f.condition.dependsOn) {
      out.condition = {
        dependsOn: f.condition.dependsOn,
        operator: f.condition.operator || 'equals',
        value: f.condition.value ?? ''
      };
    }
    if (f.validation && typeof f.validation === 'object') {
      const v = {};
      ['minLength', 'maxLength', 'minWords', 'maxWords', 'min', 'max'].forEach(k => {
        if (f.validation[k] !== undefined && f.validation[k] !== null && f.validation[k] !== '' && !Number.isNaN(Number(f.validation[k]))) {
          v[k] = Number(f.validation[k]);
        }
      });
      if (f.validation.integerOnly) v.integerOnly = true;
      if (f.validation.minDate) v.minDate = String(f.validation.minDate);
      if (f.validation.maxDate) v.maxDate = String(f.validation.maxDate);
      if (f.validation.pattern) v.pattern = String(f.validation.pattern);
      if (f.validation.patternHint) v.patternHint = String(f.validation.patternHint);
      if (Object.keys(v).length) out.validation = v;
    }
    return out;
  });
}

function normalizeBackendForm(raw) {
  const existing = state.forms.find(x => x.id === raw.id);
  return {
    id: raw.id,
    title: raw.title || 'Untitled Form',
    slug: raw.publicSlug || raw.slug || slugify(raw.title),
    publicSlug: raw.publicSlug || raw.slug || '',
    description: raw.description || '',
    status: raw.status || 'DRAFT',
    isUnsavedAiDraft: false,
    ownerId: raw.ownerId || state.user?.id || '',
    updatedAt: (raw.updatedAt || raw.createdAt || nowStamp()).slice(0, 10),
    fields: extractFieldsFromSchema(raw.schema),
    workflow: existing?.workflow || { rules: [], stages: [], nodes: null, edges: [] }
  };
}

function normalizeBackendSubmission(raw, formIdFallback = null) {
  return {
    id: raw.id || raw.submissionId,
    workflowTaskId: raw.taskId || null,
    taskStatus: raw.taskStatus || null,
    nodeId: raw.nodeId || null,
    trackingToken: raw.trackingToken || null,
    displayId: raw.trackingToken || String(raw.id || raw.submissionId || '').slice(0, 12).toUpperCase(),
    formId: raw.formId || formIdFallback,
    formTitle: raw.formTitle || '',
    submitterId: raw.submitterId || 'public',
    submitterName: raw.answers?.full_name || raw.answers?.employee_name || raw.answers?.company_name || raw.answers?.attendee_name || raw.answers?.email || 'Applicant',
    submitterEmail: raw.answers?.email || raw.answers?.contact_email || '—',
    status: raw.status || raw.submissionStatus || 'PENDING',
    assigneeId: raw.assignedReviewerId || raw.reviewerId || null,
    assigneeName: raw.assignedReviewerName || raw.reviewerName || null,
    category: raw.category || 'General',
    submittedAt: raw.submittedAt || nowStamp(),
    reviewedAt: raw.reviewedAt || raw.completedAt || null,
    rejectionReason: raw.rejectionReason || null,
    duplicateFlag: Boolean(raw.duplicateFlag),
    answers: raw.answers || {},
    verification: raw.verification || null,
    duplicates: raw.duplicates || [],
    aiRouting: raw.aiRouting || null,
    workflowHistory: raw.workflowHistory || null,
    history: raw.history || [
      { at: (raw.submittedAt || nowStamp()).replace('T', ' ').slice(0, 16), actor: 'Applicant', action: 'SUBMITTED', comment: 'Submitted to FormFlow backend' }
    ]
  };
}

function mapUiOperatorToBackend(op) {
  const m = {
    equals: 'EQUALS',
    EQUALS: 'EQUALS',
    not_equals: 'NOT_EQUALS',
    NOT_EQUALS: 'NOT_EQUALS',
    '>=': 'GREATER_THAN_OR_EQUAL',
    GREATER_THAN_OR_EQUAL: 'GREATER_THAN_OR_EQUAL',
    '>': 'GREATER_THAN',
    GREATER_THAN: 'GREATER_THAN',
    '<=': 'LESS_THAN_OR_EQUAL',
    LESS_THAN_OR_EQUAL: 'LESS_THAN_OR_EQUAL',
    '<': 'LESS_THAN',
    LESS_THAN: 'LESS_THAN',
    contains: 'CONTAINS',
    CONTAINS: 'CONTAINS',
    not_empty: 'IS_NOT_EMPTY',
    IS_NOT_EMPTY: 'IS_NOT_EMPTY',
    is_empty: 'IS_EMPTY',
    IS_EMPTY: 'IS_EMPTY'
  };
  return m[op] || 'EQUALS';
}

function applyBackendGraphToForm(form, wfVersion) {
  if (!form || !wfVersion || !wfVersion.graph) return;
  const g = wfVersion.graph;
  const gNodes = Array.isArray(g.nodes) ? g.nodes : [];
  const gEdges = Array.isArray(g.edges) ? g.edges : [];
  const canvasNodes = gNodes.map((n, i) => {
    const pos = n.position || { x: 220, y: 30 + i * 130 };
    const cfg = n.config || {};
    if (n.type === 'START') {
      return { id: n.id, kind: 'trigger', backendType: 'START', label: 'Start (Submission)', x: pos.x ?? 220, y: pos.y ?? 30, assigneeId: null };
    }
    if (n.type === 'END') {
      return { id: n.id, kind: 'outcome_approved', backendType: 'END', label: 'End Workflow', x: pos.x ?? 220, y: pos.y ?? 420, assigneeId: null };
    }
    if (n.type === 'CONDITION') {
      return {
        id: n.id,
        kind: 'rule',
        backendType: 'CONDITION',
        label: `Condition: ${cfg.fieldId || 'field'}`,
        x: pos.x ?? 220,
        y: pos.y ?? 150,
        field: cfg.fieldId || form.fields[0]?.id || '',
        operator: cfg.operator || 'EQUALS',
        value: cfg.value !== undefined && cfg.value !== null ? String(cfg.value) : '',
        assigneeId: null
      };
    }
    return {
      id: n.id,
      kind: 'stage',
      backendType: 'REVIEWER',
      label: `Reviewer Stage`,
      x: pos.x ?? 220,
      y: pos.y ?? 260,
      assigneeId: cfg.reviewerId || state.users.find(u => u.role === 'REVIEWER')?.id || null
    };
  });
  form.workflow = {
    versionId: wfVersion.id,
    versionStatus: wfVersion.status,
    name: wfVersion.name || `${form.title} Workflow`,
    rules: [],
    stages: canvasNodes.filter(n => n.kind === 'stage').map(n => ({ id: n.id, name: n.label, assigneeId: n.assigneeId })),
    nodes: canvasNodes,
    edges: gEdges.map((e, idx) => ({
      id: e.id || `edge_${idx + 1}`,
      source: e.source,
      target: e.target,
      ...(e.branch ? { branch: String(e.branch).toUpperCase() } : {})
    }))
  };
}

function ensureFlowNodes(form) {
  if (!form) return [];
  if (form.workflow && Array.isArray(form.workflow.nodes) && form.workflow.nodes.length) {
    if (!Array.isArray(form.workflow.edges)) form.workflow.edges = [];
    return form.workflow.nodes;
  }
  const defaultRevId = (isLiveMode()
    ? state.users.find(u => u.role === 'REVIEWER')?.id
    : state.users.find(u => u.role === 'ADMIN' || u.role === 'REVIEWER')?.id) || '';
  const nodes = [
    { id: 'start', kind: 'trigger', backendType: 'START', label: 'Start (Submission)', x: 220, y: 28, assigneeId: null },
    { id: 'review_1', kind: 'stage', backendType: 'REVIEWER', label: 'Level 1 · Primary Reviewer', x: 220, y: 175, assigneeId: defaultRevId },
    { id: 'end', kind: 'outcome_approved', backendType: 'END', label: 'End Workflow', x: 265, y: 345, assigneeId: null }
  ];
  const edges = [
    { id: 'e_start_1', source: 'start', target: 'review_1' },
    { id: 'e_rev_1_end', source: 'review_1', target: 'end' }
  ];
  form.workflow = form.workflow || { rules: [], stages: [] };
  form.workflow.nodes = nodes;
  form.workflow.edges = edges;
  form.workflow.stages = nodes.filter(n => n.kind === 'stage').map(n => ({ id: n.id, name: n.label, assigneeId: n.assigneeId }));
  return nodes;
}

let _edgeSeq = 1;
function makeUniqueEdgeId(edges = []) {
  const used = new Set((edges || []).map(e => e.id).filter(Boolean));
  let candidate;
  do {
    candidate = `e_${Date.now().toString(36)}_${_edgeSeq++}`;
  } while (used.has(candidate));
  return candidate;
}

function setWorkflowEdge(form, sourceId, targetId, branch = '') {
  if (!form || !sourceId || !targetId || sourceId === targetId) return;
  ensureFlowNodes(form);
  const normBranch = branch ? String(branch).toUpperCase() : '';
  const edges = form.workflow.edges;
  const existingIdx = edges.findIndex(e => e.source === sourceId && ((e.branch || '').toUpperCase() === normBranch));
  const newEdge = {
    id: (existingIdx >= 0 && edges[existingIdx].id) ? edges[existingIdx].id : makeUniqueEdgeId(edges),
    source: sourceId,
    target: targetId,
    ...(normBranch ? { branch: normBranch } : {})
  };
  if (existingIdx >= 0) edges[existingIdx] = newEdge;
  else edges.push(newEdge);
}

function buildBackendWorkflowGraph(form) {
  const nodes = ensureFlowNodes(form);
  const reviewers = state.users.filter(u => u.role === 'REVIEWER');
  const fallbackReviewerId = reviewers[0]?.id || '';

  const backendNodes = [];
  const validIds = new Set();
  nodes.forEach((n, idx) => {
    if (n.kind === 'trigger' || n.backendType === 'START') {
      const id = n.id || 'start';
      validIds.add(id);
      backendNodes.push({ id, type: 'START', position: { x: Math.round(n.x), y: Math.round(n.y) } });
    } else if (n.kind.startsWith('outcome_') || n.backendType === 'END') {
      const id = n.id || `end_${idx + 1}`;
      validIds.add(id);
      backendNodes.push({ id, type: 'END', position: { x: Math.round(n.x), y: Math.round(n.y) } });
    } else if (n.kind === 'rule' || n.backendType === 'CONDITION') {
      const id = n.id || `cond_${idx + 1}`;
      validIds.add(id);
      const fieldDef = form.fields.find(f => f.id === n.field) || form.fields[0];
      const op = mapUiOperatorToBackend(n.operator);
      let val = n.value ?? '';
      if (fieldDef?.type === 'number' && val !== '' && !Number.isNaN(Number(val))) {
        val = Number(val);
      }
      const cfg = { fieldId: fieldDef?.id || n.field || 'field', operator: op };
      if (op !== 'IS_EMPTY' && op !== 'IS_NOT_EMPTY') {
        cfg.value = val;
      }
      backendNodes.push({
        id,
        type: 'CONDITION',
        position: { x: Math.round(n.x), y: Math.round(n.y) },
        config: cfg
      });
    } else {
      const id = n.id || `review_${idx + 1}`;
      validIds.add(id);
      const reviewerId = reviewers.some(r => r.id === n.assigneeId) ? n.assigneeId : fallbackReviewerId;
      if (!reviewerId) {
        throw new Error('Create at least one REVIEWER in Team / Reviewers before saving or publishing a workflow.');
      }
      backendNodes.push({
        id,
        type: 'REVIEWER',
        position: { x: Math.round(n.x), y: Math.round(n.y) },
        config: { reviewerId }
      });
    }
  });

  const seenEdgeIds = new Set();
  const backendEdges = (form.workflow?.edges || [])
    .filter(e => validIds.has(e.source) && validIds.has(e.target))
    .map((e, idx) => {
      let edgeId = e.id && !seenEdgeIds.has(e.id) ? e.id : `e_${idx + 1}_${_edgeSeq++}`;
      while (seenEdgeIds.has(edgeId)) edgeId = `e_${idx + 1}_${_edgeSeq++}`;
      seenEdgeIds.add(edgeId);
      return {
        id: edgeId,
        source: e.source,
        target: e.target,
        ...(e.branch ? { branch: String(e.branch).toUpperCase() } : {})
      };
    });

  return { nodes: backendNodes, edges: backendEdges };
}

async function loadWorkflowForForm(formId, force = false) {
  if (!isLiveMode() || !isAdmin() || !formId) return;
  const form = getFormById(formId);
  if (!form || (form._wfLoaded && !force)) return;
  form._wfLoaded = true;
  try {
    const draft = await FLUXIA_API.getWorkflowDraft(formId);
    applyBackendGraphToForm(form, draft);
    render();
  } catch (e) {
    try {
      const pub = await FLUXIA_API.getPublishedWorkflow(formId);
      applyBackendGraphToForm(form, pub);
      render();
    } catch (_ignored) {}
  }
}

async function ensureAndPublishWorkflow(form) {
  if (!isLiveMode() || !isAdmin() || !form) return null;
  const reviewers = state.users.filter(u => u.role === 'REVIEWER');
  if (!reviewers.length) return null;
  const graph = buildBackendWorkflowGraph(form);
  const valRes = await FLUXIA_API.validateWorkflow(form.id, graph);
  if (!valRes.valid) {
    throw new Error((valRes.errors || ['Workflow validation failed']).join('; '));
  }
  await FLUXIA_API.saveWorkflow(form.id, {
    name: form.workflow?.name || `${form.title} Workflow`,
    graph
  });
  const pub = await FLUXIA_API.publishWorkflow(form.id);
  applyBackendGraphToForm(form, pub);
  return pub;
}

async function loadPublicFormBySlug(slug) {
  if (!isLiveMode() || !slug) return;
  if (state.loadedPublicForms[slug]) return;
  state.loadedPublicForms[slug] = 'loading';
  try {
    const raw = await FLUXIA_API.getPublicForm(slug);
    const norm = normalizeBackendForm(raw);
    state.loadedPublicForms[slug] = norm;
    const idx = state.forms.findIndex(f => f.id === norm.id || f.slug === norm.slug);
    if (idx >= 0) state.forms[idx] = norm;
    else state.forms.unshift(norm);
    render();
  } catch (err) {
    state.loadedPublicForms[slug] = { error: err.message };
    showToast(err.message, 'pink');
    render();
  }
}

async function loadTrackStatus(token) {
  if (!isLiveMode() || !token) return;
  state.trackError = '';
  try {
    const res = await FLUXIA_API.trackSubmission(token.trim());
    state.trackResult = { ...res, trackingToken: token.trim() };
  } catch (err) {
    state.trackResult = null;
    state.trackError = err.message || 'Submission not found';
  }
  render();
}

const AI_INSIGHTS_STORAGE_KEY = 'fluxia_ai_insights_v1';

function loadSubmissionInsightCache() {
  try {
    return JSON.parse(localStorage.getItem(AI_INSIGHTS_STORAGE_KEY) || '{}') || {};
  } catch (_e) {
    return {};
  }
}

function saveSubmissionInsightCache(sub) {
  if (!sub || !sub.id) return;
  try {
    const cache = loadSubmissionInsightCache();
    cache[sub.id] = {
      verification: sub.verification,
      duplicates: sub.duplicates,
      duplicateFlag: sub.duplicateFlag,
      aiRouting: sub.aiRouting
    };
    localStorage.setItem(AI_INSIGHTS_STORAGE_KEY, JSON.stringify(cache));
  } catch (_e) {}
}

function mergeCachedSubmissionInsights(nextSubs, prevSubs) {
  const prevById = new Map((prevSubs || []).map(s => [s.id, s]));
  const stored = loadSubmissionInsightCache();
  return (nextSubs || []).map(s => {
    const prev = prevById.get(s.id) || stored[s.id];
    if (!prev) return s;
    if (prev.verification !== undefined) s.verification = prev.verification;
    if (prev.duplicates !== undefined) s.duplicates = prev.duplicates;
    if (prev.duplicateFlag !== undefined) s.duplicateFlag = prev.duplicateFlag;
    if (prev.aiRouting !== undefined) s.aiRouting = prev.aiRouting;
    if (prev.files !== undefined) s.files = prev.files;
    return s;
  });
}

async function syncBackendData() {
  if (!isLiveMode() || !state.user || state.isSyncing) return;
  state.isSyncing = true;
  const prevSubmissions = state.submissions || [];
  try {
    if (state.user.role === 'SUPER_ADMIN') {
      const orgPage = await FLUXIA_API.listOrganizations();
      state.organizations = Array.isArray(orgPage) ? orgPage : (orgPage?.content || []);
    } else if (state.user.role === 'ADMIN') {
      const [formsList, reviewersList] = await Promise.all([
        FLUXIA_API.listForms(),
        FLUXIA_API.listReviewers().catch(() => [])
      ]);
      state.forms = (formsList || []).map(normalizeBackendForm);
      state.users = (reviewersList || []).map(r => ({
        id: r.id,
        name: r.name,
        email: r.email,
        role: r.role || 'REVIEWER',
        status: 'ACTIVE',
        openCases: 0,
        joined: nowStamp().slice(0, 10)
      }));
      const allSubs = [];
      await Promise.all(state.forms.map(async f => {
        try {
          const subs = await FLUXIA_API.listFormSubmissions(f.id);
          subs.forEach(s => allSubs.push(normalizeBackendSubmission(s, f.id)));
        } catch (_e) {}
        try {
          const pubWf = await FLUXIA_API.getPublishedWorkflow(f.id);
          applyBackendGraphToForm(f, pubWf);
          f._wfLoaded = true;
        } catch (_noPub) {
          try {
            const draftWf = await FLUXIA_API.getWorkflowDraft(f.id);
            applyBackendGraphToForm(f, draftWf);
            f._wfLoaded = true;
          } catch (_noDraft) {}
        }
      }));
      state.submissions = mergeCachedSubmissionInsights(allSubs, prevSubmissions);
    } else if (state.user.role === 'REVIEWER') {
      const [pendingTasks, approvedTasks, rejectedTasks, legacySubs] = await Promise.all([
        FLUXIA_API.listReviewerWorkflowTasks('PENDING'),
        FLUXIA_API.listReviewerWorkflowTasks('APPROVED').catch(() => []),
        FLUXIA_API.listReviewerWorkflowTasks('REJECTED').catch(() => []),
        FLUXIA_API.listReviewerSubmissions().catch(() => [])
      ]);
      const allTasks = [...(pendingTasks || []), ...(approvedTasks || []), ...(rejectedTasks || [])];
      state.workflowTasks = allTasks;
      const mappedTasks = [];
      const seenTaskSubIds = new Set();
      allTasks.forEach(t => {
        const norm = normalizeBackendSubmission(t, t.formId);
        if (!seenTaskSubIds.has(norm.id)) {
          seenTaskSubIds.add(norm.id);
          mappedTasks.push(norm);
        }
      });
      const mappedLegacy = (legacySubs || []).map(s => normalizeBackendSubmission(s, s.formId));
      state.submissions = mergeCachedSubmissionInsights(
        [...mappedTasks, ...mappedLegacy.filter(s => !seenTaskSubIds.has(s.id))],
        prevSubmissions
      );
    }
  } catch (err) {
    if (err.status === 401) {
      FLUXIA_API.clearSession();
      state.user = null;
      showToast('Session expired. Please sign in again.', 'pink');
      navigate('#/auth');
    } else {
      showToast(err.message || 'Failed to sync data from backend', 'pink');
    }
  } finally {
    state.isSyncing = false;
    render();
  }
}

// HELPERS

function esc(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slugify(str) {
  return String(str || 'untitled-form')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'custom-form';
}

function snakeCase(str) {
  return String(str || 'field')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/(^_|_$)/g, '') || 'custom_field';
}

function isAdmin(user = state.user) {
  return user && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN');
}

function getUserById(id) {
  return state.users.find(u => u.id === id) || { name: 'Unassigned', email: '', role: 'REVIEWER' };
}

function getFormById(id) {
  return state.forms.find(f => f.id === id);
}

function getFormBySlug(slug) {
  return state.forms.find(f => f.slug === slug);
}

function nowStamp() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatShortToken(val, prefix = 'TRK') {
  const s = String(val || '').trim();
  if (!s) return '—';
  if (/^TRK-/i.test(s)) return s;
  const clean = s.replace(/-/g, '').slice(0, 8).toUpperCase();
  return prefix ? `${prefix}-${clean}` : clean;
}

function formatDuplicateReason(reason, form = null) {
  let out = String(reason || '').trim().replace(/_/g, ' ');
  if (!out) return '';
  if (form && Array.isArray(form.fields)) {
    form.fields.forEach(f => {
      if (f.id && f.label) {
        const escapedKey = f.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        out = out.replace(new RegExp(`\\b${escapedKey}\\b`, 'gi'), f.label);
      }
    });
  }
  return out.charAt(0).toUpperCase() + out.slice(1);
}

function formatDuplicateMatchLabel(dup) {
  const rawId = dup?.submission_id || dup?.submissionId || '';
  const matchSub = state.submissions.find(x => x.id === rawId);
  const shortId = formatShortToken(rawId, 'SUB');
  return matchSub ? `${matchSub.submitterName} (${shortId})` : shortId;
}

function showToast(message, tone = 'lime') {
  const colors = {
    lime: { bg: '#D7F542', text: '#111111' },
    pink: { bg: '#FF4FA3', text: '#FFFFFF' },
    cyan: { bg: '#8FE3FF', text: '#111111' },
    dark: { bg: '#111111', text: '#FFFFFF' }
  };
  const c = colors[tone] || colors.lime;
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = 'toast-pop pointer-events-auto px-4 py-3 rounded-2xl border-2 border-[#111] font-semibold text-sm flex items-center gap-2.5';
  el.style.backgroundColor = c.bg;
  el.style.color = c.text;
  el.style.boxShadow = '4px 4px 0 #111111';
  el.innerHTML = `<span class="w-2.5 h-2.5 rounded-full bg-current shrink-0"></span><span>${esc(message)}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'all 0.2s ease';
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast('Copied to clipboard!', 'cyan')).catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); showToast('Copied to clipboard!', 'cyan'); }
  catch (e) { showToast('Copy not available in this browser', 'pink'); }
  ta.remove();
}

function addAudit(action, target, comment) {
  state.auditLog.unshift({
    id: 'aud-' + (Date.now() % 100000),
    at: nowStamp(),
    actor: state.user ? state.user.name : 'Guest',
    role: state.user ? state.user.role : 'PUBLIC',
    action,
    target,
    comment
  });
}

// AI generation helpers

async function generateFormFromPrompt(promptText) {
  const p = (promptText || '').trim();
  if (!p) {
    showToast('Describe the form you want first!', 'pink');
    return;
  }

  if (isLiveMode()) {
    if (!state.user || state.user.role !== 'ADMIN') {
      try { sessionStorage.setItem('fluxia_pending_ai_prompt', p); } catch (e) {}
      showToast('Sign in as Organization ADMIN to generate & save forms with AI — your prompt is saved!', 'pink');
      state.pendingRoute = '#/home';
      navigate('#/auth');
      return;
    }
    try {
      showToast('Asking FormFlow AI (Groq) to design your draft form...', 'cyan');
      const aiDraft = await FLUXIA_API.aiGenerateForm(p, state.user.organizationName || null, 'en');
      const rawFields = Array.isArray(aiDraft?.fields) ? aiDraft.fields : [];
      const fields = extractFieldsFromSchema({ fields: rawFields });
      if (!fields.length) throw new Error('AI returned an empty field list.');
      const title = (aiDraft.title || p.slice(0, 80)).trim();
      const draftId = 'ai-draft-' + Date.now();
      const draftForm = {
        id: draftId,
        isUnsavedAiDraft: true,
        title,
        slug: slugify(title) + '-' + (Date.now() % 1000),
        description: aiDraft.description || `AI draft generated from: "${p}"`,
        status: 'DRAFT',
        ownerId: state.user.id,
        updatedAt: nowStamp().slice(0, 10),
        fields,
        workflow: { name: `${title} Workflow`, status: 'DRAFT', versionId: null, rules: [], stages: [], nodes: [], edges: [] }
      };
      ensureFlowNodes(draftForm);
      state.forms = state.forms.filter(f => !f.isUnsavedAiDraft);
      state.forms.unshift(draftForm);
      state.selectedFieldId = draftForm.fields[0]?.id || null;
      addAudit('AI_FORM_PREVIEW', draftForm.slug, `Previewed AI draft "${draftForm.title}" (not yet saved to DB)`);
      showToast(`AI preview ready (${draftForm.fields.length} fields). Review & click "Save Draft" to store in MySQL!`, 'lime');
      navigate(`#/forms/${draftId}/edit`);
    } catch (err) {
      showToast(err.message || 'AI form generation failed', 'pink');
    }
    return;
  }

  const lower = p.toLowerCase();
  let title = p.length > 42 ? p.slice(0, 42).trim() + '...' : p;
  title = title.charAt(0).toUpperCase() + title.slice(1);

  let fields = [
    { id: 'full_name', label: 'Full Name', type: 'text', placeholder: 'Enter full name', required: true, options: [], condition: null },
    { id: 'email', label: 'Email Address', type: 'email', placeholder: 'you@domain.com', required: true, options: [], condition: null }
  ];

  if (lower.includes('leave') || lower.includes('vacation') || lower.includes('hr')) {
    title = 'AI Leave & Time-Off Request';
    fields = JSON.parse(JSON.stringify(STARTER_TEMPLATES[1].fields));
  } else if (lower.includes('scholarship') || lower.includes('admission') || lower.includes('college') || lower.includes('jee')) {
    title = 'AI Admission & Scholarship Form';
    fields = JSON.parse(JSON.stringify(STARTER_TEMPLATES[0].fields));
  } else if (lower.includes('vendor') || lower.includes('kyc') || lower.includes('supplier')) {
    title = 'AI Vendor KYC Intake';
    fields = JSON.parse(JSON.stringify(STARTER_TEMPLATES[2].fields));
  } else if (lower.includes('event') || lower.includes('workshop') || lower.includes('summit') || lower.includes('register')) {
    title = 'AI Event Registration Form';
    fields = JSON.parse(JSON.stringify(STARTER_TEMPLATES[3].fields));
  } else {
    fields.push(
      { id: 'phone', label: 'Phone Number', type: 'phone', placeholder: '+91 98765 43210', required: false, options: [], condition: null },
      { id: 'request_category', label: 'Category', type: 'select', placeholder: '', required: true, options: ['General Inquiry', 'Priority Approval', 'Verification'], condition: null },
      { id: 'submission_date', label: 'Preferred Date', type: 'date', placeholder: '', required: true, options: [], condition: null },
      { id: 'details', label: 'Additional Details', type: 'textarea', placeholder: 'Share context for reviewers...', required: true, options: [], condition: null }
    );
  }

  if (!state.user || (state.user.role !== 'ADMIN' && state.user.role !== 'SUPER_ADMIN')) {
    state.user = state.users.find(u => u.role === 'ADMIN') || state.users[0];
    showToast(`Signed in as Demo Admin (${state.user.name}) to preview the AI Form Builder!`, 'cyan');
  }

  const newId = 'ai-draft-' + Date.now();
  const newForm = {
    id: newId,
    isUnsavedAiDraft: true,
    title,
    slug: slugify(title) + '-' + (Math.floor(Math.random() * 90) + 10),
    description: `Generated by Fluxia AI Sandbox from: "${p}"`,
    status: 'DRAFT',
    ownerId: state.user.id,
    updatedAt: nowStamp().slice(0, 10),
    fields,
    workflow: { name: `${title} Workflow`, status: 'DRAFT', rules: [], stages: [], nodes: [], edges: [] }
  };
  ensureFlowNodes(newForm);

  state.forms.unshift(newForm);
  state.selectedFieldId = fields[0].id;
  addAudit('AI_FORM_PREVIEW', newForm.slug, `Demo Prompt: "${p}"`);
  showToast(`AI preview "${title}" created with ${fields.length} fields!`, 'lime');
  navigate(`#/forms/${newId}/edit`);
}

function applyAiEditToForm(formId, instruction) {
  const form = getFormById(formId);
  if (!form || !instruction.trim()) {
    showToast('Enter an AI field instruction first', 'pink');
    return;
  }
  const lower = instruction.toLowerCase();
  let added = [];
  const suffix = '_' + (Date.now() % 1000);

  if (lower.includes('phone') || lower.includes('mobile') || lower.includes('contact')) {
    added.push({ id: 'mobile_number' + suffix, label: 'Mobile Number', type: 'phone', placeholder: '+91 98765 43210', required: true, options: [], condition: null });
  }
  if (lower.includes('date') || lower.includes('dob') || lower.includes('birth')) {
    added.push({ id: 'date_of_birth' + suffix, label: 'Date of Birth', type: 'date', placeholder: '', required: true, options: [], condition: null });
  }
  if (lower.includes('url') || lower.includes('portfolio') || lower.includes('linkedin') || lower.includes('website')) {
    added.push({ id: 'portfolio_url' + suffix, label: 'Portfolio / LinkedIn URL', type: 'url', placeholder: 'https://...', required: false, options: [], condition: null });
  }
  if (lower.includes('email')) {
    added.push({ id: 'email_address' + suffix, label: 'Email Address', type: 'email', placeholder: 'you@domain.com', required: true, options: [], condition: null });
  }
  if (lower.includes('gpa') || lower.includes('score') || lower.includes('amount') || lower.includes('income') || lower.includes('number') || lower.includes('age')) {
    const cleanNum = instruction.replace(/^(add|include|create)\s+/i, '').slice(0, 32).trim() || 'Numeric Value';
    added.push({ id: snakeCase(cleanNum) + suffix, label: cleanNum.charAt(0).toUpperCase() + cleanNum.slice(1), type: 'number', placeholder: '0', required: true, options: [], condition: null });
  }
  if (lower.includes('file') || lower.includes('pdf') || lower.includes('document') || lower.includes('upload') || lower.includes('resume') || lower.includes('certificate')) {
    const cleanDoc = instruction.replace(/^(add|include|create)\s+/i, '').slice(0, 32).trim() || 'Supporting Document';
    added.push({ id: snakeCase(cleanDoc) + suffix, label: cleanDoc.charAt(0).toUpperCase() + cleanDoc.slice(1), type: 'file', placeholder: 'PDF or Image', required: true, options: [], condition: null });
  }
  if (lower.includes('agree') || lower.includes('consent') || lower.includes('checkbox') || lower.includes('declare')) {
    added.push({ id: 'declaration_consent' + suffix, label: 'I confirm all provided details are accurate', type: 'checkbox', placeholder: '', required: true, options: [], condition: null });
  }
  if (added.length === 0) {
    const cleanLabel = instruction.replace(/^(add|include|create)\s+/i, '').slice(0, 36).trim();
    const label = cleanLabel.charAt(0).toUpperCase() + cleanLabel.slice(1);
    added.push({ id: snakeCase(label) + suffix, label, type: 'text', placeholder: 'Enter ' + label.toLowerCase(), required: false, options: [], condition: null });
  }

  form.fields.push(...added);
  state.selectedFieldId = added[0].id;
  showToast(`AI added ${added.length} field(s) to your form!`, 'lime');
  render();
}

async function generateAiWorkflow(formId, promptText) {
  const form = getFormById(formId);
  if (!form || !promptText.trim()) {
    showToast('Enter a workflow routing prompt first', 'pink');
    return;
  }

  if (isLiveMode()) {
    const reviewers = state.users.filter(u => u.role === 'REVIEWER');
    if (!reviewers.length) {
      showToast('Create at least one REVIEWER in Team / Reviewers first so AI can assign steps.', 'pink');
      return;
    }
    try {
      showToast('Generating workflow graph via FormFlow AI...', 'cyan');
      const res = await FLUXIA_API.aiGenerateWorkflow({
        prompt: promptText.trim(),
        formSchema: { fields: normalizeFieldsForBackend(form.fields) },
        reviewers: reviewers.map(r => ({ id: r.id, name: r.name, expertise: r.email }))
      });
      applyBackendGraphToForm(form, {
        id: form.workflow?.versionId || null,
        name: res.name || `${form.title} Workflow`,
        status: 'DRAFT',
        graph: res.graph
      });
      addAudit('AI_WORKFLOW_GENERATED', form.slug, `Generated workflow "${res.name}" via /api/ai/generate-workflow`);
      showToast('AI workflow graph loaded! Click Save Draft to persist.', 'lime');
      render();
    } catch (err) {
      showToast(err.message || 'AI workflow generation failed', 'pink');
    }
    return;
  }

  const firstField = form.fields[0]?.id || 'category';
  const numField = form.fields.find(f => f.type === 'number')?.id || firstField;
  const rev1 = state.users.find(u => u.role === 'REVIEWER') || state.users[1] || state.users[0];
  const trigId = 'n-trig-' + form.id;
  const ruleId = 'n-rule-' + Date.now();
  const stId = 'n-st-' + Date.now();
  const okId = 'n-out-ok-' + form.id;
  const noId = 'n-out-no-' + form.id;

  form.workflow.rules = [
    { id: ruleId, field: numField, operator: 'GREATER_THAN_OR_EQUAL', value: '95', assigneeId: rev1?.id || '' }
  ];
  form.workflow.stages = [
    { id: stId, name: 'Level 1 · Reviewer', assigneeId: rev1?.id || '' }
  ];
  form.workflow.nodes = [
    { id: trigId, kind: 'trigger', label: 'When Form Submitted', x: 250, y: 20, assigneeId: null },
    { id: ruleId, kind: 'rule', label: `${numField} >= 95`, x: 250, y: 145, assigneeId: null, field: numField, operator: 'GREATER_THAN_OR_EQUAL', value: '95' },
    { id: stId, kind: 'stage', label: 'Level 1 · Reviewer', x: 100, y: 280, assigneeId: rev1?.id || '' },
    { id: okId, kind: 'outcome_approved', label: 'Approved', x: 100, y: 420, assigneeId: null },
    { id: noId, kind: 'outcome_rejected', label: 'Rejected', x: 400, y: 280, assigneeId: null }
  ];
  form.workflow.edges = [
    { id: 'e_demo_1', source: trigId, target: ruleId },
    { id: 'e_demo_t', source: ruleId, target: stId, branch: 'TRUE' },
    { id: 'e_demo_f', source: ruleId, target: noId, branch: 'FALSE' },
    { id: 'e_demo_2', source: stId, target: okId }
  ];
  state.selectedNodeId = ruleId;
  state.selectedEdgeId = null;
  addAudit('AI_WORKFLOW_GENERATED', form.slug, `Generated conditional workflow graph from prompt`);
  showToast('AI built your conditional routing graph!', 'lime');
  render();
}

// ROUTER

function navigate(hash) {
  state.route = hash || '#/';
  state.mobileNavOpen = false;
  state.mobileSidebarOpen = false;
  state.avatarMenuOpen = false;
  state.activeDrawerSubmissionId = null;
  if (window.location.hash !== state.route) {
    try { window.location.hash = state.route; } catch (e) {}
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
  render();
  if (isLiveMode() && state.user && (state.route === '#/submissions' || /^#\/forms\/[^/]+\/submissions$/.test(state.route))) {
    syncBackendData();
  }
}

function parseRoute(hash) {
  const raw = (hash || '#/').replace(/^#/, '') || '/';
  const [clean, queryStr] = raw.split('?');
  if (queryStr) {
    const params = new URLSearchParams(queryStr);
    if (params.get('invite')) state.inviteTokenParam = params.get('invite');
  }
  if (clean === '/' || clean === '') return { page: 'landing' };
  if (clean === '/auth') return { page: 'auth' };
  if (clean === '/portal') return { page: 'portal' };
  if (clean === '/help') return { page: 'help' };
  if (clean === '/platform') return { page: 'platform' };
  if (clean === '/home') return { page: 'home' };
  if (clean === '/admin') return { page: 'admin' };
  if (clean === '/admin/users') return { page: 'users' };
  if (clean === '/admin/reports') return { page: 'reports' };
  if (clean === '/submissions') return { page: 'submissions', formId: null };
  if (clean === '/track') return { page: 'track', token: '' };
  if (clean.startsWith('/track/')) return { page: 'track', token: decodeURIComponent(clean.slice(7)) };
  if (clean.startsWith('/f/')) return { page: 'publicForm', slug: decodeURIComponent(clean.slice(3)) };

  const editMatch = clean.match(/^\/forms\/([^/]+)\/edit$/);
  if (editMatch) return { page: 'builder', formId: editMatch[1] };

  const wfMatch = clean.match(/^\/forms\/([^/]+)\/workflow$/);
  if (wfMatch) return { page: 'workflow', formId: wfMatch[1] };

  const subMatch = clean.match(/^\/forms\/([^/]+)\/submissions$/);
  if (subMatch) return { page: 'submissions', formId: subMatch[1] };

  return { page: 'landing' };
}

window.addEventListener('hashchange', () => {
  if (window.location.hash && window.location.hash !== state.route) {
    state.route = window.location.hash;
    render();
  }
});

// ROLE SWITCHING & AUTH ACTIONS

function switchDemoRole(role) {
  const allowedRole = role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN';
  if (isLiveMode()) {
    if (window.FLUXIA_API) {
      window.FLUXIA_API.clearSession();
      window.FLUXIA_API.setMockMode(true);
    }
    resetWorkspaceState(true);
  }
  const target = state.users.find(u => u.role === allowedRole) || state.users.find(u => u.role === 'ADMIN') || state.users[0];
  if (target) {
    state.user = target;
    showToast(`Sandbox Preview: ${target.name} (${target.role})`, 'lime');
    navigate(allowedRole === 'SUPER_ADMIN' ? '#/platform' : '#/admin');
  }
}

function exitDemoMode(targetHash = '#/') {
  if (window.FLUXIA_API) {
    window.FLUXIA_API.setMockMode(false);
    window.FLUXIA_API.clearSession();
  }
  resetWorkspaceState(false);
  showToast('Exited Sandbox Demo — Live Backend Mode active.', 'lime');
  navigate(targetHash);
}

function signOut() {
  if (window.FLUXIA_API) {
    window.FLUXIA_API.clearSession();
  }
  const live = isLiveMode();
  resetWorkspaceState(!live);
  if (!live) {
    state.user = state.users.find(u => u.role === 'ADMIN') || null;
  }
  showToast('Signed out cleanly', 'dark');
  navigate('#/');
}

// SHARED UI COMPONENTS

