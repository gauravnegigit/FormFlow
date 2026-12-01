function buildFlowEdgesSvg(nodes, edges = [], measureDom = false) {
  let paths = '';
  let labels = '';
  const edgeList = Array.isArray(edges) ? edges : [];

  const getBox = (n) => {
    const isOut = n.kind.startsWith('outcome_');
    let w = isOut ? 150 : 240;
    let h = isOut ? 44 : 108;
    if (measureDom) {
      const el = document.querySelector(`[data-flow-node="${n.id}"]`);
      if (el && el.offsetWidth && el.offsetHeight) {
        w = el.offsetWidth;
        h = el.offsetHeight;
      }
    }
    return { x: n.x, w, h, cx: n.x + w / 2, top: n.y, bottom: n.y + h };
  };

  const makeCurve = (x1, y1, x2, y2) => {
    const leadOut = 14;
    const leadIn = 14;
    const sy = y1 + leadOut;
    const ey = y2 - leadIn;
    const dy = Math.max(36, Math.abs(ey - sy) * 0.55);
    return `M ${x1} ${y1} L ${x1} ${sy} C ${x1} ${sy + dy}, ${x2} ${ey - dy}, ${x2} ${ey} L ${x2} ${y2}`;
  };

  edgeList.forEach(edge => {
    const src = nodes.find(n => n.id === edge.source);
    const tgt = nodes.find(n => n.id === edge.target);
    if (!src || !tgt) return;

    const a = getBox(src);
    const b = getBox(tgt);
    const branch = (edge.branch || edge.label || '').toString().toUpperCase();
    const isRule = src.kind === 'rule';
    const x1 = isRule
      ? (branch === 'TRUE' ? a.x + a.w * 0.28 : (branch === 'FALSE' ? a.x + a.w * 0.72 : a.cx))
      : a.cx;
    const d = makeCurve(x1, a.bottom, b.cx, b.top - 2);
    const isSelected = state.selectedEdgeId === edge.id;
    const strokeCol = isSelected ? '#FF4FA3' : (branch === 'FALSE' ? '#FF4FA3' : '#111111');
    const marker = (isSelected || branch === 'FALSE') ? 'url(#flow-arrow-pink)' : 'url(#flow-arrow)';

    paths += `<circle cx="${x1}" cy="${a.bottom}" r="4" fill="${strokeCol}" style="pointer-events:none;" />`;
    paths += `<path d="${d}" fill="none" stroke="${strokeCol}" stroke-width="${isSelected ? '3.5' : '2.25'}" marker-end="${marker}" style="pointer-events:none;" />`;
    paths += `<path data-select-edge="${esc(edge.id)}" d="${d}" fill="none" stroke="transparent" stroke-width="16" style="pointer-events:stroke;cursor:pointer;" />`;

    const mx = (x1 + b.cx) / 2;
    const my = (a.bottom + b.top) / 2;
    const badgeLbl = branch || (isSelected ? 'Selected' : '→');
    const badgeBg = isSelected ? '#FF4FA3' : (branch === 'TRUE' ? '#D7F542' : (branch === 'FALSE' ? '#FFD6E8' : '#FFFFFF'));
    const badgeTxt = isSelected ? '#FFFFFF' : '#111111';
    labels += `
      <g data-select-edge="${esc(edge.id)}" transform="translate(${mx - 28}, ${my - 12})" style="pointer-events:all;cursor:pointer;">
        <rect width="56" height="24" rx="12" fill="${badgeBg}" stroke="#111111" stroke-width="${isSelected ? '2.2' : '1.5'}" />
        <text x="28" y="15.5" text-anchor="middle" font-size="10.5" font-weight="800" fill="${badgeTxt}" font-family="Inter, sans-serif">${esc(badgeLbl)}</text>
      </g>`;
  });

  return `
    <svg id="flow-svg-layer" style="position:absolute;top:0;left:0;width:1px;height:1px;overflow:visible;pointer-events:none;">
      <defs>
        <marker id="flow-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#111111" />
        </marker>
        <marker id="flow-arrow-pink" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#FF4FA3" />
        </marker>
      </defs>
      ${paths}
      ${labels}
    </svg>
  `;
}

function refreshFlowEdgesDom(formId) {
  const form = getFormById(formId);
  const svgWrap = document.getElementById('flow-svg-layer');
  if (!form || !svgWrap || !form.workflow?.nodes) return;
  const temp = document.createElement('div');
  temp.innerHTML = buildFlowEdgesSvg(form.workflow.nodes, form.workflow.edges || [], true);
  svgWrap.replaceWith(temp.firstElementChild);
}

