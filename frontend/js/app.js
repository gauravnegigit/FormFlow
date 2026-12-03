function render() {
  const parsed = parseRoute(state.route);
  const app = document.getElementById('app');
  const sameRoute = state._lastRenderedRoute === state.route;
  const prevScrollY = sameRoute ? window.scrollY : 0;
  state._animatePage = !sameRoute;
  state._lastRenderedRoute = state.route;

  if (isLiveMode()) {
    const protectedPages = ['home', 'admin', 'builder', 'workflow', 'submissions', 'reports', 'users', 'platform'];
    if (protectedPages.includes(parsed.page) && !state.user) {
      state.pendingRoute = state.route;
      if (state.inviteTokenParam) state.authMode = 'register';
      state.route = '#/auth';
      app.innerHTML = renderAuthPage();
      renderDemoBanner();
      renderDrawer();
      renderRoleDock();
      if (typeof lucide !== 'undefined') lucide.createIcons();
      bindEvents();
      return;
    }
    if (parsed.page === 'platform' && !isSuperAdmin()) {
      showToast('Platform console requires SUPER_ADMIN role.', 'pink');
      state.route = isAdmin() ? '#/admin' : '#/home';
      return render();
    }
    if (['admin', 'builder', 'workflow', 'reports', 'users'].includes(parsed.page) && !isAdmin()) {
      showToast('This page requires ADMIN role.', 'pink');
      state.route = isReviewer() ? '#/submissions' : '#/platform';
      return render();
    }
    if (parsed.page === 'workflow' && parsed.formId) {
      loadWorkflowForForm(parsed.formId);
    }
  } else {
    // Strictly restrict Sandbox Demo Mode to ADMIN & SUPER_ADMIN showcase views
    const adminDemoPages = ['home', 'admin', 'builder', 'workflow', 'submissions', 'reports', 'users'];
    if (parsed.page === 'platform') {
      if (!state.user || state.user.role !== 'SUPER_ADMIN') {
        state.user = state.users.find(u => u.role === 'SUPER_ADMIN') || state.users[0];
      }
    } else if (adminDemoPages.includes(parsed.page)) {
      if (!state.user || (state.user.role !== 'ADMIN' && state.user.role !== 'SUPER_ADMIN')) {
        state.user = state.users.find(u => u.role === 'ADMIN') || state.users[0];
      }
    }
  }

  if (parsed.page === 'landing') app.innerHTML = renderLandingPage();
  else if (parsed.page === 'auth') app.innerHTML = renderAuthPage();
  else if (parsed.page === 'portal') app.innerHTML = renderApplicantPortalPage();
  else if (parsed.page === 'help') app.innerHTML = renderHelpPage();
  else if (parsed.page === 'platform') app.innerHTML = renderPlatformPage();
  else if (parsed.page === 'home') app.innerHTML = renderHomePage();
  else if (parsed.page === 'admin') app.innerHTML = renderAdminDashboard();
  else if (parsed.page === 'builder') app.innerHTML = renderFormBuilder(parsed.formId);
  else if (parsed.page === 'workflow') app.innerHTML = renderWorkflowPage(parsed.formId);
  else if (parsed.page === 'submissions') app.innerHTML = renderSubmissionsPage(parsed.formId);
  else if (parsed.page === 'publicForm') app.innerHTML = renderPublicFormPage(parsed.slug);
  else if (parsed.page === 'track') app.innerHTML = renderTrackPage(parsed.token);
  else if (parsed.page === 'reports') app.innerHTML = renderReportsPage();
  else if (parsed.page === 'users') app.innerHTML = renderUsersPage();

  renderDemoBanner();
  renderDrawer();
  renderRoleDock();
  if (typeof lucide !== 'undefined') lucide.createIcons();
  if (parsed.page === 'reports') mountCharts();
  const fc = document.getElementById('flow-canvas');
  if (fc) requestAnimationFrame(() => refreshFlowEdgesDom(fc.dataset.formId));
  bindEvents();
  if (sameRoute) window.scrollTo(0, prevScrollY);
}

