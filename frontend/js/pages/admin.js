function renderPlatformPage() {
  const inv = state.lastGeneratedInvite;
  const content = `
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
      <div>
        <div class="text-xs font-bold uppercase tracking-widest text-neutral-500 mb-1">● PLATFORM OWNER (SUPER_ADMIN)</div>
        <h1 class="text-3xl font-bold">Organizations & <span class="highlight-pill">Admin Invites</span></h1>
      </div>
      <span class="text-xs font-bold px-3 py-1.5 rounded-full bg-white border-2 border-[#111]">${state.organizations.length} organizations</span>
    </div>

    ${inv ? `
      <div class="neo-card bg-[#D7F542] p-5 mb-6">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <div class="font-bold text-sm">Single-Use Admin Invitation Created</div>
          <button id="dismiss-invite-banner" class="text-xs font-bold underline">Dismiss</button>
        </div>
        <div class="text-xs mb-2">
          ${inv.invitedEmail
            ? (inv.emailSent
              ? `<strong>Email sent to ${esc(inv.invitedEmail)}</strong> with the single-use token &amp; invite link.`
              : `Invitation created for <strong>${esc(inv.invitedEmail)}</strong> (configure Gmail SMTP env vars to auto-send email).`)
            : 'Share this token or direct sign-up URL with the Organization Admin'}
          (expires ${esc((inv.expiresAt || '').slice(0, 16).replace('T', ' '))}):
        </div>
        <div class="bg-white border-2 border-[#111] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 mb-2">
          <code class="font-mono text-xs font-bold break-all">${esc(inv.invitationToken)}</code>
          <button data-copy-text="${esc(inv.invitationToken)}" class="neo-btn-sm bg-[#111] text-white px-3 py-1 text-xs font-bold">Copy Token</button>
        </div>
        <div class="bg-white border-2 border-[#111] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
          <code class="font-mono text-xs break-all">${esc(window.location.origin + window.location.pathname + '#/auth?invite=' + encodeURIComponent(inv.invitationToken))}</code>
          <button data-copy-text="${esc(window.location.origin + window.location.pathname + '#/auth?invite=' + encodeURIComponent(inv.invitationToken))}" class="neo-btn-sm bg-[#8FE3FF] px-3 py-1 text-xs font-bold">Copy Invite Link</button>
        </div>
      </div>
    ` : ''}

    <div class="grid lg:grid-cols-12 gap-6 items-start">
      <div class="lg:col-span-4 neo-card bg-white p-5">
        <h2 class="font-bold text-lg mb-4">Create Organization</h2>
        <form id="create-org-form" class="space-y-3.5">
          <div>
            <label class="block text-xs font-bold uppercase tracking-wider mb-1">Organization Name</label>
            <input id="org-name-input" type="text" required class="neo-input w-full px-3 py-2 text-sm" placeholder="Acme University" />
          </div>
          <div>
            <label class="block text-xs font-bold uppercase tracking-wider mb-1">Description</label>
            <textarea id="org-desc-input" rows="3" class="neo-input w-full px-3 py-2 text-sm" placeholder="Admissions and scholarship workflows"></textarea>
          </div>
          <button type="submit" class="neo-pill w-full bg-[#FF4FA3] text-white py-2.5 text-sm font-bold">+ Create Organization</button>
        </form>
      </div>

      <div class="lg:col-span-8 neo-card bg-white overflow-hidden">
        <div class="px-5 py-4 border-b-2 border-[#111] bg-[#FAF1EC] flex items-center justify-between">
          <h2 class="font-bold text-lg">Tenant Organizations</h2>
          <span class="text-xs font-semibold text-neutral-600">Isolated tenants</span>
        </div>
        <div class="divide-y divide-neutral-200">
          ${state.organizations.length ? state.organizations.map(org => `
            <div class="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div class="font-bold text-base">${esc(org.name)}</div>
                <p class="text-xs text-neutral-600 mt-0.5">${esc(org.description || 'No description')}</p>
                <div class="text-[11px] font-mono text-neutral-500 mt-1">ID: ${esc(org.id)}</div>
              </div>
              <div class="flex flex-wrap items-center gap-2 shrink-0">
                <input id="inv-email-${esc(org.id)}" type="email" placeholder="Optional admin email" class="neo-input px-3 py-1.5 text-xs w-44" />
                <button data-generate-invite="${esc(org.id)}" class="neo-btn-sm bg-[#D7F542] px-3.5 py-2 text-xs font-bold">+ Admin Invite</button>
              </div>
            </div>
          `).join('') : `
            <div class="p-8 text-center text-sm text-neutral-500 font-semibold">No organizations yet. Create your first tenant on the left!</div>
          `}
        </div>
      </div>
    </div>
  `;
  return renderAppShell('platform', content);
}