function renderWorkflowDragStudio(form) {
  const nodes = ensureFlowNodes(form);
  const edges = Array.isArray(form.workflow?.edges) ? form.workflow.edges : [];
  const reviewers = isLiveMode()
    ? state.users.filter(u => u.role === 'REVIEWER')
    : state.users.filter(u => u.role === 'ADMIN' || u.role === 'SUPER_ADMIN');
  if (!state.selectedNodeId || !nodes.some(n => n.id === state.selectedNodeId)) {
    state.selectedNodeId = nodes.find(n => n.kind === 'stage')?.id || nodes[0]?.id;
  }
  const selectedNode = nodes.find(n => n.id === state.selectedNodeId);
  const selectedEdge = state.selectedEdgeId ? edges.find(e => e.id === state.selectedEdgeId) : null;
  const connSrc = state.connectingFrom ? nodes.find(n => n.id === state.connectingFrom.sourceId) : null;

  const nodeTag = (kind) => {
    if (kind === 'trigger') return { label: 'START', bg: '#111111', text: '#FFFFFF', sub: '#D7F542' };
    if (kind === 'ai_ocr') return { label: 'AI OCR · /ai/verify-document', bg: '#D7F542', text: '#111111', sub: '#111111' };
    if (kind === 'dup_guard') return { label: 'DUPLICATE GUARD', bg: '#FFD166', text: '#111111', sub: '#111111' };
    if (kind === 'rule') return { label: 'CONDITION', bg: '#8FE3FF', text: '#111111', sub: '#111111' };
    return { label: 'REVIEWER STAGE', bg: '#FFFFFF', text: '#111111', sub: '#525252' };
  };

  const edgeTargetLabel = (srcId, branch = '') => {
    const norm = (branch || '').toUpperCase();
    const found = edges.find(e => e.source === srcId && ((e.branch || e.label || '').toUpperCase() === norm));
    if (!found) return 'Unlinked';
    return nodes.find(n => n.id === found.target)?.label || found.target;
  };

  return `
    <!-- Flow editor toolbar -->
    <div class="neo-card bg-white p-4 mb-5 flex flex-wrap items-center justify-between gap-3">
      <div>
        <div class="flex items-center gap-2 flex-wrap">
          <h2 class="text-xl font-bold">Visual Flow Editor — ${esc(form.title)} ${form.workflow?.versionStatus === 'PUBLISHED' ? `<span class="text-xs px-2 py-0.5 rounded-full border border-[#111] bg-[#D7F542] ml-1">PUBLISHED (Active)</span>` : (form.workflow?.versionStatus === 'DRAFT' ? `<span class="text-xs px-2 py-0.5 rounded-full border border-[#111] bg-[#FFD166] ml-1">DRAFT (Not Active — Publish!)</span>` : (isLiveMode() ? `<span class="text-xs px-2 py-0.5 rounded-full border border-[#111] bg-[#FFD6E8] ml-1">UNSAVED (Click Validate &amp; Publish)</span>` : ''))}</h2>
          <button data-nav="#/help" title="Workflow Guide" class="w-6 h-6 rounded-full border-2 border-[#111] bg-white text-xs font-bold hover:bg-[#D7F542]">?</button>
        </div>
        <p class="text-xs text-neutral-500">Drag nodes to move, click node ports (<strong>Connect / TRUE → / FALSE →</strong>) to wire arrows, or click any arrow badge to re-target or delete.</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" data-add-flow-node="rule" data-form-id="${form.id}" class="neo-btn-sm bg-[#8FE3FF] px-3 py-2 text-xs font-bold">+ Condition</button>
        <button type="button" data-add-flow-node="stage" data-form-id="${form.id}" class="neo-btn-sm bg-white px-3 py-2 text-xs font-bold">+ Reviewer Stage</button>
        <button id="save-wf-btn" data-form-id="${form.id}" class="neo-pill bg-[#111] text-white px-4 py-2 text-xs font-bold flex items-center gap-1.5">
          <i data-lucide="save" class="w-3.5 h-3.5 text-[#D7F542]"></i> Save Draft
        </button>
        <button id="publish-wf-btn" data-form-id="${form.id}" class="neo-pill bg-[#D7F542] text-[#111] px-4 py-2 text-xs font-bold flex items-center gap-1.5">
          <i data-lucide="check-circle" class="w-3.5 h-3.5"></i> Validate &amp; Publish
        </button>
      </div>
    </div>

    ${connSrc ? `
      <div class="neo-card bg-[#D7F542] px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-2">
        <div class="text-xs sm:text-sm font-bold text-[#111]">
          Connecting from <span class="underline">${esc(connSrc.label)}</span>${state.connectingFrom.branch ? ` (${esc(state.connectingFrom.branch)} branch)` : ''} — click any target node on the canvas!
        </div>
        <button type="button" id="cancel-connect-btn" class="neo-btn-sm bg-white px-3 py-1 text-xs font-bold">Cancel</button>
      </div>
    ` : ''}

    <!-- AI Workflow Generator Strip (/ai/generate-workflow) -->
    <div class="neo-card bg-[#111] text-white p-3.5 mb-5 flex flex-col md:flex-row gap-2.5 items-center">
      <div class="flex items-center gap-2 text-xs font-bold text-[#D7F542] shrink-0">
        <i data-lucide="sparkles" class="w-4 h-4"></i> POST /api/ai/generate-workflow:
      </div>
      <input id="wf-ai-prompt" type="text" class="neo-input flex-1 w-full px-3.5 py-2 text-xs sm:text-sm text-[#111]" placeholder="e.g. Route amount >= 50000 to senior reviewer first, then compliance reviewer..." />
      <button id="wf-ai-btn" data-form-id="${form.id}" class="neo-pill bg-[#FF4FA3] text-white px-4 py-2 text-xs font-bold shrink-0">Generate Graph</button>
    </div>

    <!-- Split Layout: Dot-Grid Canvas (Left) + Node & Arrow Inspector (Right) -->
    <div class="grid lg:grid-cols-12 gap-5 items-start">
      <!-- Infinite Dot-Grid Graph Canvas -->
      <div class="lg:col-span-8 neo-card overflow-hidden bg-white relative">
        <div id="flow-canvas" data-form-id="${form.id}" class="flow-canvas w-full" style="height: 600px; background-position: ${state.flowCam.panX}px ${state.flowCam.panY}px; background-size: ${22 * state.flowCam.zoom}px ${22 * state.flowCam.zoom}px;">
          <div id="flow-world" class="flow-world" style="transform: translate(${state.flowCam.panX}px, ${state.flowCam.panY}px) scale(${state.flowCam.zoom});">
            ${buildFlowEdgesSvg(nodes, edges, false)}

            ${nodes.map(n => {
              const selected = n.id === state.selectedNodeId;
              const canReceiveConnect = state.connectingFrom && state.connectingFrom.sourceId !== n.id && n.kind !== 'trigger';
              if (n.kind === 'outcome_approved' || n.kind === 'outcome_rejected') {
                const isApp = n.kind === 'outcome_approved';
                return `
                  <div data-flow-node="${n.id}" data-form-id="${form.id}" class="flow-outcome rounded-full border-2 border-[#111] px-5 py-2.5 text-center font-bold text-sm ${selected ? 'flow-node-selected' : ''} ${canReceiveConnect ? 'ring-4 ring-[#FF4FA3] cursor-crosshair' : ''}" style="left:${n.x}px;top:${n.y}px;background:${isApp ? '#111111' : '#FFFFFF'};color:${isApp ? '#D7F542' : '#111111'};box-shadow:3px 3px 0 #111;">
                    ${esc(n.label)}
                  </div>
                `;
              }
              const style = nodeTag(n.kind);
              const assigneeName = n.assigneeId ? getUserById(n.assigneeId).name : '';
              const isConnectingTrue = state.connectingFrom?.sourceId === n.id && state.connectingFrom?.branch === 'TRUE';
              const isConnectingFalse = state.connectingFrom?.sourceId === n.id && state.connectingFrom?.branch === 'FALSE';
              const isConnectingDefault = state.connectingFrom?.sourceId === n.id && !state.connectingFrom?.branch;
              return `
                <div data-flow-node="${n.id}" data-form-id="${form.id}" class="flow-node rounded-2xl border-2 border-[#111] p-3.5 ${selected ? 'flow-node-selected' : ''} ${canReceiveConnect ? 'ring-4 ring-[#FF4FA3] cursor-crosshair' : ''}" style="left:${n.x}px;top:${n.y}px;background:${style.bg};color:${style.text};box-shadow:4px 4px 0 #111;">
                  <div class="text-[10px] font-bold uppercase tracking-wider opacity-75 mb-1">${style.label}</div>
                  <div class="font-display font-bold text-sm leading-snug">${esc(n.label)}</div>
                  ${n.kind === 'trigger'
                    ? `<div class="text-[11px] opacity-80 mt-1 truncate">${esc(form.title)}</div>`
                    : n.kind === 'rule'
                      ? `<div class="flow-rule-summary text-[11px] font-semibold mt-1">If ${esc(n.field || 'field')} ${esc(n.operator || 'EQUALS')} ${esc(n.value || '')}</div>`
                      : `<div class="text-[11px] opacity-80 mt-1">Reviewer: <strong>${esc(assigneeName || 'Select in Inspector')}</strong></div>`
                  }
                  <div class="mt-2.5 pt-2 border-t ${n.kind === 'trigger' ? 'border-white/25' : 'border-black/15'} flex flex-wrap gap-1.5">
                    ${n.kind === 'rule' ? `
                      <button type="button" data-connect-from="${n.id}" data-connect-branch="TRUE" title="Current: ${esc(edgeTargetLabel(n.id, 'TRUE'))}" class="px-2 py-0.5 rounded-full text-[10px] font-bold border border-[#111] ${isConnectingTrue ? 'bg-[#FF4FA3] text-white' : 'bg-[#D7F542] text-[#111]'}">TRUE →</button>
                      <button type="button" data-connect-from="${n.id}" data-connect-branch="FALSE" title="Current: ${esc(edgeTargetLabel(n.id, 'FALSE'))}" class="px-2 py-0.5 rounded-full text-[10px] font-bold border border-[#111] ${isConnectingFalse ? 'bg-[#FF4FA3] text-white' : 'bg-[#FFD6E8] text-[#111]'}">FALSE →</button>
                    ` : `
                      <button type="button" data-connect-from="${n.id}" data-connect-branch="" title="Current: ${esc(edgeTargetLabel(n.id, ''))}" class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${n.kind === 'trigger' ? 'border-white/70 bg-white/15 text-[#D7F542]' : 'border-[#111] bg-[#FDF7F4] text-[#111]'} ${isConnectingDefault ? '!bg-[#FF4FA3] !text-white' : ''}">→ Connect</button>
                    `}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
        <!-- Infinite Canvas Zoom & Pan Controls -->
        <div class="absolute bottom-3 right-3 z-20 flex items-center gap-1 bg-white border-2 border-[#111] rounded-full px-2 py-1" style="box-shadow: 3px 3px 0 #111;">
          <button type="button" id="flow-zoom-out" class="w-7 h-7 rounded-full hover:bg-[#FDF7F4] font-bold text-sm flex items-center justify-center" title="Zoom Out">−</button>
          <span id="flow-zoom-label" class="text-xs font-mono font-bold px-1.5 min-w-[44px] text-center">${Math.round(state.flowCam.zoom * 100)}%</span>
          <button type="button" id="flow-zoom-in" class="w-7 h-7 rounded-full hover:bg-[#FDF7F4] font-bold text-sm flex items-center justify-center" title="Zoom In">+</button>
          <span class="w-px h-4 bg-neutral-300 mx-0.5"></span>
          <button type="button" id="flow-fit-view" data-form-id="${form.id}" class="px-2.5 py-1 rounded-full hover:bg-[#D7F542] text-[11px] font-bold" title="Fit all nodes">Fit</button>
        </div>
        <div class="absolute top-3 left-3 z-20 pointer-events-none bg-white/90 border border-[#111] rounded-full px-3 py-1 text-[11px] font-semibold text-neutral-700">
          Drag canvas to pan · Scroll to zoom · Click arrow badges or ports to rewire
        </div>
      </div>

      <!-- Node & Arrow Inspector -->
      <div class="lg:col-span-4 space-y-4">
        ${selectedEdge ? `
          <div class="neo-card bg-[#FFD6E8] p-5">
            <div class="flex items-center justify-between mb-3">
              <div class="text-xs font-bold uppercase tracking-wider text-[#111]">Selected Arrow / Edge</div>
              <button type="button" id="clear-edge-sel-btn" class="text-xs font-bold underline">Close</button>
            </div>
            <div class="text-xs font-semibold mb-3">
              From: <strong>${esc(nodes.find(n => n.id === selectedEdge.source)?.label || selectedEdge.source)}</strong>
              ${selectedEdge.branch ? `<span class="ml-1 px-2 py-0.5 rounded-full bg-white border border-[#111] font-bold">${esc(selectedEdge.branch)}</span>` : ''}
            </div>
            <div class="mb-3">
              <label class="block text-xs font-bold mb-1">Points To Target Node</label>
              <select id="edge-insp-target" data-form-id="${form.id}" data-edge-id="${esc(selectedEdge.id)}" class="neo-input w-full px-3 py-2 text-xs font-bold bg-white">
                ${nodes.filter(n => n.id !== selectedEdge.source && n.kind !== 'trigger').map(n => `
                  <option value="${esc(n.id)}" ${selectedEdge.target === n.id ? 'selected' : ''}>${esc(n.label)}</option>
                `).join('')}
              </select>
            </div>
            <button type="button" id="delete-flow-edge-btn" data-form-id="${form.id}" data-edge-id="${esc(selectedEdge.id)}" class="neo-btn-sm w-full bg-[#FF4FA3] text-white py-2 text-xs font-bold">Delete Arrow</button>
          </div>
        ` : ''}

        <div class="neo-card bg-white p-5">
          <div class="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-4">Node Inspector</div>
          ${selectedNode ? `
            <div class="space-y-4">
              <div>
                <label class="block text-xs font-bold mb-1">Label</label>
                <input id="node-insp-label" data-form-id="${form.id}" data-node-id="${selectedNode.id}" type="text" value="${esc(selectedNode.label)}" class="neo-input w-full px-3 py-2 text-sm font-semibold" />
              </div>

              ${selectedNode.kind === 'stage' ? `
                <div>
                  <label class="block text-xs font-bold mb-1">Assigned Reviewer</label>
                  ${reviewers.length ? `
                    <select id="node-insp-assignee" data-form-id="${form.id}" data-node-id="${selectedNode.id}" class="neo-input w-full px-3 py-2 text-sm font-semibold">
                      ${reviewers.map(r => `<option value="${r.id}" ${selectedNode.assigneeId === r.id ? 'selected' : ''}>${esc(r.name)} (${r.role})</option>`).join('')}
                    </select>
                  ` : `<p class="text-xs text-[#FF4FA3] font-semibold">No reviewers yet — add one in Reviewers page.</p>`}
                </div>
              ` : ''}

              ${selectedNode.kind === 'rule' ? `
                <div class="pt-3 border-t-2 border-dashed border-neutral-200 space-y-2.5">
                  <div class="text-xs font-bold uppercase tracking-wider text-neutral-500">Routing Condition</div>
                  <select id="node-insp-field" data-form-id="${form.id}" data-node-id="${selectedNode.id}" class="neo-input w-full px-3 py-2 text-xs font-bold">
                    ${form.fields.map(f => `<option value="${esc(f.id)}" ${selectedNode.field === f.id ? 'selected' : ''}>${esc(f.label)} (${esc(f.type)})</option>`).join('')}
                  </select>
                  <div class="grid grid-cols-2 gap-2">
                    <select id="node-insp-op" data-form-id="${form.id}" data-node-id="${selectedNode.id}" class="neo-input px-2.5 py-1.5 text-xs font-bold">
                      <option value="EQUALS" ${mapUiOperatorToBackend(selectedNode.operator) === 'EQUALS' ? 'selected' : ''}>EQUALS</option>
                      <option value="NOT_EQUALS" ${mapUiOperatorToBackend(selectedNode.operator) === 'NOT_EQUALS' ? 'selected' : ''}>NOT_EQUALS</option>
                      <option value="GREATER_THAN" ${mapUiOperatorToBackend(selectedNode.operator) === 'GREATER_THAN' ? 'selected' : ''}>GREATER_THAN</option>
                      <option value="GREATER_THAN_OR_EQUAL" ${mapUiOperatorToBackend(selectedNode.operator) === 'GREATER_THAN_OR_EQUAL' ? 'selected' : ''}>GREATER_THAN_OR_EQUAL</option>
                      <option value="LESS_THAN" ${mapUiOperatorToBackend(selectedNode.operator) === 'LESS_THAN' ? 'selected' : ''}>LESS_THAN</option>
                      <option value="LESS_THAN_OR_EQUAL" ${mapUiOperatorToBackend(selectedNode.operator) === 'LESS_THAN_OR_EQUAL' ? 'selected' : ''}>LESS_THAN_OR_EQUAL</option>
                      <option value="CONTAINS" ${mapUiOperatorToBackend(selectedNode.operator) === 'CONTAINS' ? 'selected' : ''}>CONTAINS</option>
                      <option value="IS_NOT_EMPTY" ${mapUiOperatorToBackend(selectedNode.operator) === 'IS_NOT_EMPTY' ? 'selected' : ''}>IS_NOT_EMPTY</option>
                      <option value="IS_EMPTY" ${mapUiOperatorToBackend(selectedNode.operator) === 'IS_EMPTY' ? 'selected' : ''}>IS_EMPTY</option>
                    </select>
                    <input id="node-insp-val" data-form-id="${form.id}" data-node-id="${selectedNode.id}" type="text" value="${esc(selectedNode.value || '')}" class="neo-input px-2.5 py-1.5 text-xs" placeholder="Value" />
                  </div>
                </div>
              ` : ''}

              ${!selectedNode.kind.startsWith('outcome_') ? `
                <div class="pt-3 border-t-2 border-dashed border-neutral-200 space-y-2.5">
                  <div class="text-xs font-bold uppercase tracking-wider text-neutral-500">Outgoing Arrows</div>
                  ${selectedNode.kind === 'rule' ? `
                    ${['TRUE', 'FALSE'].map(br => {
                      const edge = edges.find(e => e.source === selectedNode.id && ((e.branch || '').toUpperCase() === br));
                      return `
                        <div>
                          <label class="block text-[11px] font-bold mb-1">${br} Branch →</label>
                          <select data-node-edge-branch="${br}" data-form-id="${form.id}" data-source-id="${selectedNode.id}" class="neo-input w-full px-2.5 py-1.5 text-xs font-semibold">
                            <option value="">-- Select Target --</option>
                            ${nodes.filter(n => n.id !== selectedNode.id && n.kind !== 'trigger').map(n => `
                              <option value="${esc(n.id)}" ${edge?.target === n.id ? 'selected' : ''}>${esc(n.label)}</option>
                            `).join('')}
                          </select>
                        </div>
                      `;
                    }).join('')}
                  ` : `
                    ${(() => {
                      const edge = edges.find(e => e.source === selectedNode.id && !(e.branch || '').trim());
                      return `
                        <div>
                          <label class="block text-[11px] font-bold mb-1">Next Step →</label>
                          <select data-node-edge-branch="" data-form-id="${form.id}" data-source-id="${selectedNode.id}" class="neo-input w-full px-2.5 py-1.5 text-xs font-semibold">
                            <option value="">-- Select Target --</option>
                            ${nodes.filter(n => n.id !== selectedNode.id && n.kind !== 'trigger').map(n => `
                              <option value="${esc(n.id)}" ${edge?.target === n.id ? 'selected' : ''}>${esc(n.label)}</option>
                            `).join('')}
                          </select>
                        </div>
                      `;
                    })()}
                  `}
                </div>
              ` : ''}

              <div class="text-[11px] font-mono text-neutral-500 bg-[#FDF7F4] border border-neutral-300 rounded-xl px-3 py-2">
                Position: x=${Math.round(selectedNode.x)}, y=${Math.round(selectedNode.y)}
              </div>

              ${selectedNode.kind !== 'trigger' && !selectedNode.kind.startsWith('outcome_') ? `
                <button id="remove-flow-node-btn" data-form-id="${form.id}" data-node-id="${selectedNode.id}" class="neo-btn-sm w-full bg-white hover:bg-[#FF4FA3] hover:text-white py-2.5 text-xs font-bold flex items-center justify-center gap-1.5">
                  <i data-lucide="trash-2" class="w-4 h-4"></i> Remove Node
                </button>
              ` : `<p class="text-xs text-neutral-500">START and END nodes stay anchored in the DAG.</p>`}
            </div>
          ` : `<p class="text-sm text-neutral-500">Click any node or arrow on the dot-grid canvas to inspect and edit it.</p>`}
        </div>
      </div>
    </div>
  `;
}

function renderFormBuilder(formId) {
  const form = getFormById(formId) || state.forms[0];
  if (!form) {
    return renderAppShell('home', `
      <div class="neo-card bg-white p-8 text-center max-w-lg mx-auto my-8">
        <h2 class="text-2xl font-bold mb-2">No form selected yet</h2>
        <p class="text-sm text-neutral-600 mb-5">Create a new form or generate an AI draft from the Forms home screen.</p>
        <button data-nav="#/home" class="neo-pill bg-[#D7F542] px-5 py-2.5 text-sm font-bold">Back to Forms →</button>
      </div>
    `);
  }
  if (!state.selectedFieldId || !form.fields.some(f => f.id === state.selectedFieldId)) {
    state.selectedFieldId = form.fields[0]?.id || null;
  }
  const selectedField = form.fields.find(f => f.id === state.selectedFieldId);
  const isWfTab = state.builderTab === 'workflow';
  const live = isLiveMode();
  const statusBg = form.isUnsavedAiDraft ? 'bg-[#8FE3FF]' : (form.status === 'PUBLISHED' ? 'bg-[#D7F542]' : (form.status === 'CLOSED' ? 'bg-neutral-200' : 'bg-[#FFD166]'));

  const content = `
    ${form.isUnsavedAiDraft ? `
      <div class="neo-card bg-[#8FE3FF] px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-2">
        <div class="text-xs sm:text-sm font-bold text-[#111]">
          Unsaved AI Preview — Review or adjust fields below, then click <strong>Save Draft</strong> or <strong>Publish Form</strong> to store in ${live ? 'MySQL' : 'Sandbox'}.
        </div>
        <button data-delete-form="${esc(form.id)}" class="neo-btn-sm bg-white px-3 py-1 text-xs font-bold">Discard Preview</button>
      </div>
    ` : ''}

    <!-- Builder Top Toolbar -->
    <div class="neo-card bg-white p-4 mb-5 flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3 flex-1 min-w-[200px]">
        <input id="builder-title-input" data-form-id="${form.id}" type="text" value="${esc(form.title)}" class="font-display font-bold text-xl bg-transparent border-b-2 border-dashed border-[#111]/40 focus:border-[#111] focus:outline-none px-1 py-0.5 flex-1 min-w-0" />
        <span class="text-xs font-bold px-2.5 py-1 rounded-full border-2 border-[#111] shrink-0 ${statusBg}">${esc(form.isUnsavedAiDraft ? 'AI PREVIEW' : form.status)}</span>
      </div>

      <!-- Fields vs Workflow Drag-and-Drop Mode Toggle -->
      <div class="inline-flex items-center bg-[#FDF7F4] border-2 border-[#111] rounded-full p-1">
        <button data-builder-tab="fields" class="px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${!isWfTab ? 'bg-[#111] text-[#D7F542]' : 'text-[#111]'}">
          1. Fields (Drag &amp; Drop)
        </button>
        <button data-builder-tab="workflow" class="px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${isWfTab ? 'bg-[#111] text-[#D7F542]' : 'text-[#111]'}">
          2. Workflow Blocks (${form.workflow.stages.length})
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button data-nav="#/help" title="Form Builder Help" class="w-8 h-8 rounded-full border-2 border-[#111] bg-white text-xs font-bold hover:bg-[#D7F542]">?</button>
        ${live && form.status === 'PUBLISHED' ? `
          <button data-nav="#/f/${esc(form.slug)}" class="neo-btn-sm bg-[#8FE3FF] px-3 py-2 text-xs font-bold flex items-center gap-1.5">
            <i data-lucide="external-link" class="w-3.5 h-3.5"></i> Open Public Link
          </button>
          <button data-copy-text="${esc(buildPublicFormLink(form.slug))}" class="neo-btn-sm bg-white px-3 py-2 text-xs font-bold">Copy Link</button>
          <button data-close-form="${esc(form.id)}" class="neo-btn-sm bg-[#FFD166] px-3 py-2 text-xs font-bold">Close</button>
        ` : ''}
        ${form.status === 'DRAFT' || form.isUnsavedAiDraft ? `
          <button data-delete-form="${esc(form.id)}" class="neo-btn-sm bg-white hover:bg-[#FF4FA3] hover:text-white px-3 py-2 text-xs font-bold">Delete Draft</button>
          <button id="save-draft-btn" data-form-id="${form.id}" class="neo-btn-sm bg-[#FDF7F4] px-3.5 py-2 text-xs font-bold">
            Save Draft
          </button>
          <button id="publish-form-btn" data-form-id="${form.id}" class="neo-pill bg-[#FF4FA3] text-white px-4 py-2 text-xs font-bold">
            Publish Form
          </button>
        ` : ''}
      </div>
    </div>

    ${!isWfTab ? `
      <!-- AI Quick-Edit Field Bar -->
      <div class="neo-card bg-[#111] text-white p-3.5 mb-5 flex flex-col sm:flex-row gap-2.5 items-center">
        <span class="text-xs font-bold text-[#D7F542] shrink-0 flex items-center gap-1.5">
          <i data-lucide="wand-2" class="w-4 h-4"></i> Quick AI Field Edit:
        </span>
        <input id="builder-ai-add-input" type="text" class="neo-input flex-1 w-full px-3.5 py-2 text-xs sm:text-sm text-[#111]" placeholder="e.g. Add phone number and PDF resume upload..." />
        <button id="builder-ai-add-btn" data-form-id="${esc(form.id)}" type="button" class="neo-pill bg-[#D7F542] text-[#111] px-4 py-2 text-xs font-bold shrink-0">+ Add with AI</button>
      </div>
    ` : ''}



    ${isWfTab ? renderWorkflowDragStudio(form) : `
      <!-- 3-Panel Drag-and-Drop Field Studio -->
      <div class="grid lg:grid-cols-12 gap-5 items-start">
        <!-- Left: Draggable Field Palette -->
        <div class="lg:col-span-3 neo-card bg-white p-4">
          <div class="flex items-center justify-between mb-1">
            <div class="text-xs font-bold uppercase tracking-wider text-neutral-500">Field Palette</div>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#D7F542] border border-[#111]">Drag or Click</span>
          </div>
          <p class="text-[11px] text-neutral-500 mb-3">Drag any block onto the canvas or click to append.</p>
          <div class="grid grid-cols-2 lg:grid-cols-1 gap-2">
            ${BACKEND_FIELD_TYPES.map(ft => `
              <button type="button" draggable="true" data-drag-field-palette="${ft.type}" data-add-field="${ft.type}" data-form-id="${form.id}" class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border-2 border-[#111] bg-[#FDF7F4] hover:bg-[#D7F542] transition-colors text-left text-xs font-bold">
                <span class="flex items-center gap-2 min-w-0">
                  <span class="w-6 h-6 rounded-lg border border-[#111] flex items-center justify-center shrink-0" style="background:${ft.color};">
                    <i data-lucide="${ft.icon}" class="w-3.5 h-3.5"></i>
                  </span>
                  <span class="truncate">${ft.label}</span>
                </span>
                <i data-lucide="grip-vertical" class="w-3.5 h-3.5 opacity-50 shrink-0"></i>
              </button>
            `).join('')}
          </div>
        </div>

        <!-- Center: Droppable Live Canvas -->
        <div class="lg:col-span-5 space-y-3">
          <div id="field-drop-zone" data-field-drop-zone="${form.id}" class="neo-card bg-white p-5 transition-colors">
            <div class="mb-4 pb-4 border-b-2 border-dashed border-neutral-200">
              <div class="text-xs font-mono text-neutral-500 mb-1">/f/${esc(form.slug)}</div>
              <textarea id="builder-desc-input" data-form-id="${form.id}" rows="2" class="w-full text-sm text-neutral-700 bg-[#FDF7F4] border border-neutral-300 rounded-xl p-2.5 focus:outline-none focus:border-[#111]">${esc(form.description)}</textarea>
            </div>

            <div class="space-y-2.5">
              ${form.fields.map((field, idx) => {
                const active = field.id === state.selectedFieldId;
                return `
                  <div draggable="true" data-drag-canvas-field="${field.id}" data-field-idx="${idx}" data-form-id="${form.id}" data-select-field="${field.id}" class="p-3.5 rounded-2xl border-2 cursor-pointer transition-all ${active ? 'border-[#111] bg-[#D7F542]/30' : 'border-neutral-300 hover:border-[#111] bg-white'}" ${active ? 'style="box-shadow: 3px 3px 0 #111;"' : ''}>
                    <div class="flex items-center justify-between gap-2 mb-1.5">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="text-neutral-500 cursor-grab" title="Drag to reorder"><i data-lucide="grip-vertical" class="w-4 h-4"></i></span>
                        <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-[#111] text-white">${esc(field.type)}</span>
                        <span class="font-bold text-sm truncate">${esc(field.label)}${field.required ? ' <span class="text-[#FF4FA3]">*</span>' : ''}</span>
                      </div>
                      <div class="flex items-center gap-1 shrink-0">
                        <button type="button" data-move-field="${field.id}" data-dir="-1" data-form-id="${form.id}" class="p-1 rounded-lg hover:bg-white border border-transparent hover:border-[#111]" title="Move Up" ${idx === 0 ? 'disabled style="opacity:0.35"' : ''}>
                          <i data-lucide="arrow-up" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" data-move-field="${field.id}" data-dir="1" data-form-id="${form.id}" class="p-1 rounded-lg hover:bg-white border border-transparent hover:border-[#111]" title="Move Down" ${idx === form.fields.length - 1 ? 'disabled style="opacity:0.35"' : ''}>
                          <i data-lucide="arrow-down" class="w-3.5 h-3.5"></i>
                        </button>
                        <button type="button" data-delete-field="${field.id}" data-form-id="${form.id}" class="p-1 rounded-lg hover:bg-[#FF4FA3] hover:text-white border border-transparent hover:border-[#111]" title="Delete">
                          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                      </div>
                    </div>
                    <div class="text-xs text-neutral-500 font-mono pl-6">id: ${esc(field.id)}</div>
                    ${field.condition ? `<div class="mt-2 ml-6 inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#8FE3FF] border border-[#111]">When ${esc(field.condition.dependsOn)} ${esc(field.condition.operator)} "${esc(field.condition.value)}"</div>` : ''}
                  </div>
                `;
              }).join('')}
            </div>

            <div class="mt-4 p-3 rounded-2xl border-2 border-dashed border-[#111]/40 text-center text-xs font-bold text-neutral-500">
              ↓ Drag any field from the palette and drop it here (or onto a field to insert) ↓
            </div>
          </div>
        </div>

        <!-- Right: Inspector -->
        <div class="lg:col-span-4 neo-card bg-white p-5">
          <div class="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-4">Field Inspector</div>
          ${selectedField ? `
            <div class="space-y-4">
              <div>
                <label class="block text-xs font-bold mb-1">Field Label</label>
                <input id="insp-label" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="text" value="${esc(selectedField.label)}" class="neo-input w-full px-3 py-2 text-sm" />
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">Field Type</label>
                <select id="insp-type" data-form-id="${form.id}" data-field-id="${selectedField.id}" class="neo-input w-full px-3 py-2 text-sm font-semibold">
                  ${BACKEND_FIELD_TYPES.map(ft => `
                    <option value="${esc(ft.type)}" ${selectedField.type === ft.type ? 'selected' : ''}>${esc(ft.label)} (${esc(ft.type)})</option>
                  `).join('')}
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">Schema Key (snake_case)</label>
                <input id="insp-key" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="text" value="${esc(selectedField.id)}" class="neo-input w-full px-3 py-2 text-xs font-mono" />
              </div>
              <div>
                <label class="block text-xs font-bold mb-1">Placeholder</label>
                <input id="insp-placeholder" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="text" value="${esc(selectedField.placeholder || '')}" class="neo-input w-full px-3 py-2 text-sm" />
              </div>
              <label class="flex items-center gap-2.5 cursor-pointer select-none">
                <input id="insp-required" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="checkbox" ${selectedField.required ? 'checked' : ''} class="w-4 h-4 accent-[#111]" />
                <span class="text-sm font-bold">Required field</span>
              </label>

              ${['select', 'multiselect', 'checkbox'].includes(selectedField.type) ? `
                <div>
                  <label class="block text-xs font-bold mb-1">Options (comma-separated)</label>
                  <input id="insp-options" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="text" value="${esc((selectedField.options || []).join(', '))}" class="neo-input w-full px-3 py-2 text-sm" placeholder="Option A, Option B, Option C" />
                </div>
              ` : ''}

              <!-- Validation & Limits -->
              ${['text', 'textarea', 'email', 'phone', 'url', 'number', 'date', 'datetime'].includes(selectedField.type) ? `
                <div class="pt-4 border-t-2 border-dashed border-neutral-200 space-y-2.5">
                  <div class="text-xs font-bold uppercase tracking-wider">Validation &amp; Limits</div>
                  ${['text', 'textarea', 'email', 'phone', 'url'].includes(selectedField.type) ? `
                    <div class="grid grid-cols-2 gap-2">
                      <div>
                        <label class="block text-[11px] font-bold mb-1">Min Chars</label>
                        <input id="insp-min-len" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="number" min="0" value="${esc(selectedField.validation?.minLength ?? '')}" class="neo-input w-full px-2.5 py-1.5 text-xs" placeholder="e.g. 2" />
                      </div>
                      <div>
                        <label class="block text-[11px] font-bold mb-1">Max Chars</label>
                        <input id="insp-max-len" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="number" min="1" value="${esc(selectedField.validation?.maxLength ?? '')}" class="neo-input w-full px-2.5 py-1.5 text-xs" placeholder="e.g. 100" />
                      </div>
                    </div>
                    <div class="grid grid-cols-2 gap-2">
                      <div>
                        <label class="block text-[11px] font-bold mb-1">Min Words</label>
                        <input id="insp-min-words" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="number" min="0" value="${esc(selectedField.validation?.minWords ?? '')}" class="neo-input w-full px-2.5 py-1.5 text-xs" placeholder="e.g. 1" />
                      </div>
                      <div>
                        <label class="block text-[11px] font-bold mb-1">Max Words</label>
                        <input id="insp-max-words" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="number" min="1" value="${esc(selectedField.validation?.maxWords ?? '')}" class="neo-input w-full px-2.5 py-1.5 text-xs" placeholder="e.g. 50" />
                      </div>
                    </div>
                    <div>
                      <label class="block text-[11px] font-bold mb-1">Format Preset / Regex Pattern</label>
                      <select id="insp-pattern-preset" data-form-id="${form.id}" data-field-id="${selectedField.id}" class="neo-input w-full px-2.5 py-1.5 text-xs font-semibold mb-1.5">
                        <option value="">Custom / None</option>
                        <option value="^[A-Za-z\\s.'-]+$" ${selectedField.validation?.pattern === "^[A-Za-z\\s.'-]+$" ? 'selected' : ''}>Name (letters &amp; spaces only)</option>
                        <option value="^[A-Za-z0-9\\s,./#-]+$" ${selectedField.validation?.pattern === "^[A-Za-z0-9\\s,./#-]+$" ? 'selected' : ''}>Address / Alphanumeric</option>
                        <option value="^\\+?[0-9]{10,13}$" ${selectedField.validation?.pattern === "^\\+?[0-9]{10,13}$" ? 'selected' : ''}>Phone (10-13 digits)</option>
                        <option value="^[A-Z0-9-]+$" ${selectedField.validation?.pattern === "^[A-Z0-9-]+$" ? 'selected' : ''}>Uppercase ID / Code</option>
                      </select>
                      <input id="insp-pattern" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="text" value="${esc(selectedField.validation?.pattern || '')}" class="neo-input w-full px-2.5 py-1.5 text-xs font-mono" placeholder="Regex e.g. ^[A-Za-z ]+$" />
                    </div>
                    <div>
                      <label class="block text-[11px] font-bold mb-1">Format Error Message</label>
                      <input id="insp-pattern-hint" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="text" value="${esc(selectedField.validation?.patternHint || '')}" class="neo-input w-full px-2.5 py-1.5 text-xs" placeholder="e.g. Only letters and spaces allowed" />
                    </div>
                  ` : ''}
                  ${selectedField.type === 'number' ? `
                    <div class="grid grid-cols-2 gap-2">
                      <div>
                        <label class="block text-[11px] font-bold mb-1">Min Value</label>
                        <input id="insp-min-val" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="number" step="any" value="${esc(selectedField.validation?.min ?? '')}" class="neo-input w-full px-2.5 py-1.5 text-xs" placeholder="e.g. 0" />
                      </div>
                      <div>
                        <label class="block text-[11px] font-bold mb-1">Max Value</label>
                        <input id="insp-max-val" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="number" step="any" value="${esc(selectedField.validation?.max ?? '')}" class="neo-input w-full px-2.5 py-1.5 text-xs" placeholder="e.g. 100" />
                      </div>
                    </div>
                    <label class="flex items-center gap-2 cursor-pointer select-none">
                      <input id="insp-int-only" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="checkbox" ${selectedField.validation?.integerOnly ? 'checked' : ''} class="w-3.5 h-3.5 accent-[#111]" />
                      <span class="text-xs font-bold">Whole numbers (integers) only</span>
                    </label>
                  ` : ''}
                  ${['date', 'datetime'].includes(selectedField.type) ? `
                    <div class="grid grid-cols-2 gap-2">
                      <div>
                        <label class="block text-[11px] font-bold mb-1">Min Date</label>
                        <input id="insp-min-date" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="date" value="${esc(selectedField.validation?.minDate || '')}" class="neo-input w-full px-2 py-1.5 text-xs" />
                      </div>
                      <div>
                        <label class="block text-[11px] font-bold mb-1">Max Date</label>
                        <input id="insp-max-date" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="date" value="${esc(selectedField.validation?.maxDate || '')}" class="neo-input w-full px-2 py-1.5 text-xs" />
                      </div>
                    </div>
                  ` : ''}
                </div>
              ` : ''}

              <!-- Conditional Visibility -->
              <div class="pt-4 border-t-2 border-dashed border-neutral-200">
                <div class="text-xs font-bold uppercase tracking-wider mb-2">Conditional Logic</div>
                <div class="space-y-2">
                  <select id="insp-cond-field" data-form-id="${form.id}" data-field-id="${selectedField.id}" class="neo-input w-full px-3 py-2 text-xs font-semibold">
                    <option value="">Always visible (no condition)</option>
                    ${form.fields.filter(f => f.id !== selectedField.id).map(f => `
                      <option value="${esc(f.id)}" ${selectedField.condition?.dependsOn === f.id ? 'selected' : ''}>Show when "${esc(f.label)}"...</option>
                    `).join('')}
                  </select>
                  ${selectedField.condition ? `
                    <div class="grid grid-cols-2 gap-2">
                      <select id="insp-cond-op" data-form-id="${form.id}" data-field-id="${selectedField.id}" class="neo-input px-2.5 py-1.5 text-xs font-semibold">
                        <option value="equals" ${selectedField.condition.operator === 'equals' ? 'selected' : ''}>equals</option>
                        <option value="not_equals" ${selectedField.condition.operator === 'not_equals' ? 'selected' : ''}>not equals</option>
                        <option value="not_empty" ${selectedField.condition.operator === 'not_empty' ? 'selected' : ''}>is not empty</option>
                      </select>
                      <input id="insp-cond-val" data-form-id="${form.id}" data-field-id="${selectedField.id}" type="text" value="${esc(selectedField.condition.value || '')}" class="neo-input px-2.5 py-1.5 text-xs" placeholder="Value" />
                    </div>
                  ` : ''}
                </div>
              </div>
            </div>
          ` : `<p class="text-sm text-neutral-500">Select a field on the canvas to configure it.</p>`}
        </div>
      </div>
    `}
  `;
  return renderAppShell('home', content);
}

// PAGE 6: WORKFLOW CREATION (#/forms/:id/workflow)

function renderWorkflowPage(formId) {
  const form = getFormById(formId) || state.forms[0];
  if (!form) {
    return renderAppShell('workflow', `
      <div class="neo-card bg-white p-8 text-center max-w-lg mx-auto my-8">
        <h2 class="text-2xl font-bold mb-2">No forms available for workflow design</h2>
        <p class="text-sm text-neutral-600 mb-5">Create and save a form first before creating its approval workflow.</p>
        <button data-nav="#/home" class="neo-pill bg-[#D7F542] px-5 py-2.5 text-sm font-bold">Go to Forms →</button>
      </div>
    `);
  }
  const content = `
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
      <div>
        <div class="text-xs font-bold uppercase tracking-widest text-neutral-500 mb-1">● DRAG &amp; DROP APPROVAL PIPELINE</div>
        <h1 class="text-3xl font-bold">Workflow: <span class="highlight-pill highlight-pill-cyan">${esc(form.title)}</span></h1>
      </div>
      <select id="wf-form-switcher" class="neo-input px-3.5 py-2 text-sm font-bold">
        ${state.forms.map(f => `<option value="${f.id}" ${f.id === form.id ? 'selected' : ''}>${esc(f.title)}</option>`).join('')}
      </select>
    </div>
    ${renderWorkflowDragStudio(form)}
  `;
  return renderAppShell('workflow', content);
}

// PAGE 7: SUBMISSIONS LIST (#/submissions & #/forms/:id/submissions)