function bindEvents() {
  // Navigation buttons
  document.querySelectorAll('[data-nav]').forEach(el => {
    el.addEventListener('click', () => {
      state.publicSubmittedToken = null;
      navigate(el.dataset.nav);
    });
  });

  // Scroll links on landing
  document.querySelectorAll('[data-scroll]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const target = document.getElementById(el.dataset.scroll);
      if (target) target.scrollIntoView({ behavior: 'smooth' });
      state.mobileNavOpen = false;
    });
  });

  // Role / Mode switcher & Sandbox Isolation exits
  document.querySelectorAll('[data-switch-role]').forEach(el => {
    el.addEventListener('click', () => switchDemoRole(el.dataset.switchRole));
  });

  const enableDemoBtn = document.getElementById('enable-demo-mode-btn');
  if (enableDemoBtn) enableDemoBtn.addEventListener('click', () => {
    if (window.FLUXIA_API) {
      window.FLUXIA_API.clearSession();
      window.FLUXIA_API.setMockMode(true);
    }
    resetWorkspaceState(true);
    state.user = state.users.find(u => u.role === 'ADMIN') || state.users[0];
    showToast('Entered Sandbox Demo Mode — changes are not saved to database.', 'cyan');
    navigate('#/admin');
  });

  ['enable-live-mode-btn', 'exit-demo-banner-btn', 'sidebar-exit-demo-btn', 'help-exit-demo-btn'].forEach(btnId => {
    const el = document.getElementById(btnId);
    if (el) el.addEventListener('click', () => exitDemoMode('#/'));
  });
  ['portal-exit-demo-btn', 'pub-exit-demo-btn', 'track-exit-demo-btn'].forEach(btnId => {
    const el = document.getElementById(btnId);
    if (el) el.addEventListener('click', () => exitDemoMode('#/portal'));
  });

  // Help Page Events
  document.querySelectorAll('[data-help-tab]').forEach(btn => {
    btn.addEventListener('click', () => { state.helpTab = btn.dataset.helpTab; render(); });
  });
  document.querySelectorAll('[data-help-faq]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.helpFaq);
      state.helpFaqOpen = state.helpFaqOpen === idx ? null : idx;
      render();
    });
  });

  // Applicant Portal Events
  const portalSlugForm = document.getElementById('portal-open-slug-form');
  if (portalSlugForm) portalSlugForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = (document.getElementById('portal-slug-input')?.value || '').trim();
    if (!raw) return;
    const cleaned = raw.replace(/^.*#?\/f\//i, '').replace(/^\/+/, '').trim();
    if (!cleaned) {
      showToast('Enter a valid form slug or #/f/:slug URL', 'pink');
      return;
    }
    navigate('#/f/' + encodeURIComponent(cleaned));
  });

  const portalTrackForm = document.getElementById('portal-track-form');
  if (portalTrackForm) portalTrackForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const tok = (document.getElementById('portal-track-input')?.value || '').trim();
    if (!tok) return;
    navigate('#/track/' + encodeURIComponent(tok));
  });

  // Mobile nav & sidebar
  const mobNav = document.getElementById('mobile-nav-toggle');
  if (mobNav) mobNav.addEventListener('click', () => { state.mobileNavOpen = !state.mobileNavOpen; render(); });

  const openMobSide = document.getElementById('open-mobile-sidebar');
  if (openMobSide) openMobSide.addEventListener('click', () => { state.mobileSidebarOpen = true; render(); });

  const closeMobSide = document.getElementById('close-mobile-sidebar');
  if (closeMobSide) closeMobSide.addEventListener('click', () => { state.mobileSidebarOpen = false; render(); });

  const avatarBtn = document.getElementById('avatar-menu-btn');
  const avatarDropdown = document.getElementById('avatar-menu-dropdown');
  if (avatarBtn && avatarDropdown) {
    avatarBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.avatarMenuOpen = !state.avatarMenuOpen;
      avatarDropdown.classList.toggle('hidden', !state.avatarMenuOpen);
    });
  }

  const signOutBtn = document.getElementById('sign-out-btn');
  if (signOutBtn) signOutBtn.addEventListener('click', signOut);

  const topCreate = document.getElementById('top-create-form-btn');
  if (topCreate) topCreate.addEventListener('click', async () => {
    if (isLiveMode()) {
      if (!isAdmin()) {
        showToast('Only ADMIN users can create forms.', 'pink');
        return;
      }
      try {
        const created = await FLUXIA_API.createForm({
          title: 'Untitled Form',
          description: 'Describe what this form collects.',
          schema: {
            fields: [{ id: 'full_name', label: 'Full Name', type: 'text', required: true }]
          }
        });
        const norm = normalizeBackendForm(created);
        state.forms.unshift(norm);
        state.selectedFieldId = norm.fields[0]?.id || null;
        showToast('Created draft form in backend!', 'lime');
        navigate(`#/forms/${norm.id}/edit`);
      } catch (err) {
        showToast(err.message || 'Failed to create form', 'pink');
      }
      return;
    }

    const newId = 'form-' + (Math.floor(Math.random() * 900) + 200);
    state.forms.unshift({
      id: newId,
      title: 'Untitled Form',
      slug: 'untitled-form-' + (Math.floor(Math.random() * 90) + 10),
      description: 'Describe what this form collects.',
      status: 'DRAFT',
      ownerId: state.user.id,
      updatedAt: nowStamp().slice(0, 10),
      fields: [{ id: 'full_name', label: 'Full Name', type: 'text', placeholder: 'Enter name', required: true, options: [], condition: null }],
      workflow: { rules: [], stages: [{ id: 'st-' + Date.now(), name: 'Initial Review', assigneeId: 'u-2', notify: true }] }
    });
    showToast('Created new draft form', 'lime');
    navigate(`#/forms/${newId}/edit`);
  });

  
  // Movable hero stickers
  document.querySelectorAll('[data-movable-sticker]').forEach(el => {
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const key = el.dataset.movableSticker;
      const pos = state.stickers[key];
      if (!pos) return;
      e.preventDefault();
      el.classList.add('sticker-dragging');
      const startX = e.clientX;
      const startY = e.clientY;
      const origDx = pos.dx;
      const origDy = pos.dy;

      const onMove = (ev) => {
        pos.dx = origDx + (ev.clientX - startX);
        pos.dy = origDy + (ev.clientY - startY);
        el.style.transform = `translate(${pos.dx}px, ${pos.dy}px)`;
      };

      const onUp = () => {
        el.classList.remove('sticker-dragging');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  });

  // Landing Hero AI Prompt
  document.querySelectorAll('[data-fill-hero]').forEach(btn => {
    btn.addEventListener('click', () => {
      const ta = document.getElementById('hero-ai-prompt');
      if (ta) ta.value = `Create a ${btn.dataset.fillHero} with required fields and verification upload`;
    });
  });

  const heroAiBtn = document.getElementById('hero-ai-submit');
  if (heroAiBtn) heroAiBtn.addEventListener('click', () => {
    const ta = document.getElementById('hero-ai-prompt');
    generateFormFromPrompt(ta ? ta.value : '');
  });

  document.querySelectorAll('[data-card-route]').forEach(c => {
    c.addEventListener('click', () => navigate(c.dataset.cardRoute));
  });

  document.querySelectorAll('[data-use-template]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const tpl = STARTER_TEMPLATES.find(t => t.id === btn.dataset.useTemplate);
      if (!tpl) return;
      if (isLiveMode()) {
        if (!state.user || !isAdmin()) {
          showToast('Sign in as ADMIN to clone a template into your workspace.', 'pink');
          navigate('#/auth');
          return;
        }
        try {
          const created = await FLUXIA_API.createForm({
            title: tpl.title,
            description: tpl.description,
            schema: { fields: normalizeFieldsForBackend(tpl.fields) }
          });
          const norm = normalizeBackendForm(created);
          state.forms.unshift(norm);
          showToast(`Created "${norm.title}" draft!`, 'lime');
          navigate(`#/forms/${norm.id}/edit`);
        } catch (err) {
          showToast(err.message || 'Failed to clone template', 'pink');
        }
        return;
      }
      if (!state.user) state.user = state.users[0];
      const newId = 'form-' + (Math.floor(Math.random() * 900) + 200);
      state.forms.unshift({
        id: newId,
        title: tpl.title,
        slug: tpl.slug + '-' + (Math.floor(Math.random() * 90) + 10),
        description: tpl.description,
        status: 'DRAFT',
        ownerId: state.user.id,
        updatedAt: nowStamp().slice(0, 10),
        fields: JSON.parse(JSON.stringify(tpl.fields)),
        workflow: { rules: [], stages: [{ id: 'st-' + Date.now(), name: 'Review', assigneeId: 'u-2', notify: true }] }
      });
      showToast(`Cloned "${tpl.title}" template!`, 'lime');
      navigate(`#/forms/${newId}/edit`);
    });
  });

  document.querySelectorAll('[data-faq]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.faq);
      state.activeFaq = state.activeFaq === idx ? -1 : idx;
      render();
    });
  });

  // Auth Page
  document.querySelectorAll('[data-auth-mode]').forEach(btn => {
    btn.addEventListener('click', () => { state.authMode = btn.dataset.authMode; render(); });
  });

  const authForm = document.getElementById('auth-form');
  if (authForm) authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('auth-email').value.trim();
    const password = document.getElementById('auth-password').value;

    if (isLiveMode()) {
      try {
        if (state.authMode === 'login') {
          const res = await FLUXIA_API.login(email, password);
          FLUXIA_API.setAuthToken(res.accessToken);
          const user = {
            id: res.userId,
            name: res.name,
            email: res.email,
            role: res.role,
            organizationId: res.organizationId,
            organizationName: res.organizationName
          };
          FLUXIA_API.setStoredUser(user);
          state.user = user;
          await syncBackendData();
          showToast(`Signed in as ${user.name} (${user.role})`, 'lime');
          let pendingPrompt = '';
          try { pendingPrompt = sessionStorage.getItem('fluxia_pending_ai_prompt') || ''; } catch (e) {}
          if (pendingPrompt && user.role === 'ADMIN') {
            try { sessionStorage.removeItem('fluxia_pending_ai_prompt'); } catch (e) {}
            state.pendingRoute = null;
            await generateFormFromPrompt(pendingPrompt);
            return;
          }
          const defaultRoute = user.role === 'SUPER_ADMIN'
            ? '#/platform'
            : (user.role === 'ADMIN' ? '#/admin' : (user.role === 'REVIEWER' ? '#/submissions' : '#/home'));
          const dest = state.pendingRoute || defaultRoute;
          state.pendingRoute = null;
          navigate(dest);
        } else {
          const name = document.getElementById('auth-name').value.trim();
          const inviteToken = document.getElementById('auth-invite-token').value.trim();
          await FLUXIA_API.register(name, email, password, inviteToken);
          state.authMode = 'login';
          state.inviteTokenParam = '';
          showToast(`Admin account created for ${name}! Please sign in.`, 'lime');
          render();
        }
      } catch (err) {
        showToast(err.message || 'Authentication failed', 'pink');
      }
      return;
    }

    if (state.authMode === 'login') {
      const found = state.users.find(u => u.email.toLowerCase() === email.toLowerCase()) || state.users[0];
      state.user = found;
      showToast(`Signed in as ${found.name} (${found.role})`, 'lime');
      const dest = state.pendingRoute || (isAdmin(found) ? '#/admin' : '#/home');
      state.pendingRoute = null;
      navigate(dest);
    } else {
      const name = document.getElementById('auth-name').value.trim() || 'New User';
      const newUser = { id: 'u-' + (Date.now() % 10000), name, email, role: 'USER', status: 'ACTIVE', openCases: 0, joined: nowStamp().slice(0, 10) };
      state.users.push(newUser);
      state.user = newUser;
      showToast(`Account created for ${name}!`, 'lime');
      navigate('#/home');
    }
  });

  // Platform Owner (SUPER_ADMIN) Events
  const createOrgForm = document.getElementById('create-org-form');
  if (createOrgForm) createOrgForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('org-name-input').value.trim();
    const description = document.getElementById('org-desc-input').value.trim();
    try {
      const org = await FLUXIA_API.createOrganization(name, description);
      state.organizations.unshift(org);
      showToast(`Created organization "${org.name}"!`, 'lime');
      render();
    } catch (err) {
      showToast(err.message || 'Failed to create organization', 'pink');
    }
  });

  document.querySelectorAll('[data-generate-invite]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const orgId = btn.dataset.generateInvite;
      const emailInput = document.getElementById(`inv-email-${orgId}`);
      const invitedEmail = emailInput ? emailInput.value.trim() : '';
      try {
        const inv = await FLUXIA_API.createAdminInvitation(orgId, invitedEmail || null, 48);
        state.lastGeneratedInvite = inv;
        showToast(inv.emailSent ? `Invite created & emailed to ${invitedEmail}!` : 'Single-use admin invitation generated!', 'lime');
        render();
      } catch (err) {
        showToast(err.message || 'Failed to generate invitation', 'pink');
      }
    });
  });

  document.querySelectorAll('[data-copy-text]').forEach(btn => {
    btn.addEventListener('click', () => copyText(btn.dataset.copyText));
  });

  const dismissInv = document.getElementById('dismiss-invite-banner');
  if (dismissInv) dismissInv.addEventListener('click', () => { state.lastGeneratedInvite = null; render(); });

  // Dashboard AI Prompt
  const dashAiBtn = document.getElementById('dash-ai-btn');
  if (dashAiBtn) dashAiBtn.addEventListener('click', () => {
    const inp = document.getElementById('dash-ai-prompt');
    generateFormFromPrompt(inp ? inp.value : '');
  });

  // Form Builder Events
  const builderTitle = document.getElementById('builder-title-input');
  if (builderTitle) builderTitle.addEventListener('input', (e) => {
    const f = getFormById(e.target.dataset.formId);
    if (f) f.title = e.target.value;
  });

  const builderDesc = document.getElementById('builder-desc-input');
  if (builderDesc) builderDesc.addEventListener('input', (e) => {
    const f = getFormById(e.target.dataset.formId);
    if (f) f.description = e.target.value;
  });

  const builderAiBtn = document.getElementById('builder-ai-add-btn');
  if (builderAiBtn) builderAiBtn.addEventListener('click', () => {
    const inp = document.getElementById('builder-ai-add-input');
    applyAiEditToForm(builderAiBtn.dataset.formId, inp ? inp.value : '');
  });
  const builderAiInp = document.getElementById('builder-ai-add-input');
  if (builderAiInp) builderAiInp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyAiEditToForm(builderAiBtn ? builderAiBtn.dataset.formId : '', builderAiInp.value);
    }
  });

  document.querySelectorAll('[data-delete-form]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.deleteForm;
      const f = getFormById(id);
      if (!f) return;
      if (isLiveMode() && !f.isUnsavedAiDraft) {
        try {
          await FLUXIA_API.deleteForm(f.id);
          addAudit('FORM_DELETED', f.slug, `Deleted draft "${f.title}"`);
        } catch (err) {
          showToast(err.message || 'Delete failed (only DRAFT forms can be deleted)', 'pink');
          return;
        }
      }
      state.forms = state.forms.filter(x => x.id !== id);
      showToast(f.isUnsavedAiDraft ? 'Discarded AI preview' : `Deleted "${f.title}"`, 'dark');
      if (state.route.includes(`/forms/${id}/`)) navigate('#/home');
      else render();
    });
  });

  document.querySelectorAll('[data-close-form]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const f = getFormById(btn.dataset.closeForm);
      if (!f) return;
      if (isLiveMode()) {
        try {
          const closed = await FLUXIA_API.closeForm(f.id);
          const norm = normalizeBackendForm(closed);
          const idx = state.forms.findIndex(x => x.id === norm.id);
          if (idx >= 0) state.forms[idx] = { ...norm, workflow: f.workflow };
          addAudit('FORM_CLOSED', f.slug, `Closed form "${f.title}"`);
          showToast(`Closed "${f.title}" — public submissions are now stopped.`, 'cyan');
          render();
        } catch (err) {
          showToast(err.message || 'Close form failed', 'pink');
        }
        return;
      }
      f.status = 'CLOSED';
      addAudit('FORM_CLOSED', f.slug, `Closed form "${f.title}"`);
      showToast(`Closed "${f.title}"`, 'cyan');
      render();
    });
  });

  const saveDraft = document.getElementById('save-draft-btn');
  if (saveDraft) saveDraft.addEventListener('click', async () => {
    const f = getFormById(saveDraft.dataset.formId);
    if (!f) return;
    const wasAiPreview = Boolean(f.isUnsavedAiDraft);
    if (isLiveMode()) {
      try {
        const payload = {
          title: f.title,
          description: f.description,
          schema: { fields: normalizeFieldsForBackend(f.fields) }
        };
        const saved = wasAiPreview
          ? await FLUXIA_API.createForm(payload)
          : await FLUXIA_API.updateForm(f.id, payload);
        const norm = normalizeBackendForm(saved);
        norm.isUnsavedAiDraft = false;
        const idx = state.forms.findIndex(x => x.id === f.id);
        if (idx >= 0) state.forms[idx] = { ...norm, workflow: f.workflow };
        addAudit(wasAiPreview ? 'AI_FORM_SAVED' : 'FORM_UPDATED', norm.slug, `Saved draft "${norm.title}"`);
        showToast(wasAiPreview ? 'AI draft saved to MySQL!' : 'Draft saved to backend!', 'cyan');
        if (wasAiPreview) navigate(`#/forms/${norm.id}/edit`);
        else render();
      } catch (err) {
        showToast(err.message || 'Save draft failed', 'pink');
      }
      return;
    }
    f.isUnsavedAiDraft = false;
    f.status = 'DRAFT';
    showToast('Draft saved!', 'cyan');
    render();
  });

  const publishBtn = document.getElementById('publish-form-btn');
  if (publishBtn) publishBtn.addEventListener('click', async () => {
    const f = getFormById(publishBtn.dataset.formId);
    if (!f) return;
    const wasAiPreview = Boolean(f.isUnsavedAiDraft);
    if (isLiveMode()) {
      try {
        const payload = {
          title: f.title,
          description: f.description,
          schema: { fields: normalizeFieldsForBackend(f.fields) }
        };
        let targetId = f.id;
        if (wasAiPreview) {
          const created = await FLUXIA_API.createForm(payload);
          targetId = created.id;
        } else {
          await FLUXIA_API.updateForm(f.id, payload);
        }
        const pub = await FLUXIA_API.publishForm(targetId);
        const norm = normalizeBackendForm(pub);
        norm.isUnsavedAiDraft = false;
        norm.workflow = f.workflow;
        const idx = state.forms.findIndex(x => x.id === f.id);
        if (idx >= 0) state.forms[idx] = norm;
        let wfPublishedMsg = '';
        if (state.users.some(u => u.role === 'REVIEWER')) {
          try {
            await FLUXIA_API.getPublishedWorkflow(norm.id);
          } catch (_noPubWf) {
            try {
              const wfPub = await ensureAndPublishWorkflow(norm);
              if (wfPub) wfPublishedMsg = ` + Workflow v${wfPub.versionNumber} auto-published!`;
            } catch (wfErr) {
              showToast(`Form published, but workflow auto-publish failed: ${wfErr.message}`, 'pink');
            }
          }
        }
        addAudit('FORM_PUBLISHED', norm.slug, `Published "${norm.title}" (${norm.fields.length} fields)${wfPublishedMsg}`);
        showToast(`Published at #/f/${norm.slug}!${wfPublishedMsg}`, 'lime');
        if (wasAiPreview) navigate(`#/forms/${norm.id}/edit`);
        else render();
      } catch (err) {
        showToast(err.message || 'Publish failed', 'pink');
      }
      return;
    }
    f.isUnsavedAiDraft = false;
    f.status = 'PUBLISHED';
    addAudit('FORM_PUBLISHED', f.slug, `Published "${f.title}" (${f.fields.length} fields)`);
    showToast(`Published form "${f.title}" in Sandbox!`, 'lime');
    render();
  });

  // Helper to create field from palette type with clean sequential IDs (e.g. email, email_2, file_1, file_2)
  const createFieldFromType = (type, existingFields = []) => {
    const meta = BACKEND_FIELD_TYPES.find(t => t.type === type);
    if (!meta) return null;
    const usedIds = new Set((existingFields || []).map(fld => fld.id));
    let id = meta.type;
    if (meta.type === 'file') {
      let n = 1;
      while (usedIds.has(`file_${n}`)) n++;
      id = `file_${n}`;
    } else if (usedIds.has(id)) {
      let n = 2;
      while (usedIds.has(`${meta.type}_${n}`)) n++;
      id = `${meta.type}_${n}`;
    }
    return {
      id,
      label: meta.label,
      type: meta.type,
      placeholder: '',
      required: false,
      options: ['select', 'multiselect', 'checkbox'].includes(meta.type) ? ['Option 1', 'Option 2'] : [],
      condition: null
    };
  };

  document.querySelectorAll('[data-add-field]').forEach(btn => {
    btn.addEventListener('click', () => {
      const f = getFormById(btn.dataset.formId);
      if (!f) return;
      const nf = createFieldFromType(btn.dataset.addField, f.fields);
      if (!nf) return;
      f.fields.push(nf);
      state.selectedFieldId = nf.id;
      showToast(`Added ${nf.label} field`, 'lime');
      render();
    });
  });

  document.querySelectorAll('[data-select-field]').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      state.selectedFieldId = card.dataset.selectField;
      render();
    });
  });

  document.querySelectorAll('[data-move-field]').forEach(btn => {
    btn.addEventListener('click', () => {
      const f = getFormById(btn.dataset.formId);
      if (!f) return;
      const idx = f.fields.findIndex(x => x.id === btn.dataset.moveField);
      const dir = Number(btn.dataset.dir);
      const next = idx + dir;
      if (idx < 0 || next < 0 || next >= f.fields.length) return;
      const [moved] = f.fields.splice(idx, 1);
      f.fields.splice(next, 0, moved);
      render();
    });
  });

  document.querySelectorAll('[data-delete-field]').forEach(btn => {
    btn.addEventListener('click', () => {
      const f = getFormById(btn.dataset.formId);
      if (!f) return;
      f.fields = f.fields.filter(x => x.id !== btn.dataset.deleteField);
      showToast('Field removed', 'pink');
      render();
    });
  });

  // Inspector live bindings
  const bindInsp = (id, fn) => {
    const el = document.getElementById(id);
    if (!el) return;
    const evt = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(evt, (e) => {
      const f = getFormById(el.dataset.formId);
      const fld = f?.fields.find(x => x.id === el.dataset.fieldId);
      if (fld) fn(fld, e.target, f);
    });
  };

  bindInsp('insp-label', (fld, t) => { fld.label = t.value; });
  bindInsp('insp-type', (fld, t) => {
    fld.type = t.value;
    if (['select', 'multiselect', 'checkbox'].includes(fld.type) && (!Array.isArray(fld.options) || !fld.options.length)) {
      fld.options = ['Option 1', 'Option 2'];
    }
    fld.validation = {};
    render();
  });
  bindInsp('insp-key', (fld, t) => { fld.id = snakeCase(t.value); state.selectedFieldId = fld.id; });
  bindInsp('insp-placeholder', (fld, t) => { fld.placeholder = t.value; });
  bindInsp('insp-required', (fld, t) => { fld.required = t.checked; render(); });
  bindInsp('insp-options', (fld, t) => { fld.options = t.value.split(',').map(s => s.trim()).filter(Boolean); });
  const ensureValObj = (fld) => { if (!fld.validation || typeof fld.validation !== 'object') fld.validation = {}; return fld.validation; };
  bindInsp('insp-min-len', (fld, t) => { ensureValObj(fld).minLength = t.value === '' ? '' : Number(t.value); });
  bindInsp('insp-max-len', (fld, t) => { ensureValObj(fld).maxLength = t.value === '' ? '' : Number(t.value); });
  bindInsp('insp-min-words', (fld, t) => { ensureValObj(fld).minWords = t.value === '' ? '' : Number(t.value); });
  bindInsp('insp-max-words', (fld, t) => { ensureValObj(fld).maxWords = t.value === '' ? '' : Number(t.value); });
  bindInsp('insp-pattern-preset', (fld, t) => {
    const v = ensureValObj(fld);
    v.pattern = t.value;
    const hints = {
      "^[A-Za-z\\s.'-]+$": 'Only letters, spaces, periods, apostrophes, and hyphens allowed.',
      "^[A-Za-z0-9\\s,./#-]+$": 'Only letters, numbers, spaces, and , . / # - allowed.',
      "^\\+?[0-9]{10,13}$": 'Enter a valid 10 to 13 digit phone number.',
      "^[A-Z0-9-]+$": 'Use uppercase letters, numbers, and hyphens only.'
    };
    if (t.value && hints[t.value]) v.patternHint = hints[t.value];
    render();
  });
  bindInsp('insp-pattern', (fld, t) => { ensureValObj(fld).pattern = t.value; });
  bindInsp('insp-pattern-hint', (fld, t) => { ensureValObj(fld).patternHint = t.value; });
  bindInsp('insp-min-val', (fld, t) => { ensureValObj(fld).min = t.value === '' ? '' : Number(t.value); });
  bindInsp('insp-max-val', (fld, t) => { ensureValObj(fld).max = t.value === '' ? '' : Number(t.value); });
  bindInsp('insp-int-only', (fld, t) => { ensureValObj(fld).integerOnly = t.checked; });
  bindInsp('insp-min-date', (fld, t) => { ensureValObj(fld).minDate = t.value; });
  bindInsp('insp-max-date', (fld, t) => { ensureValObj(fld).maxDate = t.value; });
  bindInsp('insp-cond-field', (fld, t) => {
    fld.condition = t.value ? { dependsOn: t.value, operator: 'equals', value: '' } : null;
    render();
  });
  bindInsp('insp-cond-op', (fld, t) => { if (fld.condition) fld.condition.operator = t.value; render(); });
  bindInsp('insp-cond-val', (fld, t) => { if (fld.condition) fld.condition.value = t.value; });

  
  // Builder Fields vs Workflow Blocks Tab
  document.querySelectorAll('[data-builder-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.builderTab = btn.dataset.builderTab;
      render();
    });
  });

  // Helper to apply a workflow block kind onto a form
  const addWorkflowBlock = (formId, kind, insertIdx = null) => {
    const f = getFormById(formId);
    const block = WORKFLOW_BLOCKS.find(b => b.kind === kind);
    if (!f || !block) return;
    if (kind === 'route_rule') {
      f.workflow.rules.push({ id: 'r-' + Date.now(), field: f.fields[0]?.id || 'category', operator: 'equals', value: '', assigneeId: 'u-2' });
      showToast('Added Conditional Route rule block!', 'cyan');
    } else {
      const newStage = {
        id: 'st-' + Date.now(),
        name: block.name,
        assigneeId: kind === 'committee' ? 'u-4' : (kind === 'review_stage' ? 'u-3' : 'u-2'),
        notify: true
      };
      if (insertIdx !== null && insertIdx >= 0 && insertIdx <= f.workflow.stages.length) {
        f.workflow.stages.splice(insertIdx, 0, newStage);
      } else {
        f.workflow.stages.push(newStage);
      }
      showToast(`Dropped "${block.name}" into workflow!`, 'lime');
    }
    render();
  };

  // Quick + button on Workflow Block Palette
  document.querySelectorAll('[data-quick-add-wf-block]').forEach(btn => {
    btn.addEventListener('click', () => addWorkflowBlock(btn.dataset.formId, btn.dataset.quickAddWfBlock));
  });

  // ---- HTML5 DRAG & DROP: FORM FIELDS ----
  document.querySelectorAll('[data-drag-field-palette]').forEach(el => {
    el.addEventListener('dragstart', (e) => {
      state.dragPayload = { source: 'field-palette', type: el.dataset.dragFieldPalette, formId: el.dataset.formId };
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/plain', el.dataset.dragFieldPalette);
      el.classList.add('drag-dragging');
    });
    el.addEventListener('dragend', () => { el.classList.remove('drag-dragging'); state.dragPayload = null; });
  });

  document.querySelectorAll('[data-drag-canvas-field]').forEach(el => {
    el.addEventListener('dragstart', (e) => {
      state.dragPayload = { source: 'field-canvas', fieldId: el.dataset.dragCanvasField, fromIdx: Number(el.dataset.fieldIdx), formId: el.dataset.formId };
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', el.dataset.dragCanvasField);
      el.classList.add('drag-dragging');
    });
    el.addEventListener('dragend', () => { el.classList.remove('drag-dragging'); state.dragPayload = null; });
    el.addEventListener('dragover', (e) => {
      if (!state.dragPayload || !state.dragPayload.source.startsWith('field-')) return;
      e.preventDefault();
      el.classList.add('drag-over-target');
    });
    el.addEventListener('dragleave', () => el.classList.remove('drag-over-target'));
    el.addEventListener('drop', (e) => {
      if (!state.dragPayload || !state.dragPayload.source.startsWith('field-')) return;
      e.preventDefault();
      e.stopPropagation();
      el.classList.remove('drag-over-target');
      const f = getFormById(el.dataset.formId);
      const targetIdx = Number(el.dataset.fieldIdx);
      if (!f) return;
      if (state.dragPayload.source === 'field-palette') {
        const nf = createFieldFromType(state.dragPayload.type, f.fields);
        if (nf) {
          f.fields.splice(targetIdx, 0, nf);
          state.selectedFieldId = nf.id;
          showToast(`Inserted ${nf.label} field!`, 'lime');
          render();
        }
      } else if (state.dragPayload.source === 'field-canvas') {
        const fromIdx = state.dragPayload.fromIdx;
        if (fromIdx !== targetIdx) {
          const [moved] = f.fields.splice(fromIdx, 1);
          f.fields.splice(targetIdx, 0, moved);
          showToast('Reordered form field!', 'cyan');
          render();
        }
      }
      state.dragPayload = null;
    });
  });

  const fieldDropZone = document.getElementById('field-drop-zone');
  if (fieldDropZone) {
    fieldDropZone.addEventListener('dragover', (e) => {
      if (!state.dragPayload || !state.dragPayload.source.startsWith('field-')) return;
      e.preventDefault();
      fieldDropZone.classList.add('drop-zone-active');
    });
    fieldDropZone.addEventListener('dragleave', () => fieldDropZone.classList.remove('drop-zone-active'));
    fieldDropZone.addEventListener('drop', (e) => {
      if (!state.dragPayload || state.dragPayload.source !== 'field-palette') return;
      e.preventDefault();
      fieldDropZone.classList.remove('drop-zone-active');
      const f = getFormById(fieldDropZone.dataset.fieldDropZone);
      const nf = f ? createFieldFromType(state.dragPayload.type, f.fields) : null;
      if (f && nf) {
        f.fields.push(nf);
        state.selectedFieldId = nf.id;
        showToast(`Dropped ${nf.label} onto canvas!`, 'lime');
        render();
      }
      state.dragPayload = null;
    });
  }

  // ---- HTML5 DRAG & DROP: WORKFLOW BLOCKS ----
  document.querySelectorAll('[data-drag-wf-palette]').forEach(el => {
    el.addEventListener('dragstart', (e) => {
      state.dragPayload = { source: 'wf-palette', kind: el.dataset.dragWfPalette, formId: el.dataset.formId };
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/plain', el.dataset.dragWfPalette);
      el.classList.add('drag-dragging');
    });
    el.addEventListener('dragend', () => { el.classList.remove('drag-dragging'); state.dragPayload = null; });
  });

  document.querySelectorAll('[data-drag-wf-stage]').forEach(el => {
    el.addEventListener('dragstart', (e) => {
      state.dragPayload = { source: 'wf-stage', stageId: el.dataset.dragWfStage, fromIdx: Number(el.dataset.stageIdx), formId: el.dataset.formId };
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', el.dataset.dragWfStage);
      el.classList.add('drag-dragging');
    });
    el.addEventListener('dragend', () => { el.classList.remove('drag-dragging'); state.dragPayload = null; });
    el.addEventListener('dragover', (e) => {
      if (!state.dragPayload || !state.dragPayload.source.startsWith('wf-')) return;
      e.preventDefault();
      el.classList.add('drag-over-target');
    });
    el.addEventListener('dragleave', () => el.classList.remove('drag-over-target'));
    el.addEventListener('drop', (e) => {
      if (!state.dragPayload || !state.dragPayload.source.startsWith('wf-')) return;
      e.preventDefault();
      e.stopPropagation();
      el.classList.remove('drag-over-target');
      const targetIdx = Number(el.dataset.stageIdx);
      if (state.dragPayload.source === 'wf-palette') {
        addWorkflowBlock(el.dataset.formId, state.dragPayload.kind, targetIdx);
      } else if (state.dragPayload.source === 'wf-stage') {
        const f = getFormById(el.dataset.formId);
        const fromIdx = state.dragPayload.fromIdx;
        if (f && fromIdx !== targetIdx) {
          const [moved] = f.workflow.stages.splice(fromIdx, 1);
          f.workflow.stages.splice(targetIdx, 0, moved);
          showToast('Reordered workflow pipeline!', 'cyan');
          render();
        }
      }
      state.dragPayload = null;
    });
  });



  
  // Flow editor drag, interactive ports/edges & inspector
  document.querySelectorAll('[data-add-flow-node]').forEach(btn => {
    btn.addEventListener('click', () => {
      const f = getFormById(btn.dataset.formId);
      if (!f) return;
      const nodes = ensureFlowNodes(f);
      const kind = btn.dataset.addFlowNode;
      const chain = nodes.filter(n => !n.kind.startsWith('outcome_'));
      const last = chain[chain.length - 1] || { x: 220, y: 120 };
      const id = 'n_' + kind + '_' + (Date.now() % 10000);
      const defRev = (isLiveMode()
        ? state.users.find(u => u.role === 'REVIEWER')?.id
        : state.users.find(u => u.role === 'ADMIN' || u.role === 'REVIEWER')?.id) || '';
      const defaults = {
        rule: { label: 'Condition Rule', field: f.fields[0]?.id || 'category', operator: 'EQUALS', value: 'General', assigneeId: null },
        stage: { label: `Level ${chain.filter(c => c.kind === 'stage').length + 1} · Approval Stage`, assigneeId: defRev },
        ai_ocr: { label: 'AI OCR Verification', assigneeId: defRev },
        dup_guard: { label: 'Duplicate Guard', assigneeId: defRev }
      }[kind] || { label: 'New Stage', assigneeId: defRev };

      const outIdx = nodes.findIndex(n => n.kind.startsWith('outcome_'));
      const newNode = { id, kind, x: last.x + 30, y: last.y + 135, ...defaults };
      nodes.filter(n => n.kind.startsWith('outcome_')).forEach(o => { o.y = Math.max(o.y, newNode.y + 165); });
      if (outIdx >= 0) nodes.splice(outIdx, 0, newNode);
      else nodes.push(newNode);

      // Wire outgoing arrow cleanly from previous chain node or to END
      const endNode = nodes.find(n => n.kind === 'outcome_approved') || nodes.find(n => n.kind.startsWith('outcome_'));
      if (last && last.id !== id) {
        if (last.kind === 'rule') {
          const hasFalse = f.workflow.edges.some(e => e.source === last.id && (e.branch || '').toUpperCase() === 'FALSE');
          setWorkflowEdge(f, last.id, id, hasFalse ? 'TRUE' : 'FALSE');
        } else {
          setWorkflowEdge(f, last.id, id, '');
        }
      }
      if (endNode) {
        if (kind === 'rule') {
          setWorkflowEdge(f, id, endNode.id, 'TRUE');
          setWorkflowEdge(f, id, endNode.id, 'FALSE');
        } else {
          setWorkflowEdge(f, id, endNode.id, '');
        }
      }

      state.selectedNodeId = id;
      state.selectedEdgeId = null;
      state.connectingFrom = null;
      showToast(`Added "${newNode.label}" node & wired arrows!`, 'lime');
      render();
    });
  });

  document.querySelectorAll('[data-connect-from]').forEach(btn => {
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const sourceId = btn.dataset.connectFrom;
      const branch = btn.dataset.connectBranch || '';
      const same = state.connectingFrom && state.connectingFrom.sourceId === sourceId && (state.connectingFrom.branch || '') === branch;
      state.connectingFrom = same ? null : { sourceId, branch };
      state.selectedEdgeId = null;
      render();
    });
  });

  const cancelConnBtn = document.getElementById('cancel-connect-btn');
  if (cancelConnBtn) cancelConnBtn.addEventListener('click', () => { state.connectingFrom = null; render(); });

  document.querySelectorAll('[data-select-edge]').forEach(el => {
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      state.selectedEdgeId = el.dataset.selectEdge;
      state.connectingFrom = null;
      render();
    });
  });

  const clearEdgeBtn = document.getElementById('clear-edge-sel-btn');
  if (clearEdgeBtn) clearEdgeBtn.addEventListener('click', () => { state.selectedEdgeId = null; render(); });

  const edgeTargetSel = document.getElementById('edge-insp-target');
  if (edgeTargetSel) edgeTargetSel.addEventListener('change', (e) => {
    const f = getFormById(edgeTargetSel.dataset.formId);
    const edge = f?.workflow?.edges?.find(ed => ed.id === edgeTargetSel.dataset.edgeId);
    if (edge) {
      edge.target = e.target.value;
      showToast('Arrow target updated!', 'cyan');
      render();
    }
  });

  const delEdgeBtn = document.getElementById('delete-flow-edge-btn');
  if (delEdgeBtn) delEdgeBtn.addEventListener('click', () => {
    const f = getFormById(delEdgeBtn.dataset.formId);
    if (!f || !Array.isArray(f.workflow?.edges)) return;
    f.workflow.edges = f.workflow.edges.filter(ed => ed.id !== delEdgeBtn.dataset.edgeId);
    state.selectedEdgeId = null;
    showToast('Removed arrow from graph', 'pink');
    render();
  });

  document.querySelectorAll('[data-node-edge-branch]').forEach(sel => {
    sel.addEventListener('change', (e) => {
      const f = getFormById(sel.dataset.formId);
      if (!f) return;
      const sourceId = sel.dataset.sourceId;
      const branch = (sel.dataset.nodeEdgeBranch || '').toUpperCase();
      if (e.target.value) {
        setWorkflowEdge(f, sourceId, e.target.value, branch);
        showToast('Updated outgoing arrow!', 'cyan');
      } else {
        f.workflow.edges = (f.workflow.edges || []).filter(ed => !(ed.source === sourceId && ((ed.branch || '').toUpperCase() === branch)));
        showToast('Cleared outgoing arrow', 'dark');
      }
      render();
    });
  });

  document.querySelectorAll('[data-flow-node]').forEach(el => {
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-connect-from]')) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.stopPropagation();
      const form = getFormById(el.dataset.formId);
      if (!form) return;
      const nodes = ensureFlowNodes(form);
      const node = nodes.find(n => n.id === el.dataset.flowNode);
      if (!node) return;

      const startX = e.clientX;
      const startY = e.clientY;
      const origX = node.x;
      const origY = node.y;
      let moved = false;

      const onMove = (ev) => {
        const z = state.flowCam.zoom || 1;
        const dx = (ev.clientX - startX) / z;
        const dy = (ev.clientY - startY) / z;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
        node.x = origX + dx;
        node.y = origY + dy;
        el.style.left = node.x + 'px';
        el.style.top = node.y + 'px';
        refreshFlowEdgesDom(form.id);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (!moved && state.connectingFrom && state.connectingFrom.sourceId !== node.id && node.kind !== 'trigger') {
          setWorkflowEdge(form, state.connectingFrom.sourceId, node.id, state.connectingFrom.branch);
          state.connectingFrom = null;
          state.selectedNodeId = node.id;
          state.selectedEdgeId = null;
          showToast('Arrow connected!', 'lime');
          render();
          return;
        }
        state.selectedNodeId = node.id;
        state.selectedEdgeId = null;
        render();
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  });

  const bindNodeInsp = (id, fn, rerender = false) => {
    const el = document.getElementById(id);
    if (!el) return;
    const evt = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(evt, (e) => {
      const f = getFormById(el.dataset.formId);
      const node = f?.workflow?.nodes?.find(n => n.id === el.dataset.nodeId);
      if (node) {
        fn(node, e.target);
        if (rerender) render();
        else {
          const domNode = document.querySelector(`[data-flow-node="${node.id}"]`);
          if (domNode && id === 'node-insp-label') {
            const titleEl = domNode.querySelector('.font-display');
            if (titleEl) titleEl.textContent = node.label;
            else domNode.textContent = node.label;
          } else if (domNode && id === 'node-insp-val') {
            const ruleEl = domNode.querySelector('.flow-rule-summary');
            if (ruleEl) ruleEl.textContent = `If ${node.field || 'field'} ${node.operator || 'EQUALS'} ${node.value || ''}`;
          }
        }
      }
    });
  };

  bindNodeInsp('node-insp-label', (n, t) => { n.label = t.value; }, false);
  bindNodeInsp('node-insp-assignee', (n, t) => { n.assigneeId = t.value; }, true);
  bindNodeInsp('node-insp-field', (n, t) => { n.field = t.value; }, true);
  bindNodeInsp('node-insp-op', (n, t) => { n.operator = t.value; }, true);
  bindNodeInsp('node-insp-val', (n, t) => { n.value = t.value; }, false);

  const remNodeBtn = document.getElementById('remove-flow-node-btn');
  if (remNodeBtn) remNodeBtn.addEventListener('click', () => {
    const f = getFormById(remNodeBtn.dataset.formId);
    if (!f || !f.workflow?.nodes) return;
    const delId = remNodeBtn.dataset.nodeId;
    f.workflow.nodes = f.workflow.nodes.filter(n => n.id !== delId);
    if (Array.isArray(f.workflow.edges)) {
      f.workflow.edges = f.workflow.edges.filter(ed => ed.source !== delId && ed.target !== delId);
    }
    state.selectedEdgeId = null;
    state.selectedNodeId = f.workflow.nodes[0]?.id || null;
    showToast('Removed node & connected arrows from workflow graph', 'pink');
    render();
  });

  
  // Infinite canvas pan, wheel zoom, and fit controls
  const applyFlowCam = () => {
    const canvas = document.getElementById('flow-canvas');
    const world = document.getElementById('flow-world');
    const lbl = document.getElementById('flow-zoom-label');
    if (world) world.style.transform = `translate(${state.flowCam.panX}px, ${state.flowCam.panY}px) scale(${state.flowCam.zoom})`;
    if (canvas) {
      canvas.style.backgroundPosition = `${state.flowCam.panX}px ${state.flowCam.panY}px`;
      const gs = Math.max(8, 22 * state.flowCam.zoom);
      canvas.style.backgroundSize = `${gs}px ${gs}px`;
    }
    if (lbl) lbl.textContent = `${Math.round(state.flowCam.zoom * 100)}%`;
  };

  const flowCanvas = document.getElementById('flow-canvas');
  if (flowCanvas) {
    flowCanvas.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-flow-node]') || e.target.closest('button')) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      flowCanvas.classList.add('panning');
      const sx = e.clientX;
      const sy = e.clientY;
      const ox = state.flowCam.panX;
      const oy = state.flowCam.panY;
      const onPan = (ev) => {
        state.flowCam.panX = ox + (ev.clientX - sx);
        state.flowCam.panY = oy + (ev.clientY - sy);
        applyFlowCam();
      };
      const onPanEnd = () => {
        flowCanvas.classList.remove('panning');
        window.removeEventListener('pointermove', onPan);
        window.removeEventListener('pointerup', onPanEnd);
      };
      window.addEventListener('pointermove', onPan);
      window.addEventListener('pointerup', onPanEnd);
    });

    flowCanvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = flowCanvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const prevZ = state.flowCam.zoom;
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const nextZ = Math.min(2.2, Math.max(0.3, prevZ * factor));
      state.flowCam.panX = mx - (mx - state.flowCam.panX) * (nextZ / prevZ);
      state.flowCam.panY = my - (my - state.flowCam.panY) * (nextZ / prevZ);
      state.flowCam.zoom = nextZ;
      applyFlowCam();
    }, { passive: false });
  }

  const zIn = document.getElementById('flow-zoom-in');
  if (zIn) zIn.addEventListener('click', () => {
    state.flowCam.zoom = Math.min(2.2, +(state.flowCam.zoom + 0.15).toFixed(2));
    applyFlowCam();
  });

  const zOut = document.getElementById('flow-zoom-out');
  if (zOut) zOut.addEventListener('click', () => {
    state.flowCam.zoom = Math.max(0.3, +(state.flowCam.zoom - 0.15).toFixed(2));
    applyFlowCam();
  });

  const fitBtn = document.getElementById('flow-fit-view');
  if (fitBtn) fitBtn.addEventListener('click', () => {
    const f = getFormById(fitBtn.dataset.formId);
    const canvas = document.getElementById('flow-canvas');
    if (!f || !canvas || !f.workflow?.nodes?.length) return;
    const nodes = f.workflow.nodes;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    nodes.forEach(n => {
      const w = n.kind.startsWith('outcome_') ? 150 : 240;
      const h = n.kind.startsWith('outcome_') ? 44 : 96;
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + w);
      maxY = Math.max(maxY, n.y + h);
    });
    const pad = 60;
    const bw = Math.max(200, (maxX - minX) + pad * 2);
    const bh = Math.max(200, (maxY - minY) + pad * 2);
    const z = Math.min(1.1, Math.max(0.35, Math.min(canvas.clientWidth / bw, canvas.clientHeight / bh)));
    state.flowCam.zoom = z;
    state.flowCam.panX = (canvas.clientWidth - (maxX - minX) * z) / 2 - minX * z;
    state.flowCam.panY = (canvas.clientHeight - (maxY - minY) * z) / 2 - minY * z;
    applyFlowCam();
  });

  // Workflow Page Events
  const wfSwitch = document.getElementById('wf-form-switcher');
  if (wfSwitch) wfSwitch.addEventListener('change', (e) => navigate(`#/forms/${e.target.value}/workflow`));

  const wfAiBtn = document.getElementById('wf-ai-btn');
  if (wfAiBtn) wfAiBtn.addEventListener('click', () => {
    const inp = document.getElementById('wf-ai-prompt');
    generateAiWorkflow(wfAiBtn.dataset.formId, inp ? inp.value : '');
  });



  document.querySelectorAll('[data-delete-rule]').forEach(btn => {
    btn.addEventListener('click', () => {
      const f = getFormById(btn.dataset.formId);
      if (f) { f.workflow.rules = f.workflow.rules.filter(r => r.id !== btn.dataset.deleteRule); render(); }
    });
  });



  document.querySelectorAll('[data-delete-stage]').forEach(btn => {
    btn.addEventListener('click', () => {
      const f = getFormById(btn.dataset.formId);
      if (f) { f.workflow.stages = f.workflow.stages.filter(s => s.id !== btn.dataset.deleteStage); render(); }
    });
  });

  document.querySelectorAll('[data-stage-name]').forEach(inp => {
    inp.addEventListener('input', () => {
      const f = getFormById(inp.dataset.formId);
      const st = f?.workflow.stages.find(s => s.id === inp.dataset.stageName);
      if (st) st.name = inp.value;
    });
  });

  const saveWfBtn = document.getElementById('save-wf-btn');
  if (saveWfBtn) saveWfBtn.addEventListener('click', async () => {
    const f = getFormById(saveWfBtn.dataset.formId);
    if (!f) return;
    if (isLiveMode()) {
      try {
        const graph = buildBackendWorkflowGraph(f);
        const saved = await FLUXIA_API.saveWorkflow(f.id, {
          name: f.workflow?.name || `${f.title} Workflow`,
          graph
        });
        applyBackendGraphToForm(f, saved);
        addAudit('WORKFLOW_UPDATED', f.slug, `Saved workflow draft v${saved.versionNumber}`);
        showToast(`Workflow draft v${saved.versionNumber} saved!`, 'lime');
        render();
      } catch (err) {
        showToast(err.message || 'Failed to save workflow draft', 'pink');
      }
      return;
    }
    addAudit('WORKFLOW_UPDATED', f.slug, `Saved ${f.workflow.rules.length} rule(s) & ${f.workflow.stages.length} stage(s)`);
    showToast('Workflow pipeline saved!', 'lime');
  });

  const publishWfBtn = document.getElementById('publish-wf-btn');
  if (publishWfBtn) publishWfBtn.addEventListener('click', async () => {
    const f = getFormById(publishWfBtn.dataset.formId);
    if (!f) return;
    if (isLiveMode()) {
      try {
        const graph = buildBackendWorkflowGraph(f);
        const valRes = await FLUXIA_API.validateWorkflow(f.id, graph);
        if (!valRes.valid) {
          showToast((valRes.errors || ['Workflow validation failed']).join('; '), 'pink');
          return;
        }
        await FLUXIA_API.saveWorkflow(f.id, { name: f.workflow?.name || `${f.title} Workflow`, graph });
        const pub = await FLUXIA_API.publishWorkflow(f.id);
        applyBackendGraphToForm(f, pub);
        addAudit('WORKFLOW_PUBLISHED', f.slug, `Published workflow v${pub.versionNumber}`);
        showToast(`Workflow v${pub.versionNumber} validated & published!`, 'lime');
        render();
      } catch (err) {
        showToast(err.message || 'Workflow validation/publish failed', 'pink');
      }
      return;
    }
    showToast('Workflow published!', 'lime');
  });

  // Submissions Filters & Drawer
  const subSearch = document.getElementById('sub-search-input');
  if (subSearch) subSearch.addEventListener('input', (e) => {
    const pos = e.target.selectionStart ?? e.target.value.length;
    state.submissionSearch = e.target.value;
    render();
    const nextInp = document.getElementById('sub-search-input');
    if (nextInp) {
      nextInp.focus();
      nextInp.setSelectionRange(pos, pos);
    }
  });

  const refreshSubsBtn = document.getElementById('refresh-submissions-btn');
  if (refreshSubsBtn) refreshSubsBtn.addEventListener('click', () => syncBackendData());

  const exportCsvBtn = document.getElementById('export-csv-btn');
  if (exportCsvBtn) exportCsvBtn.addEventListener('click', () => {
    const parsedRoute = parseRoute(state.route);
    let rows = state.submissions.slice();
    if (parsedRoute.page === 'reports') {
      if (state.reportFormId !== 'ALL') rows = rows.filter(s => s.formId === state.reportFormId);
    } else {
      const activeFormFilter = parsedRoute.formId || state.submissionFormFilter;
      if (activeFormFilter && activeFormFilter !== 'ALL') rows = rows.filter(s => s.formId === activeFormFilter);
      if (state.submissionStatusFilter !== 'ALL') rows = rows.filter(s => s.status === state.submissionStatusFilter);
      if (state.submissionSearch.trim()) {
        const q = state.submissionSearch.toLowerCase();
        rows = rows.filter(s =>
          (s.submitterName || '').toLowerCase().includes(q) ||
          (s.trackingToken || '').toLowerCase().includes(q) ||
          (s.formTitle || getFormById(s.formId)?.title || '').toLowerCase().includes(q)
        );
      }
    }
    if (!rows.length) {
      showToast('No submissions to export for current filter.', 'pink');
      return;
    }
    const answerKeys = [...new Set(rows.flatMap(r => Object.keys(r.answers || {})))];
    const headers = ['Submission ID', 'Tracking Token', 'Form', 'Submitter', 'Status', 'Submitted At', 'Assigned Reviewer', ...answerKeys];
    const csvCell = (val) => {
      const s = Array.isArray(val) ? val.join('; ') : (val === null || val === undefined ? '' : String(val));
      return `"${s.replace(/"/g, '""')}"`;
    };
    const csvLines = [
      headers.map(csvCell).join(','),
      ...rows.map(r => {
        const formTitle = r.formTitle || getFormById(r.formId)?.title || '';
        const revName = r.assigneeName || (r.assigneeId ? getUserById(r.assigneeId).name : '');
        const base = [r.id, r.trackingToken, formTitle, r.submitterName, r.status, r.submittedAt, revName];
        const ans = answerKeys.map(k => (r.answers || {})[k]);
        return [...base, ...ans].map(csvCell).join(',');
      })
    ];
    const blob = new Blob([csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `formflow-submissions-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} submission(s) to CSV!`, 'lime');
  });

  const subFormFilter = document.getElementById('sub-form-filter');
  if (subFormFilter) subFormFilter.addEventListener('change', (e) => { state.submissionFormFilter = e.target.value; render(); });

  document.querySelectorAll('[data-status-filter]').forEach(btn => {
    btn.addEventListener('click', () => { state.submissionStatusFilter = btn.dataset.statusFilter; render(); });
  });

  document.querySelectorAll('[data-open-drawer]').forEach(el => {
    el.addEventListener('click', async () => {
      state.activeDrawerSubmissionId = el.dataset.openDrawer;
      render();
      if (isLiveMode() && (isAdmin() || isReviewer())) {
        const sub = state.submissions.find(s => s.id === state.activeDrawerSubmissionId);
        if (sub) {
          let changed = false;
          if (!sub.files) {
            try {
              sub.files = await FLUXIA_API.listSubmissionFiles(sub.id);
              changed = true;
            } catch (_ignored) {}
          }
          if (isAdmin() && !sub.workflowHistory) {
            try {
              sub.workflowHistory = await FLUXIA_API.getSubmissionWorkflowHistory(sub.id);
              changed = true;
            } catch (_ignored) {}
          }
          if (changed) render();
        }
      }
    });
  });

  document.querySelectorAll('[data-download-file]').forEach(btn => {
    btn.addEventListener('click', async () => {
      try {
        const blob = await FLUXIA_API.downloadFileBlob(btn.dataset.downloadFile);
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } catch (err) {
        showToast(err.message || 'Could not open file', 'pink');
      }
    });
  });

  document.querySelectorAll('[data-verify-attached-file]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const sub = state.submissions.find(s => s.id === btn.dataset.subId);
      if (!sub) return;
      try {
        showToast('Running AI OCR verification on uploaded file...', 'cyan');
        const res = await FLUXIA_API.verifyStoredFileOcr(btn.dataset.verifyAttachedFile, btn.dataset.docType || '');
        sub.verification = res;
        saveSubmissionInsightCache(sub);
        showToast(`OCR Verification completed (${Math.round((res.confidence || 0) * 100)}% confidence)!`, 'lime');
        render();
      } catch (err) {
        showToast(err.message || 'OCR verification failed', 'pink');
      }
    });
  });

  const closeDrawer = () => { state.activeDrawerSubmissionId = null; render(); };
  const closeBtn = document.getElementById('close-drawer-btn');
  const closeBack = document.getElementById('close-drawer-backdrop');
  if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
  if (closeBack) closeBack.addEventListener('click', closeDrawer);

  // Admin drawer tools: Assign Reviewer & AI Assistants
  const assignBtn = document.getElementById('drawer-assign-btn');
  if (assignBtn) assignBtn.addEventListener('click', async () => {
    const sub = state.submissions.find(s => s.id === assignBtn.dataset.subId);
    const sel = document.getElementById('drawer-assign-select');
    if (!sub || !sel?.value) return;
    try {
      const updated = await FLUXIA_API.assignSubmissionReviewer(sub.id, sel.value);
      sub.assigneeId = updated.assignedReviewerId;
      sub.assigneeName = updated.assignedReviewerName;
      showToast(`Assigned to ${updated.assignedReviewerName}!`, 'lime');
      render();
    } catch (err) {
      showToast(err.message || 'Assignment failed', 'pink');
    }
  });

  const aiDupBtn = document.getElementById('drawer-ai-dup-btn');
  if (aiDupBtn) aiDupBtn.addEventListener('click', async () => {
    const sub = state.submissions.find(s => s.id === aiDupBtn.dataset.subId);
    if (!sub) return;
    const form = getFormById(sub.formId);
    const others = state.submissions.filter(s => s.formId === sub.formId && s.id !== sub.id);
    const answerKeys = Object.keys(sub.answers || {});
    const idFields = form?.fields?.length
      ? form.fields.filter(f => ['email', 'phone'].includes(f.type) || f.id.includes('number')).map(f => f.id)
      : answerKeys.filter(k => /email|phone|mobile|roll|number|id|aadhaar|pan/i.test(k));
    const fuzzyFields = form?.fields?.length
      ? form.fields.filter(f => f.type === 'text').map(f => f.id)
      : answerKeys.filter(k => !idFields.includes(k) && typeof (sub.answers || {})[k] === 'string');
    try {
      const res = await FLUXIA_API.aiDetectDuplicates({
        submission: {
          id: sub.id,
          data: sub.answers || {},
          file_hashes: (sub.files || []).map(f => f.sha256Hash).filter(Boolean)
        },
        existing: others.map(o => ({
          id: o.id,
          data: o.answers || {},
          file_hashes: (o.files || []).map(f => f.sha256Hash).filter(Boolean)
        })),
        identifier_fields: idFields,
        fuzzy_fields: fuzzyFields,
        threshold: 0.75
      });
      sub.duplicates = res.matches || [];
      sub.duplicateFlag = sub.duplicates.length > 0;
      saveSubmissionInsightCache(sub);
      showToast(sub.duplicateFlag ? `Found ${sub.duplicates.length} potential duplicate(s)!` : 'No duplicates found.', sub.duplicateFlag ? 'pink' : 'lime');
      render();
    } catch (err) {
      showToast(err.message || 'Duplicate check failed', 'pink');
    }
  });

  const aiRouteBtn = document.getElementById('drawer-ai-route-btn');
  if (aiRouteBtn) aiRouteBtn.addEventListener('click', async () => {
    const sub = state.submissions.find(s => s.id === aiRouteBtn.dataset.subId);
    const reviewers = state.users.filter(u => u.role === 'REVIEWER');
    if (!sub || !reviewers.length) {
      showToast('Need at least one REVIEWER for AI routing.', 'pink');
      return;
    }
    const form = getFormById(sub.formId);
    try {
      const res = await FLUXIA_API.aiRouteSubmission({
        formTitle: form?.title || 'Form',
        answers: sub.answers || {},
        category: sub.category || null,
        reviewers: reviewers.map(r => ({ id: r.id, name: r.name, expertise: r.email, openCases: 0 })),
        verification: sub.verification || null,
        duplicates: sub.duplicates || null
      });
      sub.aiRouting = {
        recommendedAssigneeId: res.assignedReviewerId,
        priority: res.priority,
        reason: (res.reasons || []).join(' ')
      };
      if (res.category) sub.category = res.category;
      saveSubmissionInsightCache(sub);
      showToast('AI routing recommendation ready!', 'lime');
      render();
    } catch (err) {
      showToast(err.message || 'AI routing failed', 'pink');
    }
  });

  const aiVerifyBtn = document.getElementById('drawer-ai-verify-btn');
  if (aiVerifyBtn) aiVerifyBtn.addEventListener('click', async () => {
    const sub = state.submissions.find(s => s.id === aiVerifyBtn.dataset.subId);
    const fileInp = document.getElementById('drawer-verify-file');
    const docType = document.getElementById('drawer-verify-doc-type')?.value?.trim() || 'Document';
    const file = fileInp?.files?.[0];
    if (!sub || !file) {
      showToast('Select a document file (.pdf, .png, .jpg, .txt, .docx) first.', 'pink');
      return;
    }
    try {
      showToast('Running AI OCR verification...', 'cyan');
      const res = await FLUXIA_API.aiVerifyDocument(file, docType, sub.answers || {});
      sub.verification = res;
      saveSubmissionInsightCache(sub);
      showToast(`OCR Verification completed (${Math.round((res.confidence || 0) * 100)}% confidence)!`, 'lime');
      render();
    } catch (err) {
      showToast(err.message || 'Document verification failed', 'pink');
    }
  });

  document.querySelectorAll('[data-review-action]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const commentEl = document.getElementById('drawer-comment');
      const comment = commentEl ? commentEl.value.trim() : '';
      if (btn.dataset.reviewAction === 'REJECTED' && !comment) {
        showToast('Please enter a rejectionReason before rejecting.', 'pink');
        if (commentEl) commentEl.focus();
        return;
      }
      const sub = state.submissions.find(s => s.id === btn.dataset.subId);
      if (!sub) return;
      const action = btn.dataset.reviewAction;

      if (isLiveMode()) {
        try {
          if (sub.workflowTaskId) {
            if (action === 'APPROVED') await FLUXIA_API.approveWorkflowTask(sub.workflowTaskId);
            else await FLUXIA_API.rejectWorkflowTask(sub.workflowTaskId, comment);
          } else {
            if (action === 'APPROVED') await FLUXIA_API.approveReviewerSubmission(sub.id);
            else await FLUXIA_API.rejectReviewerSubmission(sub.id, comment);
          }
          showToast(`Decision recorded (${action})!`, action === 'APPROVED' ? 'lime' : 'pink');
          state.activeDrawerSubmissionId = null;
          await syncBackendData();
        } catch (err) {
          showToast(err.message || 'Failed to submit decision', 'pink');
        }
        return;
      }

      sub.status = action;
      sub.reviewedAt = new Date().toISOString();
      if (action === 'REJECTED') sub.rejectionReason = comment;
      const noteText = comment || (action === 'APPROVED' ? 'Approved by reviewer' : '');
      sub.history.push({ at: nowStamp(), actor: state.user.name, action, comment: noteText });
      addAudit(`SUBMISSION_${action}`, sub.trackingToken, noteText);
      showToast(`Submission ${action.toLowerCase()}!`, action === 'APPROVED' ? 'lime' : 'pink');
      render();
    });
  });

  // Public Form Events
  document.querySelectorAll('[data-pub-field]').forEach(el => {
    const evt = el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(evt, () => {
      state.publicFormValues[el.dataset.pubField] = el.value;
      if (state.publicFormErrors && state.publicFormErrors[el.dataset.pubField]) {
        delete state.publicFormErrors[el.dataset.pubField];
      }
      if (el.tagName === 'SELECT') render();
    });
  });

  document.querySelectorAll('[data-pub-bool]').forEach(cb => {
    cb.addEventListener('change', () => {
      state.publicFormValues[cb.dataset.pubBool] = cb.checked;
      if (state.publicFormErrors && state.publicFormErrors[cb.dataset.pubBool]) {
        delete state.publicFormErrors[cb.dataset.pubBool];
      }
    });
  });

  document.querySelectorAll('[data-pub-multi]').forEach(cb => {
    cb.addEventListener('change', () => {
      const key = cb.dataset.pubMulti;
      const curr = Array.isArray(state.publicFormValues[key]) ? state.publicFormValues[key] : [];
      state.publicFormValues[key] = cb.checked ? [...new Set([...curr, cb.value])] : curr.filter(v => v !== cb.value);
      if (state.publicFormErrors && state.publicFormErrors[key]) {
        delete state.publicFormErrors[key];
      }
    });
  });

  document.querySelectorAll('[data-pub-file]').forEach(inp => {
    inp.addEventListener('change', () => {
      const file = inp.files?.[0] || null;
      state.publicFormFiles = state.publicFormFiles || {};
      if (file) {
        state.publicFormFiles[inp.dataset.pubFile] = file;
        state.publicFormValues[inp.dataset.pubFile] = file.name;
      } else {
        delete state.publicFormFiles[inp.dataset.pubFile];
        delete state.publicFormValues[inp.dataset.pubFile];
      }
      if (state.publicFormErrors && state.publicFormErrors[inp.dataset.pubFile]) {
        delete state.publicFormErrors[inp.dataset.pubFile];
      }
      render();
    });
  });

  const pubForm = document.getElementById('public-submit-form');
  if (pubForm) pubForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const slug = pubForm.dataset.formSlug;
    const form = getFormBySlug(slug) || (state.loadedPublicForms[slug]?.id ? state.loadedPublicForms[slug] : null) || getFormById(pubForm.dataset.formId);
    if (!form) return;

    const fieldErrors = {};
    for (const f of form.fields) {
      if (!evalCondition(f, state.publicFormValues)) continue;
      const errMsg = validatePublicFieldValue(f, state.publicFormValues[f.id]);
      if (errMsg) fieldErrors[f.id] = errMsg;
    }
    state.publicFormErrors = fieldErrors;
    const errorKeys = Object.keys(fieldErrors);
    if (errorKeys.length) {
      showToast(fieldErrors[errorKeys[0]], 'pink');
      render();
      return;
    }

    if (isLiveMode()) {
      const payloadAnswers = {};
      for (const f of form.fields) {
        if (!evalCondition(f, state.publicFormValues)) continue;
        const raw = state.publicFormValues[f.id];
        if (f.type === 'number') {
          if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
            payloadAnswers[f.id] = Number(raw);
          }
        } else if (f.type === 'checkbox' && (!f.options || f.options.length === 0)) {
          payloadAnswers[f.id] = Boolean(raw);
        } else if (f.type === 'multiselect' || f.type === 'checkbox') {
          if (Array.isArray(raw) && raw.length) payloadAnswers[f.id] = raw;
        } else if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
          payloadAnswers[f.id] = String(raw).trim();
        }
      }
      try {
        const uploadedFileIds = [];
        const fileEntries = Object.entries(state.publicFormFiles || {}).filter(([, f]) => f instanceof File);
        if (fileEntries.length) {
          showToast(`Uploading ${fileEntries.length} document(s)...`, 'cyan');
          for (const [fieldId, fileObj] of fileEntries) {
            const uploaded = await FLUXIA_API.uploadPublicFile(form.slug, fieldId, fileObj);
            if (uploaded?.id) uploadedFileIds.push(uploaded.id);
            payloadAnswers[fieldId] = uploaded?.fileName || fileObj.name;
          }
        }
        const created = await FLUXIA_API.submitPublicForm(form.slug, payloadAnswers, null, uploadedFileIds);
        FLUXIA_API.addRecentToken({
          trackingToken: created.trackingToken,
          formTitle: form.title,
          submittedAt: created.submittedAt || new Date().toISOString()
        });
        state.recentTokens = FLUXIA_API.getRecentTokens();
        state.publicFormValues = {};
        state.publicFormFiles = {};
        state.publicFormErrors = {};
        state.publicSubmittedToken = created.trackingToken;
        showToast('Form submitted! Tracking token saved.', 'lime');
        render();
      } catch (err) {
        showToast(err.message || 'Submission failed', 'pink');
      }
      return;
    }
    showToast('Public submissions are disabled in Sandbox Demo Mode.', 'pink');
  });

  const copyTok = document.getElementById('copy-token-btn');
  if (copyTok) copyTok.addEventListener('click', () => copyText(copyTok.dataset.copy));

  const subAnother = document.getElementById('submit-another-btn');
  if (subAnother) subAnother.addEventListener('click', () => { state.publicSubmittedToken = null; render(); });

  // Track Page Events
  const trackForm = document.getElementById('track-search-form');
  if (trackForm) trackForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    state.trackQuery = document.getElementById('track-token-input').value.trim();
    if (isLiveMode()) {
      await loadTrackStatus(state.trackQuery);
    } else {
      render();
    }
  });

  document.querySelectorAll('[data-try-token]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const tok = btn.dataset.tryToken;
      state.trackQuery = tok;
      if (isLiveMode()) {
        await loadTrackStatus(tok);
        navigate('#/track/' + encodeURIComponent(tok));
      } else {
        render();
      }
    });
  });

  // Reports Events
  const repSel = document.getElementById('report-form-select');
  if (repSel) repSel.addEventListener('change', (e) => { state.reportFormId = e.target.value; render(); });

  const regenRep = document.getElementById('regen-report-btn');
  if (regenRep) regenRep.addEventListener('click', async () => {
    const subs = state.reportFormId === 'ALL'
      ? state.submissions
      : state.submissions.filter(s => s.formId === state.reportFormId);
    if (isLiveMode()) {
      if (!subs.length) {
        showToast('Need at least one submission to generate an AI report.', 'pink');
        return;
      }
      try {
        showToast('Generating AI analytics narrative...', 'cyan');
        const formTitle = state.reportFormId === 'ALL'
          ? 'All forms'
          : (getFormById(state.reportFormId)?.title || 'Selected Form');
        const rep = await FLUXIA_API.aiGenerateReport(
          subs.map(s => ({
            id: s.id,
            status: s.status,
            category: s.category || 'General',
            submittedAt: s.submittedAt,
            reviewedAt: s.reviewedAt,
            rejectionReason: s.rejectionReason,
            duplicateFlag: s.duplicateFlag,
            verification: s.verification || undefined
          })),
          formTitle,
          state.reportPeriod
        );
        state.aiReport = rep;
        state.reportGeneratedAt = nowStamp().slice(11);
        showToast('AI executive report generated!', 'lime');
        render();
      } catch (err) {
        showToast(err.message || 'AI report generation failed', 'pink');
      }
      return;
    }
    state.reportGeneratedAt = nowStamp().slice(11);
    showToast('AI executive report refreshed!', 'lime');
    render();
  });

  const inviteBtn = document.getElementById('open-invite-modal');
  if (inviteBtn) inviteBtn.addEventListener('click', openInviteModal);
}

