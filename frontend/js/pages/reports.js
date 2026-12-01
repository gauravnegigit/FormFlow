function renderReportsPage() {
  const subs = state.reportFormId === 'ALL'
    ? state.submissions
    : state.submissions.filter(s => s.formId === state.reportFormId);

  const approved = subs.filter(s => s.status === 'APPROVED').length;
  const rejected = subs.filter(s => s.status === 'REJECTED').length;
  const decided = approved + rejected;
  const approvalRate = decided ? Math.round((approved / decided) * 100) : 0;
  const pending = subs.filter(s => s.status === 'PENDING').length;
  const dups = subs.filter(s => s.duplicateFlag).length;
  const nar = state.aiReport?.narrative;

  const content = `
    <div class="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
      <div>
        <div class="text-xs font-bold uppercase tracking-widest text-neutral-500 mb-1">● POST /api/ai/generate-report</div>
        <h1 class="text-3xl font-bold">AI Analytics & <span class="highlight-pill">Executive Report</span></h1>
      </div>
      <div class="flex flex-wrap gap-2 items-center">
        <select id="report-form-select" class="neo-input px-3 py-2 text-xs font-bold">
          <option value="ALL">All Forms</option>
          ${state.forms.map(f => `<option value="${f.id}" ${state.reportFormId === f.id ? 'selected' : ''}>${esc(f.title)}</option>`).join('')}
        </select>
        <button id="export-csv-btn" class="neo-btn-sm bg-white hover:bg-[#8FE3FF] px-3.5 py-2 text-xs font-bold flex items-center gap-1.5">
          <i data-lucide="download" class="w-3.5 h-3.5"></i> Export CSV
        </button>
        <button id="regen-report-btn" class="neo-pill bg-[#FF4FA3] text-white px-4 py-2 text-xs font-bold flex items-center gap-1.5">
          <i data-lucide="sparkles" class="w-4 h-4"></i> Generate AI Report
        </button>
      </div>
    </div>

    <!-- KPI Strip -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-7">
      <div class="neo-card bg-white p-4"><div class="text-xs font-bold text-neutral-500">Total Volume</div><div class="text-3xl font-display font-bold mt-1">${subs.length}</div></div>
      <div class="neo-card bg-[#D7F542] p-4"><div class="text-xs font-bold">Approval Rate</div><div class="text-3xl font-display font-bold mt-1">${approvalRate}%</div></div>
      <div class="neo-card bg-[#FFD166] p-4"><div class="text-xs font-bold">Active Backlog</div><div class="text-3xl font-display font-bold mt-1">${pending}</div></div>
      <div class="neo-card bg-[#FFD6E8] p-4"><div class="text-xs font-bold">Duplicates Flagged</div><div class="text-3xl font-display font-bold mt-1">${dups}</div></div>
    </div>

    <!-- Charts Row -->
    <div class="grid lg:grid-cols-2 gap-6 mb-7">
      <div class="neo-card bg-white p-5">
        <h2 class="font-bold text-base mb-3">Submission Status Distribution</h2>
        <div class="relative h-72"><canvas id="status-chart"></canvas></div>
      </div>
      <div class="neo-card bg-white p-5">
        <h2 class="font-bold text-base mb-3">Submissions by Category</h2>
        <div class="relative h-72"><canvas id="category-chart"></canvas></div>
      </div>
    </div>

    <!-- AI Narrative Card -->
    <div class="neo-card bg-[#111] text-white p-6 sm:p-7">
      <div class="flex items-center justify-between gap-2 mb-4">
        <span class="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#D7F542] text-[#111]">AI Narrative Synthesis</span>
        <span class="text-xs text-neutral-400">Updated ${esc(state.reportGeneratedAt)}</span>
      </div>
      <p class="text-base leading-relaxed text-neutral-100 mb-6">
        ${nar
          ? esc(nar.executiveSummary || nar.executive_summary || '')
          : (subs.length
            ? `Across <strong>${subs.length}</strong> tracked submissions, the decided approval rate stands at <strong>${approvalRate}%</strong> with <strong>${pending}</strong> item(s) awaiting review. Click "Generate AI Report" to synthesize live insights from your submissions.`
            : `No submissions recorded yet for this filter. Once responses arrive, KPIs, charts, and AI executive summaries will populate here.`)}
      </p>
      <div class="grid md:grid-cols-2 gap-4">
        <div class="bg-white/10 border border-white/20 rounded-2xl p-4">
          <div class="text-xs font-bold uppercase tracking-wider text-[#FF4FA3] mb-2">Top Common Issues</div>
          <ul class="text-sm space-y-1.5 text-neutral-200 list-disc pl-4">
            ${nar && (nar.commonIssues || nar.common_issues || []).length
              ? (nar.commonIssues || nar.common_issues).map(ci => `<li><strong>${esc(ci.theme)} (${esc(ci.count)}):</strong> ${esc(ci.description)}</li>`).join('')
              : `<li>No common issues generated yet.</li>`}
          </ul>
        </div>
        <div class="bg-white/10 border border-white/20 rounded-2xl p-4">
          <div class="text-xs font-bold uppercase tracking-wider text-[#8FE3FF] mb-2">Actionable Recommendations</div>
          <ul class="text-sm space-y-1.5 text-neutral-200 list-disc pl-4">
            ${nar && (nar.recommendations || []).length
              ? nar.recommendations.map(rec => `<li>${esc(rec)}</li>`).join('')
              : `<li>Click "Generate AI Report" to compute AI recommendations.</li>`}
          </ul>
        </div>
      </div>
    </div>
  `;
  return renderAppShell('reports', content);
}

// PAGE 11: REVIEWERS & ROLES (#/admin/users)


function mountCharts() {
  state.charts.forEach(c => { try { c.destroy(); } catch (e) {} });
  state.charts = [];

  const statusCanvas = document.getElementById('status-chart');
  const catCanvas = document.getElementById('category-chart');
  if (!statusCanvas || !catCanvas || typeof Chart === 'undefined') return;

  const subs = state.reportFormId === 'ALL'
    ? state.submissions
    : state.submissions.filter(s => s.formId === state.reportFormId);

  const statusKeys = ['PENDING', 'APPROVED', 'REJECTED'];
  const statusCounts = statusKeys.map(k => subs.filter(s => s.status === k).length);

  state.charts.push(new Chart(statusCanvas, {
    type: 'doughnut',
    data: {
      labels: statusKeys.map(k => STATUS_META[k].label),
      datasets: [{
        data: statusCounts,
        backgroundColor: ['#FFD166', '#D7F542', '#FF4FA3'],
        borderColor: '#111111',
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { font: { family: 'Inter', weight: 'bold' }, color: '#111' } } }
    }
  }));

  const catMap = {};
  subs.forEach(s => { const k = s.category || 'General'; catMap[k] = (catMap[k] || 0) + 1; });

  state.charts.push(new Chart(catCanvas, {
    type: 'bar',
    data: {
      labels: Object.keys(catMap),
      datasets: [{
        label: 'Submissions',
        data: Object.values(catMap),
        backgroundColor: '#8FE3FF',
        borderColor: '#111111',
        borderWidth: 2,
        borderRadius: 10
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, ticks: { stepSize: 1, color: '#111' }, grid: { color: '#eee' } },
        x: { ticks: { color: '#111', font: { weight: 'bold' } }, grid: { display: false } }
      },
      plugins: { legend: { display: false } }
    }
  }));
}

// MASTER RENDER & EVENT BINDING

