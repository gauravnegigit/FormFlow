function statusBadge(status) {
  const m = STATUS_META[status] || { label: status, bg: '#E5E7EB', text: '#111111' };
  return `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border-2 border-[#111]" style="background:${m.bg};color:${m.text};">${esc(m.label)}</span>`;
}

function renderDemoBanner() {
  const root = document.getElementById('demo-banner-root');
  if (!root) return;
  if (isLiveMode()) {
    root.innerHTML = '';
    return;
  }
  root.innerHTML = `
    <div class="sticky top-0 z-50 w-full bg-[#FFD166] border-b-2 border-[#111] px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold text-[#111]">
      <div class="flex items-center gap-2 flex-wrap">
        <span class="px-2 py-0.5 rounded-full bg-[#111] text-[#D7F542] text-[10px] uppercase tracking-wider font-bold">Sandbox</span>
        <span>SANDBOX DEMO MODE — Simulated Preview (Changes are not saved to database)</span>
        <span class="hidden md:inline text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/80 border border-[#111]">Admin & Super Admin Showcase Only</span>
      </div>
      <div class="flex items-center gap-2">
        <button data-nav="#/help" class="px-2.5 py-1 rounded-full bg-white border-2 border-[#111] text-xs font-bold hover:bg-[#8FE3FF] transition-colors">? Guide</button>
        <button id="exit-demo-banner-btn" class="px-3 py-1 rounded-full bg-[#111] text-[#D7F542] border-2 border-[#111] text-xs font-bold hover:bg-[#FF4FA3] hover:text-white transition-colors">Exit Demo</button>
      </div>
    </div>
  `;
}