function openInviteModal() {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div class="neo-card bg-white max-w-md w-full p-6 page-enter">
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-xl font-bold">Create Organization Reviewer</h3>
          <button id="close-invite-modal" class="w-8 h-8 rounded-full border-2 border-[#111] flex items-center justify-center"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <form id="invite-user-form" class="space-y-3.5">
          <div>
            <label class="block text-xs font-bold mb-1">Full Name</label>
            <input id="inv-name" required type="text" class="neo-input w-full px-3 py-2 text-sm" placeholder="Neha Kapoor" />
          </div>
          <div>
            <label class="block text-xs font-bold mb-1">Email</label>
            <input id="inv-email" required type="email" class="neo-input w-full px-3 py-2 text-sm" placeholder="neha@org.com" />
          </div>
          <div>
            <label class="block text-xs font-bold mb-1">Password (min 8 chars)</label>
            <input id="inv-password" required minlength="8" type="password" class="neo-input w-full px-3 py-2 text-sm" placeholder="ReviewerPass123!" />
          </div>
          <button type="submit" class="neo-pill w-full bg-[#FF4FA3] text-white py-2.5 text-sm font-bold mt-2">Create Reviewer Account</button>
        </form>
      </div>
    </div>
  `;
  if (typeof lucide !== 'undefined') lucide.createIcons();
  document.getElementById('close-invite-modal').addEventListener('click', () => { root.innerHTML = ''; });
  document.getElementById('invite-user-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('inv-name').value.trim();
    const email = document.getElementById('inv-email').value.trim();
    const password = document.getElementById('inv-password').value;

    if (isLiveMode()) {
      try {
        const created = await FLUXIA_API.createReviewer(name, email, password);
        state.users.push({
          id: created.id,
          name: created.name,
          email: created.email,
          role: created.role || 'REVIEWER',
          status: 'ACTIVE',
          joined: nowStamp().slice(0, 10)
        });
        root.innerHTML = '';
        showToast(`Reviewer ${created.name} created!`, 'lime');
        render();
      } catch (err) {
        showToast(err.message || 'Failed to create reviewer', 'pink');
      }
      return;
    }

    state.users.push({ id: 'u-' + (Date.now()%10000), name, email, role: 'REVIEWER', status: 'ACTIVE', openCases: 0, joined: nowStamp().slice(0, 10) });
    addAudit('USER_ADDED', email, `Added ${name} as REVIEWER`);
    root.innerHTML = '';
    showToast(`Added ${name} (REVIEWER)`, 'lime');
    render();
  });
}

// Boot
(function boot() {
  const urlInvite = new URLSearchParams(window.location.search).get('invite');
  if (urlInvite) state.inviteTokenParam = urlInvite;
  if (isLiveMode()) {
    resetWorkspaceState(false);
    const storedUser = window.FLUXIA_API.getStoredUser();
    const token = window.FLUXIA_API.getAuthToken();
    if (storedUser && token) {
      state.user = storedUser;
      syncBackendData();
    }
  } else {
    resetWorkspaceState(true);
    state.user = state.users.find(u => u.role === 'ADMIN') || state.users[0];
  }
  state.route = window.location.hash || '#/';
  render();
})();
