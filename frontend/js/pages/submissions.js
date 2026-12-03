function renderSubmissionsPage(scopedFormId) {
  const admin = isAdmin();
  const reviewer = isReviewer();
  let list = state.submissions.slice();
  if (!admin && !reviewer) {
    list = list.filter(s => s.submitterId === state.user.id);
  }
  const activeFormFilter = scopedFormId || state.submissionFormFilter;
  if (activeFormFilter && activeFormFilter !== 'ALL') {
    list = list.filter(s => s.formId === activeFormFilter);
  }
  if (state.submissionStatusFilter !== 'ALL') {
    list = list.filter(s => s.status === state.submissionStatusFilter);
  }
  if (state.submissionSearch.trim()) {
    const q = state.submissionSearch.toLowerCase();
    list = list.filter(s =>
      (s.submitterName || '').toLowerCase().includes(q) ||
      (s.trackingToken || '').toLowerCase().includes(q) ||
      (s.formTitle || getFormById(s.formId)?.title || '').toLowerCase().includes(q)
    );
  }

  const content = `
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
      <div>
        <div class="text-xs font-bold uppercase tracking-widest text-neutral-500 mb-1">● ${admin ? 'ALL SUBMISSIONS' : (reviewer ? 'ASSIGNED REVIEW QUEUE' : 'MY SUBMISSIONS')}</div>
        <h1 class="text-3xl font-bold">Submissions & <span class="highlight-pill">Review Drawer</span></h1>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <div class="text-xs font-semibold text-neutral-600 hidden sm:block">Click any row to open AI Verification, Duplicates &amp; Review actions</div>
        <button id="export-csv-btn" class="neo-btn-sm bg-white hover:bg-[#8FE3FF] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"><i data-lucide="download" class="w-3.5 h-3.5"></i> Export CSV</button>
        ${isLiveMode() ? `<button id="refresh-submissions-btn" class="neo-btn-sm bg-[#D7F542] px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"><i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Refresh</button>` : ''}
      </div>
    </div>

    <!-- Filters -->
    <div class="neo-card bg-white p-4 mb-6 flex flex-wrap gap-3 items-center">
      <div class="relative flex-1 min-w-[200px]">
        <input id="sub-search-input" type="text" value="${esc(state.submissionSearch)}" class="neo-input w-full pl-9 pr-3 py-2 text-sm" placeholder="Search by submitter, form, or tracking token..." />
        <i data-lucide="search" class="w-4 h-4 absolute left-3 top-2.5 text-neutral-500"></i>
      </div>
      ${!scopedFormId && state.forms.length ? `
        <select id="sub-form-filter" class="neo-input px-3 py-2 text-xs font-bold">
          <option value="ALL">All Forms</option>
          ${state.forms.map(f => `<option value="${f.id}" ${state.submissionFormFilter === f.id ? 'selected' : ''}>${esc(f.title)}</option>`).join('')}
        </select>
      ` : ''}
      <div class="flex flex-wrap gap-1.5">
        ${['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map(st => `
          <button data-status-filter="${st}" class="px-3 py-1.5 rounded-full text-xs font-bold border-2 border-[#111] transition-colors ${state.submissionStatusFilter === st ? 'bg-[#111] text-[#D7F542]' : 'bg-[#FDF7F4] hover:bg-[#D7F542]'}">
            ${st === 'ALL' ? 'All' : (STATUS_META[st]?.label || st)}
          </button>
        `).join('')}
      </div>
    </div>

    <!-- Table -->
    <div class="neo-card bg-white overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="border-b-2 border-[#111] bg-[#FAF1EC] text-xs uppercase tracking-wider">
            <tr>
              <th class="px-4 py-3.5">Submission / Task ID</th>
              <th class="px-4 py-3.5">Form</th>
              <th class="px-4 py-3.5">Submitter</th>
              <th class="px-4 py-3.5">Status</th>
              <th class="px-4 py-3.5">AI Signals</th>
              <th class="px-4 py-3.5">Assignee</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-neutral-200">
            ${list.length ? list.map(s => {
              const form = getFormById(s.formId);
              const assigneeName = s.assigneeName || (s.assigneeId ? getUserById(s.assigneeId).name : 'Unassigned');
              const conf = s.verification ? Math.round(s.verification.confidence * 100) : null;
              return `
                <tr data-open-drawer="${s.id}" class="hover:bg-[#FDF7F4] cursor-pointer transition-colors">
                  <td class="px-4 py-3.5 font-mono font-bold text-xs text-[#6A38FF]" title="${esc(s.trackingToken || s.displayId)}">
                    ${esc(formatShortToken(s.trackingToken || s.displayId))}
                    ${s.workflowTaskId ? `<span class="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-[#D7F542] text-[#111] border border-[#111]">TASK</span>` : ''}
                  </td>
                  <td class="px-4 py-3.5 font-bold">${esc(s.formTitle || form?.title || 'Form')}</td>
                  <td class="px-4 py-3.5">
                    <div class="font-semibold">${esc(s.submitterName)}</div>
                    <div class="text-xs text-neutral-500">${esc((s.submittedAt || '').slice(0, 10))}</div>
                  </td>
                  <td class="px-4 py-3.5">${statusBadge(s.status)}</td>
                  <td class="px-4 py-3.5">
                    <div class="flex flex-wrap gap-1">
                      ${conf !== null ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full border border-[#111] ${conf >= 80 ? 'bg-[#D7F542]' : 'bg-[#FF4FA3] text-white'}">OCR ${conf}%</span>` : '<span class="text-xs text-neutral-400">—</span>'}
                      ${s.duplicateFlag ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full border border-[#111] bg-[#FFD166]">Dup!</span>` : ''}
                    </div>
                  </td>
                  <td class="px-4 py-3.5 text-xs font-semibold">${esc(assigneeName)}</td>
                </tr>
              `;
            }).join('') : `
              <tr><td colspan="6" class="px-4 py-12 text-center text-neutral-500 font-semibold">No matching submissions found.</td></tr>
            `}
          </tbody>
        </table>
      </div>
    </div>
  `;
  return renderAppShell('submissions', content);
}

// REVIEW DRAWER (with AI OCR Verification, Duplicate Detection & Actions)


function evalCondition(field, values) {
  if (!field.condition || !field.condition.dependsOn) return true;
  const targetVal = String(values[field.condition.dependsOn] || '').trim();
  const expected = String(field.condition.value || '').trim();
  if (field.condition.operator === 'equals') return targetVal.toLowerCase() === expected.toLowerCase();
  if (field.condition.operator === 'not_equals') return targetVal.toLowerCase() !== expected.toLowerCase();
  if (field.condition.operator === 'not_empty') return targetVal.length > 0;
  return true;
}

function renderPublicFormPage(slug) {
  if (!isLiveMode()) {
    return `
      <div class="min-h-screen flex flex-col bg-[#FDF7F4]">
        ${renderFloatingLandingNav()}
        <div class="flex-1 flex items-center justify-center px-4 py-12">
          <div class="neo-card bg-white max-w-lg w-full p-7 sm:p-8 text-center">
            <span class="inline-block text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#FFD166] border-2 border-[#111] mb-4">Sandbox Isolation Active</span>
            <h1 class="text-2xl sm:text-3xl font-bold mb-2">Public Form Submission is disabled in Demo Mode</h1>
            <p class="text-sm text-neutral-600 mb-6">Demo submissions never write to MySQL. Exit Sandbox Demo to submit real applications against <code>${esc(window.FLUXIA_API.config.API_BASE_URL)}</code>.</p>
            <div class="flex flex-wrap justify-center gap-3">
              <button id="pub-exit-demo-btn" class="neo-pill bg-[#D7F542] text-[#111] px-5 py-2.5 text-sm font-bold">Exit Demo to Submit →</button>
              <button data-nav="#/admin" class="neo-pill bg-white text-[#111] px-5 py-2.5 text-sm font-bold">Back to Admin Sandbox</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (state.currentPublicSlug !== slug) {
    state.currentPublicSlug = slug;
    state.publicFormValues = {};
    state.publicSubmittedToken = null;
  }

  const cached = state.loadedPublicForms[slug];
  if (!cached) {
    loadPublicFormBySlug(slug);
    return `<div class="min-h-screen flex items-center justify-center bg-[#FDF7F4] font-bold">Loading form "${esc(slug)}"...</div>`;
  }
  if (cached === 'loading') {
    return `<div class="min-h-screen flex items-center justify-center bg-[#FDF7F4] font-bold">Loading form "${esc(slug)}"...</div>`;
  }
  if (cached?.error) {
    return `
      <div class="min-h-screen flex flex-col items-center justify-center bg-[#FDF7F4] p-6">
        <div class="neo-card bg-white p-8 max-w-md w-full text-center">
          <h1 class="text-2xl font-bold mb-2">Form Unavailable</h1>
          <p class="text-sm text-neutral-600 mb-5">${esc(cached.error)}</p>
          <div class="flex flex-wrap justify-center gap-2">
            <button data-nav="#/portal" class="neo-pill bg-[#D7F542] text-[#111] px-5 py-2.5 text-sm font-bold">Open Applicant Portal</button>
            <button data-nav="#/" class="neo-pill bg-white text-[#111] px-5 py-2.5 text-sm font-bold">Home</button>
          </div>
        </div>
      </div>`;
  }

  const form = getFormBySlug(slug) || (cached && cached.id ? cached : null);
  if (!form) {
    return `
      <div class="min-h-screen flex items-center justify-center bg-[#FDF7F4] p-6">
        <div class="neo-card bg-white p-8 max-w-md w-full text-center">
          <h1 class="text-2xl font-bold mb-2">Form Not Found</h1>
          <p class="text-sm text-neutral-600 mb-4">This public form link may have expired, closed, or is still a draft.</p>
          <button data-nav="#/portal" class="neo-pill bg-[#D7F542] px-5 py-2.5 text-sm font-bold">Go to Applicant Portal →</button>
        </div>
      </div>`;
  }

  if (state.publicSubmittedToken) {
    const tok = state.publicSubmittedToken;
    return `
      <div class="min-h-screen flex flex-col items-center justify-center px-4 py-12 bg-[#FDF7F4] page-enter">
        <div class="neo-card bg-white max-w-lg w-full p-8 text-center">
          <div class="w-16 h-16 rounded-2xl bg-[#D7F542] border-2 border-[#111] mx-auto mb-5 flex items-center justify-center" style="box-shadow: 4px 4px 0 #111;">
            <i data-lucide="check-circle-2" class="w-9 h-9"></i>
          </div>
          <h1 class="text-3xl font-bold mb-2">Submission Received!</h1>
          <p class="text-sm text-neutral-600 mb-6">Your response for <strong>${esc(form.title)}</strong> has been recorded. Save your Tracking ID below to monitor approval progress:</p>

          <div class="bg-[#FDF7F4] border-2 border-[#111] rounded-2xl p-4 flex items-center justify-between gap-2 mb-6">
            <span class="font-mono font-bold text-lg text-[#6A38FF] break-all">${esc(tok)}</span>
            <button id="copy-token-btn" data-copy="${esc(tok)}" class="neo-btn-sm bg-white px-3 py-1.5 text-xs font-bold shrink-0">Copy</button>
          </div>

          <div class="flex flex-col sm:flex-row gap-3 justify-center">
            <button data-nav="#/track/${encodeURIComponent(tok)}" class="neo-pill bg-[#111] text-white px-6 py-3 text-sm font-bold">Track Status Live →</button>
            <button id="submit-another-btn" class="neo-pill bg-white px-5 py-3 text-sm font-bold">Submit Another</button>
          </div>
          <div class="mt-4">
            <button data-nav="#/portal" class="text-xs font-bold underline">Back to Applicant Portal</button>
          </div>
        </div>
      </div>
    `;
  }

  return `
    <div class="min-h-screen bg-[#FDF7F4] px-4 py-10 pb-24 ${state._animatePage ? 'page-enter' : ''}">
      <div class="max-w-[680px] mx-auto">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-6">
          <button data-nav="#/" class="bg-[#111] text-white px-4 py-1.5 rounded-full text-sm font-display font-bold">fluxia<span class="text-[#D7F542]">.</span></button>
          <div class="flex items-center gap-3 text-xs font-bold">
            <button data-nav="#/portal" class="underline hover:text-[#FF4FA3]">Applicant Portal</button>
            <button data-nav="#/track" class="underline hover:text-[#FF4FA3]">Track ID</button>
            <button data-nav="#/help" class="w-7 h-7 rounded-full border-2 border-[#111] bg-white hover:bg-[#D7F542]">?</button>
          </div>
        </div>

        <div class="neo-card bg-white overflow-hidden">
          <div class="bg-[#D7F542] border-b-2 border-[#111] p-6 sm:p-8">
            <span class="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white border border-[#111]">Live Public Form</span>
            <h1 class="text-3xl font-bold mt-3 mb-2">${esc(form.title)}</h1>
            <p class="text-sm text-neutral-800">${esc(form.description)}</p>
          </div>

          <form id="public-submit-form" novalidate data-form-id="${form.id}" data-form-slug="${esc(form.slug)}" class="p-6 sm:p-8 space-y-5">
            ${form.fields.map(f => {
              const visible = evalCondition(f, state.publicFormValues);
              if (!visible) return '';
              const val = state.publicFormValues[f.id] ?? '';
              const fv = f.validation || {};
              const fieldErr = state.publicFormErrors?.[f.id] || '';
              const limitHint = formatFieldLimitHint(f);
              const errBorder = fieldErr ? 'border-[#FF4FA3] bg-[#FFD6E8]/20' : '';
              const lenAttrs = `${fv.minLength !== undefined && fv.minLength !== '' ? `minlength="${esc(fv.minLength)}"` : ''} ${fv.maxLength !== undefined && fv.maxLength !== '' ? `maxlength="${esc(fv.maxLength)}"` : ''}`;
              let inputHtml = '';

              if (f.type === 'textarea') {
                inputHtml = `<textarea name="${esc(f.id)}" data-pub-field="${esc(f.id)}" rows="3" ${lenAttrs} ${f.required ? 'required' : ''} class="neo-input w-full p-3 text-sm ${errBorder}" placeholder="${esc(f.placeholder || '')}">${esc(val)}</textarea>`;
              } else if (f.type === 'select') {
                inputHtml = `
                  <select name="${esc(f.id)}" data-pub-field="${esc(f.id)}" ${f.required ? 'required' : ''} class="neo-input w-full px-3.5 py-2.5 text-sm font-medium ${errBorder}">
                    <option value="">Select an option...</option>
                    ${(f.options || []).map(o => `<option value="${esc(o)}" ${val === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}
                  </select>`;
              } else if (f.type === 'checkbox' && (!f.options || f.options.length === 0)) {
                inputHtml = `
                  <label class="inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border-2 border-[#111] bg-[#FDF7F4] cursor-pointer text-sm font-bold ${errBorder}">
                    <input type="checkbox" data-pub-bool="${esc(f.id)}" ${val === true ? 'checked' : ''} class="w-4 h-4 accent-[#111]" />
                    <span>Yes, confirm ${esc(f.label)}</span>
                  </label>`;
              } else if (f.type === 'multiselect' || f.type === 'checkbox') {
                const opts = f.options && f.options.length ? f.options : ['Yes'];
                const selectedArr = Array.isArray(val) ? val : [];
                inputHtml = `
                  <div class="flex flex-wrap gap-2">
                    ${opts.map(o => `
                      <label class="inline-flex items-center gap-2 px-3 py-2 rounded-xl border-2 border-[#111] bg-[#FDF7F4] cursor-pointer text-xs font-bold">
                        <input type="checkbox" data-pub-multi="${esc(f.id)}" value="${esc(o)}" ${selectedArr.includes(o) ? 'checked' : ''} class="accent-[#111]" />
                        <span>${esc(o)}</span>
                      </label>
                    `).join('')}
                  </div>`;
              } else if (f.type === 'file') {
                inputHtml = `
                  <div class="neo-input p-4 bg-[#FDF7F4] border-dashed text-center ${errBorder}">
                    <input type="file" data-pub-file="${esc(f.id)}" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" class="text-xs font-semibold" />
                    ${val ? `<div class="mt-2 text-xs font-mono font-bold text-[#6A38FF]">Selected: ${esc(val)}</div>` : `<div class="mt-1 text-[11px] text-neutral-500">Attach PDF or image (metadata saved with submission for reviewer verification)</div>`}
                  </div>`;
              } else {
                const htmlType = ['email', 'number', 'date', 'url'].includes(f.type) ? f.type : (f.type === 'datetime' ? 'datetime-local' : (f.type === 'phone' ? 'tel' : 'text'));
                const numAttrs = f.type === 'number'
                  ? `step="${fv.integerOnly ? '1' : 'any'}" ${fv.min !== undefined && fv.min !== '' ? `min="${esc(fv.min)}"` : ''} ${fv.max !== undefined && fv.max !== '' ? `max="${esc(fv.max)}"` : ''}`
                  : '';
                const dateAttrs = f.type === 'date'
                  ? `min="${esc(fv.minDate || '1900-01-01')}" max="${esc(fv.maxDate || '2100-12-31')}"`
                  : (f.type === 'datetime' ? `min="${esc((fv.minDate || '1900-01-01') + 'T00:00')}" max="${esc((fv.maxDate || '2100-12-31') + 'T23:59')}"` : '');
                inputHtml = `<input type="${htmlType}" ${numAttrs} ${dateAttrs} ${lenAttrs} name="${esc(f.id)}" data-pub-field="${esc(f.id)}" value="${esc(val)}" ${f.required ? 'required' : ''} class="neo-input w-full px-3.5 py-2.5 text-sm ${errBorder}" placeholder="${esc(f.placeholder || '')}" />`;
              }

              return `
                <div>
                  <label class="block text-sm font-bold mb-1.5">${esc(f.label)}${f.required ? ' <span class="text-[#FF4FA3]">*</span>' : ''}</label>
                  ${inputHtml}
                  ${limitHint ? `<div class="mt-1 text-[11px] font-semibold text-neutral-500">${esc(limitHint)}</div>` : ''}
                  ${fieldErr ? `<div class="mt-1 text-xs font-bold text-[#FF4FA3]">${esc(fieldErr)}</div>` : ''}
                </div>
              `;
            }).join('')}

            <button type="submit" class="neo-pill w-full bg-[#FF4FA3] text-white py-3.5 font-bold text-base mt-2">
              Submit Form →
            </button>
          </form>
        </div>
      </div>
    </div>
  `;
}

// PAGE 9: PUBLIC TRACKER (#/track & #/track/:token) — Backend Endpoint Match

function renderTrackPage(tokenParam) {
  if (!isLiveMode()) {
    const demoGate = `
      <div class="max-w-lg mx-auto my-8">
        <div class="neo-card bg-white p-7 sm:p-8 text-center">
          <span class="inline-block text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#FFD166] border-2 border-[#111] mb-4">Sandbox Isolation Active</span>
          <h1 class="text-2xl sm:text-3xl font-bold mb-2">Public Token Tracking is disabled in Demo Mode</h1>
          <p class="text-sm text-neutral-600 mb-6">Tracking IDs only query real submissions from Spring Boot (<code>${esc(window.FLUXIA_API.config.API_BASE_URL)}</code>).</p>
          <div class="flex flex-wrap justify-center gap-3">
            <button id="track-exit-demo-btn" class="neo-pill bg-[#D7F542] text-[#111] px-5 py-2.5 text-sm font-bold">Exit Demo to Track ID →</button>
            <button data-nav="#/admin" class="neo-pill bg-white text-[#111] px-5 py-2.5 text-sm font-bold">Back to Admin Sandbox</button>
          </div>
        </div>
      </div>
    `;
    return state.user ? renderAppShell('track', demoGate) : `<div class="min-h-screen flex flex-col bg-[#FDF7F4]">${renderFloatingLandingNav()}<main class="flex-1 px-4 py-12">${demoGate}</main></div>`;
  }

  if (tokenParam && tokenParam !== state.trackQuery) {
    state.trackQuery = tokenParam;
    loadTrackStatus(tokenParam);
  }
  const match = state.trackResult;
  const formTitle = match?.formTitle || (match ? getFormById(match.formId)?.title : '') || 'Submission';
  const recentTokens = (window.FLUXIA_API && typeof window.FLUXIA_API.getRecentTokens === 'function')
    ? window.FLUXIA_API.getRecentTokens()
    : [];

  const body = `
    <div class="max-w-3xl mx-auto">
      <div class="text-center mb-8">
        <div class="inline-flex items-center gap-2">
          <span class="text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-[#8FE3FF] border-2 border-[#111]">Live Submission Tracker</span>
          <button data-nav="#/help" title="Tracking Guide" class="w-7 h-7 rounded-full border-2 border-[#111] bg-white text-xs font-bold hover:bg-[#D7F542]">?</button>
        </div>
        <h1 class="text-4xl font-bold mt-4 mb-2">Track your <span class="highlight-pill">submission.</span></h1>
        <p class="text-sm text-neutral-600">Enter your Tracking ID to inspect live approval status and reviewer comments.</p>
      </div>

      <form id="track-search-form" class="neo-card bg-white p-4 flex flex-col sm:flex-row gap-2.5 mb-4">
        <input id="track-token-input" type="text" value="${esc(state.trackQuery)}" class="neo-input flex-1 px-4 py-2.5 font-mono text-sm font-bold" placeholder="Enter tracking token" />
        <button type="submit" class="neo-pill bg-[#111] text-white px-6 py-2.5 text-sm font-bold shrink-0">Check Status</button>
      </form>

      ${recentTokens.length ? `
        <div class="flex flex-wrap items-center justify-center gap-2 mb-6 text-xs">
          <span class="text-neutral-500 font-semibold">Recent IDs:</span>
          ${recentTokens.map(t => `
            <button type="button" data-try-token="${esc(t.trackingToken)}" title="${esc(t.trackingToken)}" class="font-mono font-bold px-2.5 py-1 rounded-full bg-white border border-[#111] hover:bg-[#D7F542]">${esc(formatShortToken(t.trackingToken))}</button>
          `).join('')}
        </div>
      ` : ''}

      ${match ? `
        <div class="neo-card bg-white p-6 sm:p-7 page-enter">
          <div class="flex flex-wrap items-center justify-between gap-3 pb-5 border-b-2 border-dashed border-neutral-200 mb-6">
            <div>
              <div class="font-mono text-xs font-bold text-[#6A38FF]">${esc(match.trackingToken || state.trackQuery)}</div>
              <h2 class="text-2xl font-bold">${esc(formTitle)}</h2>
              <div class="text-xs text-neutral-500">Submitted on ${esc((match.submittedAt || '').replace('T', ' ').slice(0, 16))}</div>
            </div>
            ${statusBadge(match.status)}
          </div>

          <!-- Visual Progress Steps -->
          <div class="grid grid-cols-3 gap-3 mb-7">
            ${[
              { label: 'Submitted', done: true },
              { label: 'Pending Review', done: ['PENDING', 'IN_REVIEW', 'APPROVED', 'REJECTED'].includes(match.status) },
              { label: match.status === 'REJECTED' ? 'Rejected' : 'Approved', done: ['APPROVED', 'REJECTED'].includes(match.status) }
            ].map((step, i) => `
              <div class="p-3 rounded-2xl border-2 border-[#111] text-center ${step.done ? 'bg-[#D7F542]' : 'bg-[#FDF7F4] opacity-60'}">
                <div class="text-xs font-bold">0${i+1}</div>
                <div class="font-bold text-sm">${step.label}</div>
              </div>
            `).join('')}
          </div>

          ${match.rejectionReason ? `
            <div class="neo-card bg-[#FFD6E8] p-4 mb-4 text-sm">
              <strong>Reviewer Note:</strong> ${esc(match.rejectionReason)}
            </div>
          ` : ''}

          ${match.history ? `
            <div class="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-3">Status Updates</div>
            <div class="space-y-3">
              ${match.history.map(h => `
                <div class="border-l-2 border-[#111] pl-3.5 text-sm">
                  <div class="flex justify-between text-xs font-bold">
                    <span>${esc(h.action)} · ${esc(h.actor)}</span>
                    <span class="text-neutral-500">${esc(h.at)}</span>
                  </div>
                  <p class="text-xs text-neutral-700 mt-0.5">${esc(h.comment)}</p>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      ` : `
        <div class="neo-card bg-[#FFD6E8] p-6 text-center font-bold text-sm">
          ${state.trackError ? esc(state.trackError) : `Enter a tracking token and click Check Status.`}
        </div>
      `}
    </div>
  `;

  if (state.user) return renderAppShell('track', body);
  return `<div class="min-h-screen flex flex-col">${renderFloatingLandingNav()}<main class="flex-1 px-4 py-12 pb-24">${body}</main></div>`;
}

// PAGE 10: AI ANALYTICS & REPORTS (#/admin/reports)