function renderRoleDock() {
  const dock = document.getElementById('role-dock');
  if (!dock) return;
  if (isLiveMode()) {
    const hostLabel = window.FLUXIA_API ? window.FLUXIA_API.config.API_BASE_URL.replace(/^https?:\/\//, '') : 'localhost:8080';
    dock.innerHTML = `
      <div class="bg-white border-2 border-[#111] rounded-full px-3 py-1.5 flex items-center gap-2 flex-wrap" style="box-shadow: 4px 4px 0 #111;">
        <span class="w-2.5 h-2.5 rounded-full bg-[#D7F542] border border-[#111]"></span>
        <span class="text-xs font-bold">Live (${esc(hostLabel)})</span>
        <button data-nav="#/portal" class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#8FE3FF] border border-[#111] hover:bg-[#D7F542]">Portal</button>
        <button data-nav="#/help" class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white border border-[#111] hover:bg-[#D7F542]">?</button>
        ${state.user ? `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#111] text-[#D7F542]">${esc(state.user.role)}</span>` : `<button data-nav="#/auth" class="text-xs font-bold underline">Admin Sign In</button>`}
        <button id="enable-demo-mode-btn" class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FDF7F4] border border-[#111] hover:bg-[#FFD166]">Sandbox Demo</button>
      </div>
    `;
    return;
  }
  const current = state.user && state.user.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'ADMIN';
  const roles = [
    { key: 'ADMIN', label: 'Admin' },
    { key: 'SUPER_ADMIN', label: 'Super Admin' }
  ];
  dock.innerHTML = `
    <div class="bg-white border-2 border-[#111] rounded-full px-2.5 py-1.5 flex items-center gap-1 flex-wrap" style="box-shadow: 4px 4px 0 #111;">
      <span class="text-[11px] font-bold uppercase tracking-wider px-2 text-neutral-600 hidden sm:inline">Sandbox:</span>
      ${roles.map(r => `
        <button data-switch-role="${r.key}" class="px-2.5 py-1 rounded-full text-xs font-bold transition-all ${current === r.key ? 'bg-[#111] text-[#D7F542]' : 'hover:bg-[#FDF7F4] text-[#111]'}">
          ${r.label}
        </button>
      `).join('')}
      <button id="enable-live-mode-btn" class="ml-1 px-2.5 py-1 rounded-full text-xs font-bold bg-[#D7F542] border border-[#111] hover:bg-[#FF4FA3] hover:text-white">Exit Demo</button>
    </div>
  `;
}

function renderFloatingLandingNav() {
  const live = isLiveMode();
  const homeHash = isSuperAdmin() ? '#/platform' : (isAdmin() ? '#/admin' : (isReviewer() ? '#/submissions' : '#/home'));
  return `
    <header class="sticky top-4 z-30 px-4">
      <div class="w-full px-2 sm:px-4 lg:px-8 flex items-center justify-between gap-3">
        <button data-nav="#/" class="bg-[#111] text-white px-4 py-2.5 rounded-full border-2 border-[#111] font-display font-bold text-lg tracking-tight flex items-center gap-1.5 hover:scale-105 transition-transform" style="box-shadow: 3px 3px 0 #FF4FA3;">
          <span>fluxia</span><span class="w-2.5 h-2.5 rounded-full bg-[#D7F542] inline-block"></span>
        </button>

        <nav class="hidden md:flex items-center gap-1 bg-white border-2 border-[#111] rounded-full px-2 py-1.5" style="box-shadow: 4px 4px 0 #111;">
          <a href="#features-section" data-scroll="features-section" class="px-3.5 py-1.5 rounded-full text-sm font-semibold hover:bg-[#FDF7F4] transition-colors">Features</a>
          <a href="#templates-section" data-scroll="templates-section" class="px-3.5 py-1.5 rounded-full text-sm font-semibold hover:bg-[#FDF7F4] transition-colors">Templates</a>
          ${live ? `
            <button data-nav="#/portal" class="px-3.5 py-1.5 rounded-full text-sm font-semibold hover:bg-[#8FE3FF]/40 transition-colors">Applicant Portal</button>
            <button data-nav="#/track" class="px-3.5 py-1.5 rounded-full text-sm font-semibold hover:bg-[#FDF7F4] transition-colors">Track ID</button>
          ` : `
            <span class="px-3 py-1 rounded-full text-xs font-bold bg-[#FFD166] border border-[#111]">Admin Showcase</span>
          `}
          <button data-nav="#/help" class="px-3 py-1.5 rounded-full text-sm font-semibold hover:bg-[#D7F542]/60 transition-colors">Help ?</button>
          ${state.user
            ? `<button data-nav="${homeHash}" class="ml-1 bg-[#FF4FA3] text-white px-4 py-1.5 rounded-full border-2 border-[#111] text-sm font-bold flex items-center gap-2 hover:bg-[#ff3696] transition-colors">
                <span>Open App</span>
                <span class="w-5 h-5 rounded-full bg-[#111] text-[#D7F542] flex items-center justify-center"><i data-lucide="arrow-up-right" class="w-3.5 h-3.5"></i></span>
              </button>`
            : `<button data-nav="#/auth" class="px-3.5 py-1.5 rounded-full text-sm font-semibold hover:bg-[#FDF7F4] transition-colors">Admin Sign In</button>
              <button data-nav="#/auth" class="ml-1 bg-[#FF4FA3] text-white px-4 py-1.5 rounded-full border-2 border-[#111] text-sm font-bold flex items-center gap-2 hover:bg-[#ff3696] transition-colors">
                <span>Get Started</span>
                <span class="w-5 h-5 rounded-full bg-[#111] text-[#D7F542] flex items-center justify-center"><i data-lucide="arrow-up-right" class="w-3.5 h-3.5"></i></span>
              </button>`
          }
        </nav>

        <button id="mobile-nav-toggle" class="md:hidden bg-white border-2 border-[#111] rounded-full p-2.5" style="box-shadow: 3px 3px 0 #111;" aria-label="Menu">
          <i data-lucide="${state.mobileNavOpen ? 'x' : 'menu'}" class="w-5 h-5"></i>
        </button>
      </div>

      ${state.mobileNavOpen ? `
        <div class="md:hidden mt-3 w-full bg-white border-2 border-[#111] rounded-3xl p-4 flex flex-col gap-2 page-enter" style="box-shadow: 5px 5px 0 #111;">
          <button data-scroll="features-section" class="text-left px-4 py-2.5 rounded-xl font-semibold hover:bg-[#FDF7F4]">Features</button>
          <button data-scroll="templates-section" class="text-left px-4 py-2.5 rounded-xl font-semibold hover:bg-[#FDF7F4]">Templates</button>
          ${live ? `
            <button data-nav="#/portal" class="text-left px-4 py-2.5 rounded-xl font-semibold hover:bg-[#8FE3FF]/40">Applicant Portal</button>
            <button data-nav="#/track" class="text-left px-4 py-2.5 rounded-xl font-semibold hover:bg-[#FDF7F4]">Track Submission</button>
          ` : ''}
          <button data-nav="#/help" class="text-left px-4 py-2.5 rounded-xl font-semibold hover:bg-[#D7F542]/40">Help & Usage Guide</button>
          <button data-nav="${state.user ? homeHash : '#/auth'}" class="mt-1 bg-[#FF4FA3] text-white px-4 py-2.5 rounded-xl border-2 border-[#111] font-bold text-center">
            ${state.user ? 'Open Dashboard' : 'Admin Sign In / Sign Up'}
          </button>
        </div>
      ` : ''}
    </header>
  `;
}

function renderAppShell(activeKey, innerHtml) {
  if (!state.user) {
    if (isLiveMode()) {
      return renderAuthPage();
    }
    state.user = state.users.find(u => u.role === 'ADMIN') || state.users[0];
  }
  const live = isLiveMode();
  const admin = isAdmin();
  const superAdmin = isSuperAdmin();
  const reviewer = isReviewer();
  const firstFormId = state.forms[0]?.id || '';
  const firstPublished = state.forms.find(f => f.status === 'PUBLISHED');
  let navItems;
  if (superAdmin) {
    navItems = [
      { key: 'platform', label: 'Organizations', icon: 'building-2', route: '#/platform' },
      ...(live ? [{ key: 'portal', label: 'Applicant Portal', icon: 'compass', route: '#/portal' }] : []),
      { key: 'help', label: 'Help & Guide', icon: 'help-circle', route: '#/help' }
    ];
  } else if (admin) {
    navItems = [
      { key: 'admin', label: 'Dashboard', icon: 'layout-dashboard', route: '#/admin' },
      { key: 'home', label: 'All Forms', icon: 'file-text', route: '#/home' },
      { key: 'submissions', label: 'Submissions', icon: 'inbox', route: '#/submissions', badge: state.submissions.filter(s => s.status === 'PENDING').length },
      ...(firstFormId ? [{ key: 'workflow', label: 'Workflows', icon: 'git-branch', route: `#/forms/${firstFormId}/workflow` }] : []),
      { key: 'users', label: 'Reviewers', icon: 'users', route: '#/admin/users' },
      { key: 'reports', label: 'AI Reports', icon: 'bar-chart-3', route: '#/admin/reports' },
      { key: 'help', label: 'Help & Guide', icon: 'help-circle', route: '#/help' }
    ];
  } else if (reviewer) {
    navItems = [
      { key: 'submissions', label: 'Review Queue', icon: 'inbox', route: '#/submissions', badge: state.submissions.filter(s => s.status === 'PENDING').length },
      ...(live ? [{ key: 'track', label: 'Track by Token', icon: 'search', route: '#/track' }] : []),
      { key: 'help', label: 'Help & Guide', icon: 'help-circle', route: '#/help' }
    ];
  } else {
    navItems = [
      { key: 'home', label: 'Home & Forms', icon: 'home', route: '#/home' },
      { key: 'submissions', label: 'Submissions', icon: 'inbox', route: '#/submissions' },
      ...(live ? [{ key: 'portal', label: 'Applicant Portal', icon: 'compass', route: '#/portal' }] : []),
      { key: 'help', label: 'Help & Guide', icon: 'help-circle', route: '#/help' }
    ];
  }

  const sidebarContent = `
    <div class="flex flex-col h-full justify-between p-4">
      <div>
        <button data-nav="#/" class="w-full bg-[#111] text-white px-4 py-3 rounded-2xl border-2 border-[#111] font-display font-bold text-xl flex items-center justify-between mb-6" style="box-shadow: 3px 3px 0 #FF4FA3;">
          <span>fluxia<span class="text-[#D7F542]">.</span></span>
          <span class="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#D7F542] text-[#111] font-bold">${esc(state.user.role)}</span>
        </button>

        <div class="space-y-1.5">
          ${navItems.map(item => `
            <button data-nav="${item.route}" class="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-semibold text-sm border-2 transition-all ${
              activeKey === item.key
                ? 'bg-[#D7F542] border-[#111] text-[#111]'
                : 'border-transparent hover:bg-white hover:border-[#111] text-neutral-700'
            }" ${activeKey === item.key ? 'style="box-shadow: 3px 3px 0 #111;"' : ''}>
              <span class="flex items-center gap-2.5">
                <i data-lucide="${item.icon}" class="w-4 h-4"></i>
                <span>${item.label}</span>
              </span>
              ${item.badge ? `<span class="px-2 py-0.5 text-xs font-bold rounded-full bg-[#FF4FA3] text-white border border-[#111]">${item.badge}</span>` : ''}
            </button>
          `).join('')}
        </div>
      </div>

      <div class="mt-6 pt-4 border-t-2 border-dashed border-[#111]/20">
        <div class="bg-[#FFD6E8] border-2 border-[#111] rounded-2xl p-3.5" style="box-shadow: 3px 3px 0 #111;">
          ${live ? `
            <div class="text-xs font-bold uppercase tracking-wider mb-1">Public Links & Guide</div>
            <p class="text-xs text-neutral-800 leading-relaxed mb-2.5">${firstPublished ? 'Test your live published form or open the Applicant Portal.' : 'Publish a form to unlock live #/f/:slug sharing links.'}</p>
            <button data-nav="${firstPublished ? `#/f/${esc(firstPublished.slug)}` : '#/portal'}" class="w-full bg-white border-2 border-[#111] rounded-xl py-1.5 text-xs font-bold hover:bg-[#D7F542] transition-colors">
              ${firstPublished ? 'Open Published Form →' : 'Open Applicant Portal →'}
            </button>
          ` : `
            <div class="text-xs font-bold uppercase tracking-wider mb-1">Sandbox Showcase</div>
            <p class="text-xs text-neutral-800 leading-relaxed mb-2.5">Public applicant submissions & token tracking are disabled in Sandbox Demo Mode.</p>
            <button id="sidebar-exit-demo-btn" class="w-full bg-[#111] text-[#D7F542] border-2 border-[#111] rounded-xl py-1.5 text-xs font-bold hover:bg-[#FF4FA3] hover:text-white transition-colors">
              Exit to Live Portal →
            </button>
          `}
        </div>
      </div>
    </div>
  `;

  return `
    <div class="min-h-screen flex bg-[#FDF7F4]">
      <!-- Desktop Sidebar -->
      <aside class="hidden lg:block w-64 shrink-0 border-r-2 border-[#111] bg-[#FAF1EC] sticky top-0 h-screen overflow-y-auto">
        ${sidebarContent}
      </aside>

      <!-- Mobile Sidebar Overlay -->
      ${state.mobileSidebarOpen ? `
        <div class="fixed inset-0 z-50 lg:hidden flex">
          <div class="w-72 bg-[#FAF1EC] border-r-2 border-[#111] h-full overflow-y-auto page-enter">
            ${sidebarContent}
          </div>
          <div id="close-mobile-sidebar" class="flex-1 bg-black/40"></div>
        </div>
      ` : ''}

      <!-- Main Column -->
      <div class="flex-1 flex flex-col min-w-0">
        <header class="sticky top-0 z-20 bg-[#FDF7F4]/95 backdrop-blur border-b-2 border-[#111] px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <button id="open-mobile-sidebar" class="lg:hidden bg-white border-2 border-[#111] rounded-xl p-2" style="box-shadow: 2px 2px 0 #111;">
              <i data-lucide="menu" class="w-5 h-5"></i>
            </button>
            <div class="text-sm font-semibold text-neutral-600 hidden sm:block">
              Workspace / <span class="text-[#111] font-bold capitalize">${esc(activeKey)}</span>
            </div>
          </div>

          <div class="flex items-center gap-2.5 relative">
            <button data-nav="#/help" title="Help & Usage Guide" class="bg-white border-2 border-[#111] rounded-full w-9 h-9 flex items-center justify-center text-sm font-display font-bold hover:bg-[#D7F542] transition-colors" style="box-shadow: 2px 2px 0 #111;">?</button>
            ${(admin || !live) ? `
              <button id="top-create-form-btn" class="neo-pill bg-[#FF4FA3] text-white px-4 py-2 text-sm font-bold flex items-center gap-1.5">
                <i data-lucide="plus" class="w-4 h-4"></i>
                <span>Create Form</span>
              </button>
            ` : ''}

            <button id="avatar-menu-btn" class="bg-white border-2 border-[#111] rounded-full pl-1.5 pr-3 py-1 flex items-center gap-2 font-semibold text-sm hover:bg-[#D7F542] transition-colors" style="box-shadow: 2.5px 2.5px 0 #111;">
              <span class="w-7 h-7 rounded-full bg-[#6A38FF] text-white border border-[#111] flex items-center justify-center text-xs font-bold">${esc(state.user.name.slice(0,2).toUpperCase())}</span>
              <span class="hidden sm:inline max-w-[110px] truncate">${esc(state.user.name.split(' ')[0])}</span>
              <i data-lucide="chevron-down" class="w-3.5 h-3.5"></i>
            </button>

            <div id="avatar-menu-dropdown" class="${state.avatarMenuOpen ? '' : 'hidden'} absolute right-0 top-12 w-56 bg-white border-2 border-[#111] rounded-2xl p-2 z-40" style="box-shadow: 5px 5px 0 #111;">
              <div class="px-3 py-2 border-b border-neutral-200 mb-1">
                <div class="font-bold text-sm truncate">${esc(state.user.name)}</div>
                <div class="text-xs text-neutral-500 truncate">${esc(state.user.email)}</div>
                <span class="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#D7F542] border border-[#111]">${esc(state.user.role)}</span>
              </div>
              <button data-nav="#/" class="w-full text-left px-3 py-2 rounded-xl text-sm font-medium hover:bg-[#FDF7F4] flex items-center gap-2">
                <i data-lucide="globe" class="w-4 h-4"></i> View Landing Page
              </button>
              ${live ? `
                <button data-nav="#/portal" class="w-full text-left px-3 py-2 rounded-xl text-sm font-medium hover:bg-[#FDF7F4] flex items-center gap-2">
                  <i data-lucide="compass" class="w-4 h-4"></i> Applicant Portal
                </button>
                <button data-nav="#/track" class="w-full text-left px-3 py-2 rounded-xl text-sm font-medium hover:bg-[#FDF7F4] flex items-center gap-2">
                  <i data-lucide="search" class="w-4 h-4"></i> Public Tracker
                </button>
              ` : ''}
              <button data-nav="#/help" class="w-full text-left px-3 py-2 rounded-xl text-sm font-medium hover:bg-[#FDF7F4] flex items-center gap-2">
                <i data-lucide="help-circle" class="w-4 h-4"></i> Help & Guide
              </button>
              <button id="sign-out-btn" class="w-full text-left px-3 py-2 rounded-xl text-sm font-bold text-[#FF4FA3] hover:bg-[#FFD6E8]/40 flex items-center gap-2">
                <i data-lucide="log-out" class="w-4 h-4"></i> Sign Out
              </button>
            </div>
          </div>
        </header>

        <main class="flex-1 p-4 sm:p-6 lg:p-8 pb-24 w-full ${state._animatePage ? 'page-enter' : ''}">
          ${innerHtml}
        </main>
      </div>
    </div>
  `;
}