// PAGE 3: USER HOME & ALL FORMS (#/home)

function renderHomePage() {
  const live = isLiveMode();
  const admin = isAdmin();
  const myForms = admin ? state.forms : state.forms.filter(f => f.ownerId === state.user.id || f.status === 'PUBLISHED');
  const mySubs = state.submissions.filter(s => s.submitterId === state.user.id);

  const content = `
    <!-- AI Prompt Bar -->
    <div class="neo-card bg-[#111] text-white p-6 sm:p-7 mb-8 relative overflow-hidden">
      <div class="flex flex-col lg:flex-row lg:items-center gap-4 justify-between">
        <div class="max-w-xl">
          <span class="inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#D7F542] text-[#111] mb-2">Fluxia AI</span>
          <h1 class="text-2xl sm:text-3xl font-bold">Describe a new form and preview it in seconds.</h1>
        </div>
        <div class="flex-1 max-w-xl flex flex-col sm:flex-row gap-2.5">
          <input id="dash-ai-prompt" type="text" class="neo-input flex-1 px-4 py-3 text-sm text-[#111]" placeholder="e.g. Internship application with resume upload & GPA..." />
          <button id="dash-ai-btn" class="neo-pill bg-[#FF4FA3] text-white px-5 py-3 text-sm font-bold shrink-0 flex items-center justify-center gap-2">
            <i data-lucide="sparkles" class="w-4 h-4"></i> Generate
          </button>
        </div>
      </div>
    </div>

    <div class="grid lg:grid-cols-12 gap-7">
      <!-- Left: Forms List -->
      <div class="${admin ? 'lg:col-span-12' : 'lg:col-span-7'}">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div class="flex items-center gap-2">
            <h2 class="text-2xl font-bold">${admin ? 'All Organization Forms' : 'My Forms'}</h2>
            <button data-nav="#/help" title="Form Creation Help" class="w-6 h-6 rounded-full border-2 border-[#111] bg-white text-xs font-bold hover:bg-[#D7F542]">?</button>
          </div>
          <span class="text-xs font-bold px-3 py-1 rounded-full bg-white border-2 border-[#111]">${myForms.length} forms</span>
        </div>

        ${myForms.length ? `
          <div class="grid ${admin ? 'md:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2'} gap-4">
            ${myForms.map(f => {
              const count = state.submissions.filter(s => s.formId === f.id).length;
              const badgeBg = f.isUnsavedAiDraft ? 'bg-[#8FE3FF]' : (f.status === 'PUBLISHED' ? 'bg-[#D7F542]' : (f.status === 'CLOSED' ? 'bg-neutral-200' : 'bg-[#FFD166]'));
              const badgeText = f.isUnsavedAiDraft ? 'AI PREVIEW (UNSAVED)' : f.status;
              return `
                <div class="neo-card neo-card-hover bg-white p-5 flex flex-col justify-between">
                  <div>
                    <div class="flex items-center justify-between gap-2 mb-3">
                      <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full border-2 border-[#111] ${badgeBg}">${esc(badgeText)}</span>
                      <span class="text-xs font-semibold text-neutral-500">${count} responses</span>
                    </div>
                    <h3 class="text-lg font-bold mb-1.5">${esc(f.title)}</h3>
                    <p class="text-xs text-neutral-600 line-clamp-2 mb-4">${esc(f.description)}</p>
                  </div>

                  <div class="pt-3 border-t-2 border-dashed border-neutral-200 flex flex-wrap gap-2">
                    <button data-nav="#/forms/${esc(f.id)}/edit" class="neo-btn-sm bg-[#FDF7F4] hover:bg-[#D7F542] px-3 py-1.5 text-xs font-bold flex items-center gap-1">
                      <i data-lucide="pencil" class="w-3.5 h-3.5"></i> ${f.isUnsavedAiDraft ? 'Review & Save' : 'Edit'}
                    </button>
                    ${live ? (
                      f.status === 'PUBLISHED' ? `
                        <button data-nav="#/f/${esc(f.slug)}" class="neo-btn-sm bg-[#8FE3FF] px-3 py-1.5 text-xs font-bold flex items-center gap-1">
                          <i data-lucide="external-link" class="w-3.5 h-3.5"></i> Live Form
                        </button>
                        <button data-copy-text="${esc(buildPublicFormLink(f.slug))}" class="neo-btn-sm bg-white px-2.5 py-1.5 text-xs font-bold">Copy Link</button>
                      ` : `<span class="text-[11px] font-semibold px-2.5 py-1 rounded-xl bg-[#FAF1EC] border border-[#111]/30 text-neutral-600">${f.status === 'CLOSED' ? 'Closed' : 'Draft · Publish to share'}</span>`
                    ) : ''}
                    ${!f.isUnsavedAiDraft ? `
                      <button data-nav="#/forms/${esc(f.id)}/submissions" class="neo-btn-sm bg-white px-3 py-1.5 text-xs font-bold">
                        Responses (${count})
                      </button>
                    ` : ''}
                    ${admin && !f.isUnsavedAiDraft ? `<button data-nav="#/forms/${esc(f.id)}/workflow" class="neo-btn-sm bg-[#FFD6E8] px-3 py-1.5 text-xs font-bold">Workflow</button>` : ''}
                    ${admin && f.status === 'PUBLISHED' && live ? `<button data-close-form="${esc(f.id)}" class="neo-btn-sm bg-[#FFD166] px-2.5 py-1.5 text-xs font-bold">Close</button>` : ''}
                    ${(admin || !live) && (f.status === 'DRAFT' || f.isUnsavedAiDraft) ? `<button data-delete-form="${esc(f.id)}" class="neo-btn-sm bg-[#FF4FA3] text-white px-2.5 py-1.5 text-xs font-bold">Delete</button>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="neo-card bg-white p-8 text-center">
            <h3 class="text-xl font-bold mb-2">No forms created yet</h3>
            <p class="text-sm text-neutral-600 max-w-md mx-auto mb-5">Use the Fluxia AI prompt bar above to preview a schema, or click "+ Create Form" in the header to build from scratch.</p>
            <div class="flex flex-wrap justify-center gap-2">
              <button data-use-template="tpl-scholarship" class="neo-pill bg-[#D7F542] px-4 py-2 text-xs font-bold">+ Use Scholarship Template</button>
              <button data-nav="#/help" class="neo-pill bg-white px-4 py-2 text-xs font-bold">Read Admin Guide ?</button>
            </div>
          </div>
        `}
      </div>

      <!-- Right: Submissions (non-admin view) -->
      ${!admin ? `
        <div class="lg:col-span-5">
          <div class="flex items-center justify-between mb-4">
            <h2 class="text-2xl font-bold">Recent Submissions</h2>
            <button data-nav="#/submissions" class="text-xs font-bold underline">View all</button>
          </div>
          <div class="space-y-3">
            ${mySubs.length ? mySubs.map(s => {
              const form = getFormById(s.formId);
              return `
                <div data-open-drawer="${esc(s.id)}" class="neo-card neo-card-hover bg-white p-4 cursor-pointer">
                  <div class="flex items-center justify-between gap-2 mb-2">
                    <span class="font-bold text-sm truncate">${esc(form?.title || 'Form')}</span>
                    ${statusBadge(s.status)}
                  </div>
                  <div class="flex items-center justify-between text-xs text-neutral-600">
                    <span class="font-mono font-bold text-[#6A38FF]">${esc(s.trackingToken)}</span>
                    <span>${esc(s.submittedAt.slice(0, 10))}</span>
                  </div>
                </div>
              `;
            }).join('') : `
              <div class="neo-card bg-white p-6 text-center">
                <p class="text-sm text-neutral-600 mb-3">${live ? 'No submissions in this session yet. Open the Applicant Portal to fill a published form or look up a Tracking ID.' : 'Public applicant submissions are disabled in Sandbox Demo Mode.'}</p>
                ${live ? `<button data-nav="#/portal" class="neo-pill bg-[#D7F542] px-4 py-2 text-xs font-bold">Open Applicant Portal →</button>` : ''}
              </div>
            `}
          </div>
        </div>
      ` : ''}
    </div>
  `;
  return renderAppShell('home', content);
}

// PAGE 4: ADMIN DASHBOARD (#/admin)

function renderAdminDashboard() {
  const pendingQueue = state.submissions.filter(s => s.status === 'PENDING');
  const approvedCount = state.submissions.filter(s => s.status === 'APPROVED').length;
  const rejectedCount = state.submissions.filter(s => s.status === 'REJECTED').length;
  const flaggedCount = state.submissions.filter(s => s.duplicateFlag || (s.verification && s.verification.confidence < 0.6)).length;
  const wfRoute = state.forms[0]?.id ? `#/forms/${esc(state.forms[0].id)}/workflow` : '#/home';

  const content = `
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
      <div>
        <div class="text-xs font-bold uppercase tracking-widest text-neutral-500 mb-1">● AUTHORITY CONSOLE</div>
        <h1 class="text-3xl sm:text-4xl font-bold">Review queue & <span class="highlight-pill">live ops.</span></h1>
      </div>
      <div class="flex flex-wrap gap-2">
        <button data-nav="#/admin/reports" class="neo-pill bg-[#8FE3FF] px-4 py-2 text-xs font-bold flex items-center gap-1.5">
          <i data-lucide="bar-chart-3" class="w-4 h-4"></i> AI Analytics Report
        </button>
        <button data-nav="${wfRoute}" class="neo-pill bg-white px-4 py-2 text-xs font-bold flex items-center gap-1.5">
          <i data-lucide="git-branch" class="w-4 h-4"></i> Edit Workflows
        </button>
      </div>
    </div>

    <!-- Stat Tiles -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      ${[
        { label: 'Pending Review', val: pendingQueue.length, bg: '#FFD166', sub: 'Needs decision' },
        { label: 'Approved', val: approvedCount, bg: '#D7F542', sub: 'Completed flow' },
        { label: 'Rejected', val: rejectedCount, bg: '#FFD6E8', sub: 'With comments' },
        { label: 'AI Flagged', val: flaggedCount, bg: '#8FE3FF', sub: 'OCR / Duplicate alerts' }
      ].map(t => `
        <div class="neo-card p-5" style="background:${t.bg};">
          <div class="text-xs font-bold uppercase tracking-wider opacity-80">${t.label}</div>
          <div class="text-4xl font-display font-bold my-2">${t.val}</div>
          <div class="text-xs font-semibold opacity-75">${t.sub}</div>
        </div>
      `).join('')}
    </div>

    <div class="grid lg:grid-cols-12 gap-7">
      <!-- Main: Pending Queue Table -->
      <div class="lg:col-span-8">
        <div class="neo-card bg-white overflow-hidden">
          <div class="px-5 py-4 border-b-2 border-[#111] flex items-center justify-between bg-[#FAF1EC]">
            <h2 class="font-bold text-lg">Pending Action Queue</h2>
            <button data-nav="#/submissions" class="text-xs font-bold underline">See all submissions →</button>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-sm">
              <thead class="border-b-2 border-[#111] text-xs uppercase tracking-wider bg-white">
                <tr>
                  <th class="px-4 py-3">Form & Token</th>
                  <th class="px-4 py-3">Submitter</th>
                  <th class="px-4 py-3">AI Signals</th>
                  <th class="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-neutral-200">
                ${pendingQueue.length ? pendingQueue.map(s => {
                  const form = getFormById(s.formId);
                  const conf = s.verification ? Math.round(s.verification.confidence * 100) : null;
                  return `
                    <tr class="hover:bg-[#FDF7F4] transition-colors">
                      <td class="px-4 py-3.5">
                        <div class="font-bold">${esc(form?.title || 'Form')}</div>
                        <div class="text-xs font-mono font-bold text-[#6A38FF]" title="${esc(s.trackingToken)}">${esc(formatShortToken(s.trackingToken))}</div>
                      </td>
                      <td class="px-4 py-3.5">
                        <div class="font-semibold">${esc(s.submitterName)}</div>
                        <div class="text-xs text-neutral-500">${esc(s.submittedAt.slice(0, 10))}</div>
                      </td>
                      <td class="px-4 py-3.5">
                        <div class="flex flex-wrap gap-1.5">
                          ${conf !== null ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full border border-[#111] ${conf >= 80 ? 'bg-[#D7F542]' : 'bg-[#FF4FA3] text-white'}">OCR ${conf}%</span>` : ''}
                          ${s.duplicateFlag ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full border border-[#111] bg-[#FFD166]">Duplicate</span>` : ''}
                        </div>
                      </td>
                      <td class="px-4 py-3.5 text-right">
                        <button data-open-drawer="${s.id}" class="neo-btn-sm bg-[#111] text-white hover:bg-[#6A38FF] px-3 py-1.5 text-xs font-bold">
                          Review →
                        </button>
                      </td>
                    </tr>
                  `;
                }).join('') : `
                  <tr><td colspan="4" class="px-4 py-10 text-center text-neutral-500 font-semibold">Inbox zero! No submissions waiting for review.</td></tr>
                `}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Side Panel: Recent Activity -->
      <div class="lg:col-span-4 space-y-5">
        <div class="neo-card bg-white p-5">
          <div class="flex items-center justify-between mb-4">
            <h2 class="font-bold text-lg">Recent Activity</h2>
            <span class="text-xs font-semibold text-neutral-500">Session feed</span>
          </div>
          <div class="space-y-3.5">
            ${state.auditLog.slice(0, 5).map(a => `
              <div class="border-l-2 border-[#111] pl-3">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-bold">${esc(a.actor)}</span>
                  <span class="text-neutral-500">${esc(a.at.slice(5))}</span>
                </div>
                <div class="text-[11px] font-bold text-[#6A38FF] mt-0.5">${esc(a.action)} · ${esc(a.target)}</div>
                <p class="text-xs text-neutral-600 mt-0.5">${esc(a.comment)}</p>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
  return renderAppShell('admin', content);
}

// PAGE 5: FORM BUILDER (#/forms/:id/edit)


function renderUsersPage() {
  const content = `
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
      <div>
        <div class="text-xs font-bold uppercase tracking-widest text-neutral-500 mb-1">● ORGANIZATION REVIEWERS</div>
        <h1 class="text-3xl font-bold">Team & <span class="highlight-pill highlight-pill-pink">Reviewers</span></h1>
      </div>
      <button id="open-invite-modal" class="neo-pill bg-[#D7F542] px-4 py-2 text-xs font-bold">+ Create Reviewer</button>
    </div>

    <div class="neo-card bg-white overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="border-b-2 border-[#111] bg-[#FAF1EC] text-xs uppercase tracking-wider">
            <tr>
              <th class="px-4 py-3.5">Name &amp; Email</th>
              <th class="px-4 py-3.5">Role</th>
              <th class="px-4 py-3.5">ID</th>
              <th class="px-4 py-3.5 text-right">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-neutral-200">
            ${state.users.length ? state.users.map(u => `
              <tr class="hover:bg-[#FDF7F4]">
                <td class="px-4 py-3.5">
                  <div class="font-bold">${esc(u.name)}</div>
                  <div class="text-xs text-neutral-500">${esc(u.email)}</div>
                </td>
                <td class="px-4 py-3.5">
                  <span class="px-2.5 py-1 rounded-full text-xs font-bold border border-[#111] bg-[#8FE3FF]">${esc(u.role)}</span>
                </td>
                <td class="px-4 py-3.5 font-mono text-xs text-neutral-500">${esc(u.id)}</td>
                <td class="px-4 py-3.5 text-right">
                  <span class="px-3 py-1 rounded-full text-xs font-bold border-2 border-[#111] bg-[#D7F542]">${esc(u.status || 'ACTIVE')}</span>
                </td>
              </tr>
            `).join('') : `
              <tr><td colspan="4" class="px-4 py-10 text-center text-neutral-500 font-semibold">No reviewers yet. Click "+ Create Reviewer" to onboard your first reviewer.</td></tr>
            `}
          </tbody>
        </table>
      </div>
    </div>
  `;
  return renderAppShell('users', content);
}

// PAGE 12: AUDIT LOG (#/admin/audit)

function renderAuditPage() {
  const content = `
    <div class="mb-6">
      <div class="text-xs font-bold uppercase tracking-widest text-neutral-500 mb-1">● IMMUTABLE HISTORY</div>
      <h1 class="text-3xl font-bold">System <span class="highlight-pill highlight-pill-cyan">Audit Log</span></h1>
    </div>

    <div class="neo-card bg-white overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-left text-sm">
          <thead class="border-b-2 border-[#111] bg-[#FAF1EC] text-xs uppercase tracking-wider">
            <tr>
              <th class="px-4 py-3.5">Timestamp</th>
              <th class="px-4 py-3.5">Actor</th>
              <th class="px-4 py-3.5">Action</th>
              <th class="px-4 py-3.5">Target</th>
              <th class="px-4 py-3.5">Comment / Details</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-neutral-200">
            ${state.auditLog.map(a => `
              <tr class="hover:bg-[#FDF7F4]">
                <td class="px-4 py-3 font-mono text-xs text-neutral-600 whitespace-nowrap">${esc(a.at)}</td>
                <td class="px-4 py-3 font-bold">${esc(a.actor)} <span class="text-[10px] px-1.5 py-0.5 rounded bg-neutral-200 ml-1">${esc(a.role)}</span></td>
                <td class="px-4 py-3"><span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#FFD6E8] border border-[#111]">${esc(a.action)}</span></td>
                <td class="px-4 py-3 font-mono text-xs font-bold text-[#6A38FF]">${esc(a.target)}</td>
                <td class="px-4 py-3 text-xs text-neutral-700">${esc(a.comment)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
  return renderAppShell('audit', content);
}

// CHARTS INITIALIZATION