// PAGE 1: LANDING PAGE (#/)


function renderDrawer() {
  const root = document.getElementById('drawer-root');
  if (!state.activeDrawerSubmissionId) {
    root.innerHTML = '';
    return;
  }
  const sub = state.submissions.find(s => s.id === state.activeDrawerSubmissionId);
  if (!sub) { root.innerHTML = ''; return; }

  const form = getFormById(sub.formId);
  const admin = isAdmin();
  const reviewer = isReviewer();
  const canDecide = isLiveMode() ? (reviewer && ['PENDING', 'IN_REVIEW'].includes(sub.status)) : admin;
  const reviewers = isLiveMode()
    ? state.users.filter(u => u.role === 'REVIEWER')
    : state.users.filter(u => u.role === 'ADMIN' || u.role === 'SUPER_ADMIN');
  const v = sub.verification;
  const assigneeLabel = sub.assigneeName || (sub.assigneeId ? getUserById(sub.assigneeId).name : 'Unassigned');

  root.innerHTML = `
    <div class="fixed inset-0 z-50 flex justify-end">
      <div id="close-drawer-backdrop" class="flex-1 bg-black/45"></div>
      <div class="w-full max-w-xl bg-[#FDF7F4] border-l-2 border-[#111] h-full overflow-y-auto p-6 drawer-enter flex flex-col gap-5">
        <div class="flex items-start justify-between gap-3 pb-4 border-b-2 border-[#111]">
          <div>
            <div class="flex items-center flex-wrap gap-2 mb-1">
              <span class="font-mono text-xs font-bold text-[#6A38FF]" title="${esc(sub.trackingToken)}">${esc(formatShortToken(sub.trackingToken))}</span>
              <button type="button" data-copy-text="${esc(sub.trackingToken)}" class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-[#111] hover:bg-[#D7F542]">Copy Full ID</button>
              ${statusBadge(sub.status)}
            </div>
            <h2 class="text-2xl font-bold">${esc(sub.formTitle || form?.title || 'Submission')}</h2>
            <p class="text-xs text-neutral-600 mt-0.5">Submitted by <strong>${esc(sub.submitterName)}</strong> (${esc(sub.submitterEmail)})</p>
          </div>
          <button id="close-drawer-btn" class="w-9 h-9 rounded-full bg-white border-2 border-[#111] flex items-center justify-center hover:bg-[#FF4FA3] hover:text-white">
            <i data-lucide="x" class="w-4 h-4"></i>
          </button>
        </div>

        <!-- Live AI Tools Bar for ADMIN & REVIEWER -->
        ${(admin || reviewer) && isLiveMode() ? `
          <div class="neo-card bg-[#111] text-white p-4 space-y-3">
            <div class="text-xs font-bold uppercase tracking-wider text-[#D7F542]">AI Review Assistants</div>
            <div class="flex flex-wrap gap-2">
              <button id="drawer-ai-dup-btn" data-sub-id="${sub.id}" class="neo-btn-sm bg-[#FFD166] text-[#111] px-3 py-1.5 text-xs font-bold">Check Duplicates</button>
              ${admin ? `<button id="drawer-ai-route-btn" data-sub-id="${sub.id}" class="neo-btn-sm bg-[#8FE3FF] text-[#111] px-3 py-1.5 text-xs font-bold">AI Route Suggest</button>` : ''}
            </div>
          </div>
        ` : ''}

        <!-- Duplicate Alert Banner -->
        ${sub.duplicates && sub.duplicates.length ? `
          <div class="neo-card bg-[#FFD166] p-4">
            <div class="flex items-center gap-2 font-bold text-sm mb-1">
              <i data-lucide="copy-check" class="w-4 h-4"></i> AI Duplicate Detection Alert
            </div>
            ${sub.duplicates.map(d => `
              <div class="text-xs font-semibold">Matches <strong>${esc(formatDuplicateMatchLabel(d))}</strong> (${Math.round((d.score || 0) * 100)}% similarity): ${esc((d.reasons || []).map(r => formatDuplicateReason(r, form)).join(', '))}</div>
            `).join('')}
          </div>
        ` : ''}

        <!-- AI Document Verification Panel -->
        ${v ? `
          <div class="neo-card bg-white p-4">
            <div class="flex items-center justify-between mb-2">
              <div class="font-bold text-sm flex items-center gap-1.5">
                <i data-lucide="scan-text" class="w-4 h-4 text-[#6A38FF]"></i> AI Document Verification
              </div>
              <span class="text-xs font-bold px-2.5 py-0.5 rounded-full border border-[#111] ${v.confidence >= 0.8 ? 'bg-[#D7F542]' : 'bg-[#FF4FA3] text-white'}">
                Confidence ${Math.round(v.confidence * 100)}%
              </span>
            </div>
            <div class="w-full h-2.5 bg-neutral-200 rounded-full border border-[#111] overflow-hidden mb-3">
              <div class="h-full" style="width:${Math.round(v.confidence * 100)}%;background:${v.confidence >= 0.8 ? '#D7F542' : '#FF4FA3'};"></div>
            </div>
            <p class="text-xs text-neutral-700 mb-3">${esc(v.summary)}</p>

            ${(v.mismatched || []).length ? `
              <div class="space-y-1.5 mb-2.5">
                ${v.mismatched.map(m => `
                  <div class="text-xs p-2.5 rounded-xl bg-[#FFD6E8] border border-[#111]">
                    <span class="font-bold">Mismatch on ${esc(m.field)}:</span> Form says <code>${esc(m.form_value || m.formValue)}</code>, Document says <code>${esc(m.document_value || m.documentValue)}</code>
                  </div>
                `).join('')}
              </div>
            ` : ''}

            <div class="flex flex-wrap gap-1.5">
              ${(v.matched || []).map(f => `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#D7F542] border border-[#111]">✓ ${esc(f)}</span>`).join('')}
            </div>
          </div>
        ` : ''}

        <!-- Attached Uploaded Files -->
        ${(sub.files && sub.files.length) ? `
          <div class="neo-card bg-white p-4">
            <div class="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-3">Uploaded Documents (${sub.files.length})</div>
            <div class="space-y-2">
              ${sub.files.map(f => {
                const rawKey = f.fieldId || 'document';
                const cleanKey = rawKey.replace(/_\d{3,}$/, '');
                const fieldLabel = (form?.fields || []).find(fld => fld.id === rawKey)?.label
                  || (cleanKey === 'file' ? 'Document Upload' : cleanKey.replace(/_/g, ' '));
                return `
                <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FDF7F4] border-2 border-[#111]">
                  <div class="min-w-0">
                    <div class="font-bold text-xs truncate">${esc(f.fileName)}</div>
                    <div class="text-[10px] font-mono text-neutral-500">${esc(fieldLabel)} · ${Math.max(1, Math.round((f.fileSize || 0) / 1024))} KB</div>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" data-download-file="${esc(f.id)}" data-filename="${esc(f.fileName)}" class="neo-btn-sm bg-white px-2.5 py-1 text-[11px] font-bold">View</button>
                    ${(admin || reviewer) && isLiveMode() ? `<button type="button" data-verify-attached-file="${esc(f.id)}" data-doc-type="${esc(fieldLabel)}" data-sub-id="${esc(sub.id)}" class="neo-btn-sm bg-[#D7F542] px-2.5 py-1 text-[11px] font-bold">Verify OCR</button>` : ''}
                  </div>
                </div>`;
              }).join('')}
            </div>
          </div>
        ` : ''}

        <!-- Answers -->
        <div class="neo-card bg-white p-4">
          <div class="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-3">Submitted Answers</div>
          <div class="divide-y divide-neutral-200">
            ${Object.entries(sub.answers || {}).map(([k, val]) => {
              const cleanKey = k.replace(/_\d{3,}$/, '');
              const fieldLabel = (form?.fields || []).find(fld => fld.id === k)?.label || cleanKey.replace(/_/g, ' ');
              return `
              <div class="py-2 flex justify-between gap-4 text-sm">
                <span class="text-neutral-600 font-medium">${esc(fieldLabel)}</span>
                <span class="font-bold text-right break-all">${esc(Array.isArray(val) ? val.join(', ') : val)}</span>
              </div>`;
            }).join('')}
          </div>
        </div>

        <!-- Admin Manual Reviewer Assignment -->
        ${admin && isLiveMode() && !sub.workflowTaskId ? (
          sub.workflowHistory ? `
            <div class="neo-card bg-[#D7F542]/30 p-4">
              <div class="flex items-center justify-between">
                <div class="font-bold text-sm">Workflow-Managed Assignment</div>
                <span class="text-xs font-bold px-2 py-0.5 rounded-full border border-[#111] bg-[#D7F542]">Auto-Routed</span>
              </div>
              <p class="text-xs text-neutral-700 mt-1">Current Reviewer: <strong>${esc(assigneeLabel)}</strong> (assigned automatically by workflow v${esc(sub.workflowHistory.workflowVersionNumber || 1)}).</p>
            </div>
          ` : `
          <div class="neo-card bg-white p-4">
            <div class="flex items-center justify-between mb-2">
              <div class="font-bold text-sm">Assign Reviewer</div>
              <span class="text-xs text-neutral-500">Current: <strong>${esc(assigneeLabel)}</strong></span>
            </div>
            ${sub.aiRouting ? `
              <div class="text-xs p-2.5 rounded-xl bg-[#8FE3FF]/40 border border-[#111] mb-3">
                <strong>AI Routing Suggestion (${esc(sub.aiRouting.priority || 'normal')}):</strong> ${esc(sub.aiRouting.reason)}
              </div>
            ` : ''}
            ${reviewers.length ? `
              <div class="flex gap-2">
                <select id="drawer-assign-select" class="neo-input flex-1 px-3 py-2 text-xs font-bold">
                  ${reviewers.map(r => `<option value="${r.id}" ${(sub.aiRouting?.recommendedAssigneeId || sub.assigneeId) === r.id ? 'selected' : ''}>${esc(r.name)} (${esc(r.email)})</option>`).join('')}
                </select>
                <button id="drawer-assign-btn" data-sub-id="${sub.id}" class="neo-btn-sm bg-[#D7F542] px-4 py-2 text-xs font-bold">Assign</button>
              </div>
            ` : `<p class="text-xs text-neutral-500">No reviewers available — add a reviewer in the Reviewers tab.</p>`}
          </div>
        `
        ) : ''}

        <!-- Reviewer Decision Box -->
        ${canDecide ? `
          <div class="neo-card bg-white p-4">
            <div class="flex items-center justify-between mb-2">
              <div class="font-bold text-sm">Reviewer Decision</div>
              <span class="text-xs text-neutral-500">Assigned: <strong>${esc(assigneeLabel)}</strong></span>
            </div>

            <label class="block text-xs font-bold mb-1">Rejection Reason / Reviewer Note</label>
            <textarea id="drawer-comment" rows="2" class="neo-input w-full p-2.5 text-sm mb-3" placeholder="Required when rejecting (saved as rejectionReason)..."></textarea>

            <div class="flex flex-wrap gap-2">
              <button data-review-action="APPROVED" data-sub-id="${sub.id}" class="neo-btn-sm flex-1 bg-[#D7F542] py-2.5 text-xs font-bold">✓ Approve</button>
              <button data-review-action="REJECTED" data-sub-id="${sub.id}" class="neo-btn-sm flex-1 bg-[#FF4FA3] text-white py-2.5 text-xs font-bold">✕ Reject</button>
            </div>
          </div>
        ` : ''}

        <!-- History Timeline -->
        <div class="neo-card bg-white p-4">
          <div class="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-3">Submission History</div>
          <div class="space-y-3">
            ${(sub.workflowHistory?.logs?.length ? sub.workflowHistory.logs.map(l => ({
              at: (l.createdAt || '').replace('T', ' ').slice(0, 16),
              actor: l.actorName || 'Workflow Engine',
              action: l.eventType,
              comment: l.details || `${l.fromNodeId || ''} -> ${l.toNodeId || ''}`
            })) : (sub.history || [])).map(h => `
              <div class="border-l-2 border-[#111] pl-3 text-xs">
                <div class="flex justify-between font-bold">
                  <span>${esc(h.actor)} · <span class="text-[#6A38FF]">${esc(h.action)}</span></span>
                  <span class="text-neutral-500">${esc(h.at)}</span>
                </div>
                <p class="text-neutral-600 mt-0.5">${esc(h.comment)}</p>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

// PAGE 8: PUBLIC FORM & CONFIRMATION (#/f/:slug)

function formatFieldLimitHint(field) {
  const v = field?.validation || {};
  const parts = [];
  if (v.minLength !== undefined && v.minLength !== '') parts.push(`Min ${v.minLength} chars`);
  if (v.maxLength !== undefined && v.maxLength !== '') parts.push(`Max ${v.maxLength} chars`);
  if (v.minWords !== undefined && v.minWords !== '') parts.push(`Min ${v.minWords} words`);
  if (v.maxWords !== undefined && v.maxWords !== '') parts.push(`Max ${v.maxWords} words`);
  if (v.min !== undefined && v.min !== '' && v.max !== undefined && v.max !== '') parts.push(`Range: ${v.min} to ${v.max}`);
  else if (v.min !== undefined && v.min !== '') parts.push(`Min: ${v.min}`);
  else if (v.max !== undefined && v.max !== '') parts.push(`Max: ${v.max}`);
  if (v.integerOnly) parts.push('Whole numbers only');
  if (v.minDate || v.maxDate) parts.push(`Date: ${v.minDate || '...'} to ${v.maxDate || '...'}`);
  if (v.patternHint) parts.push(v.patternHint);
  return parts.join(' · ');
}

function validatePublicFieldValue(field, raw) {
  const v = field?.validation || {};
  const label = field.label || field.id;
  const fType = (field.type || 'text').toLowerCase();

  if (fType === 'checkbox' && (!field.options || field.options.length === 0)) {
    if (field.required && raw !== true) return `${label} must be checked.`;
    return null;
  }
  if (fType === 'multiselect' || fType === 'checkbox') {
    const arr = Array.isArray(raw) ? raw : [];
    if (field.required && arr.length === 0) return `Select at least one option for ${label}.`;
    return null;
  }

  const str = (raw === undefined || raw === null) ? '' : String(raw).trim();
  if (!str) {
    return field.required ? `${label} is required.` : null;
  }

  if (fType === 'email') {
    if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(str)) {
      return `Enter a valid email address for ${label}.`;
    }
  } else if (fType === 'phone') {
    const digits = str.replace(/[^0-9]/g, '');
    if (!/^[+]?[0-9\s\-().]+$/.test(str) || digits.length < 7 || digits.length > 15) {
      return `Enter a valid phone number (7–15 digits) for ${label}.`;
    }
  } else if (fType === 'url') {
    try {
      const u = new URL(str);
      if (!['http:', 'https:'].includes(u.protocol)) throw new Error('protocol');
    } catch (_e) {
      return `Enter a valid http(s) URL for ${label}.`;
    }
  } else if (fType === 'number') {
    const num = Number(str);
    if (!Number.isFinite(num)) return `${label} must be a valid number.`;
    if (v.integerOnly && !Number.isInteger(num)) return `${label} must be a whole number.`;
    if (v.min !== undefined && v.min !== '' && num < Number(v.min)) return `${label} must be at least ${v.min}.`;
    if (v.max !== undefined && v.max !== '' && num > Number(v.max)) return `${label} must be at most ${v.max}.`;
  } else if (fType === 'date' || fType === 'datetime') {
    const datePart = str.slice(0, 10);
    const m = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return `Enter a valid date for ${label}.`;
    const yr = Number(m[1]);
    if (yr < 1900 || yr > 2100) return `${label} year must be between 1900 and 2100.`;
    if (v.minDate && datePart < v.minDate) return `${label} cannot be before ${v.minDate}.`;
    if (v.maxDate && datePart > v.maxDate) return `${label} cannot be after ${v.maxDate}.`;
  }

  if (['text', 'textarea', 'email', 'phone', 'url'].includes(fType)) {
    if (v.minLength !== undefined && v.minLength !== '' && str.length < Number(v.minLength)) {
      return `${label} must be at least ${v.minLength} characters (currently ${str.length}).`;
    }
    if (v.maxLength !== undefined && v.maxLength !== '' && str.length > Number(v.maxLength)) {
      return `${label} must be at most ${v.maxLength} characters (currently ${str.length}).`;
    }
    const words = str.split(/\s+/).filter(Boolean).length;
    if (v.minWords !== undefined && v.minWords !== '' && words < Number(v.minWords)) {
      return `${label} must have at least ${v.minWords} word(s) (currently ${words}).`;
    }
    if (v.maxWords !== undefined && v.maxWords !== '' && words > Number(v.maxWords)) {
      return `${label} must have at most ${v.maxWords} word(s) (currently ${words}).`;
    }
    if (v.pattern) {
      try {
        const re = new RegExp(v.pattern);
        if (!re.test(str)) {
          return v.patternHint || `${label} format is invalid.`;
        }
      } catch (_e) {}
    }
  }

  return null;
}

