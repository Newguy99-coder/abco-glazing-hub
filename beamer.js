// BEAMER — the screens. Data comes only from BeamerServices (beamer-data.js).
(() => {
  const A = ABCO, S = BeamerServices, PDF = BeamerPdf, BM = BeamerMeasure, $ = A.$, $$ = A.$$, esc = A.esc, pageOf = S.drawings.pageOf;
  if (!A.initPage()) return;
  const root = $('#bm');
  const ITEM_TYPES = ['Storefront', 'Curtain wall', 'Window', 'Entrance / door', 'Interior storefront', 'Louver'];
  const DOORS = ['', 'Single door', 'Double door'];
  const VIEWS = [['setup', 'Setup'], ['sheets', 'Drawings'], ['draw', 'Workspace'], ['marks', 'Markups'], ['qty', 'Quantities'], ['summary', 'Summary'], ['price', 'Pricing'], ['ai', 'Assistant'], ['compare', 'Revisions'], ['review', 'Review']];

  let P = null;                 // the open takeoff: { project, sheets, items, markups, ... }
  let route = { view: 'dash' };
  const ui = { sheet: '', tool: 'pan', item: '', sel: '', tab: 'items', nav: 'pages', vb: null, fit: true, undo: [], redo: [], chat: {}, search: {}, hit: null, group: 'building', q: '', st: '', picked: new Set(), dash: { q: '', st: '', who: '', due: '' }, vq: '', vIn: false, find: '', path: [], preset: null, reg: { q: '', type: '', st: '', layer: '', sheet: '' } };

  /* ---------- helpers ---------- */
  const canApprove = () => P ? S.projects.saving(P.project.id).approve : A.isAdmin();       // the Hub checks this again when it saves
  const mayEdit = () => S.projects.saving(P.project.id).edit;
  const later = (label, why = '') => `<button type="button" class="btn-sm bm-later" disabled title="${esc(why || 'Coming in a later phase')}">${esc(label)} <small>Later</small></button>`;
  const pill = s => `<span class="pill ${{ Approved: 'pill-normal', Active: 'pill-normal', 'Needs review': 'pill-high', 'In progress': 'pill-medium', 'Pending review': 'pill-high', Confirmed: 'pill-medium', 'Requires verification': 'pill-urgent', Superseded: 'pill-low', Expired: 'pill-urgent', Rejected: 'pill-low', Inactive: 'pill-low' }[s] || 'pill-low'}">${esc(s)}</span>`;
  const num = (n, d = 0) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const usd = (n, d = 2) => '$' + num(n, d);
  const feet = n => BM.feet(n), long = n => BM.feet(n, P.project.precision || '1');       // sizes on takeoff lines; lengths measured on a drawing
  /* a line's status: where an unreviewed quantity came from, then what people decided. Rejected and superseded lines stay on record and count for nothing. */
  const DECIDED = ['Confirmed', 'Approved', 'Requires verification', 'Rejected', 'Superseded'], FROM = { Schedule: 'Schedule derived', Measured: 'Measured', 'AI suggested': 'AI suggested' };
  const stText = it => it.status === 'Needs review' ? FROM[it.dim_source] || 'Manually entered' : it.status;
  const live = it => !['Rejected', 'Superseded'].includes(it.status);
  const sums = list => ({ n: list.reduce((n, i) => n + +i.quantity, 0), sf: list.reduce((n, i) => n + i.width * i.height * i.quantity, 0) });
  /** 16, 16.5, 16', 16'-6", 6" → feet (NaN if unreadable) */
  function parseFeet(v) {
    const s = String(v).trim().replace(/[’′]/g, "'").replace(/[”″]/g, '"');
    if (/^\d*\.?\d+$/.test(s)) return +s;
    const m = s.match(/^(?:(\d*\.?\d+)\s*')?\s*-?\s*(?:(\d*\.?\d+)\s*")?$/);
    return m && (m[1] || m[2]) ? +(m[1] || 0) + (m[2] || 0) / 12 : NaN;
  }
  const sheetOf = id => P.sheets.find(s => s.id === id);
  const itemOf = id => P.items.find(i => i.id === id);
  const sheetNo = id => (sheetOf(id) || {}).sheet_number || '';
  const scaleOf = id => P.calibrations.find(c => c.sheet_id === id && !c.box);
  const countsOf = it => P.markups.filter(m => m.takeoff_item_id === it.id && m.markup_type === 'count' && m.verification_status === 'Verified').length;
  const suggested = () => P.markups.filter(m => m.verification_status === 'Suggested');
  const go = (view, pid = P && P.project.id, extra) => { location.hash = [view, pid, extra].filter(Boolean).join('-'); };
  const guard = fn => async (...a) => { try { return await fn(...a); } catch (e) { A.toast(e.message, true); } };
  const refresh = async () => { if (P) P = await S.projects.open(P.project.id); draw(); };
  const doIt = (fn, msg) => guard(async (...a) => { const r = await fn(...a); if (r === false) return; if (msg) A.toast(msg); await refresh(); });

  /** A small form in a pop-up. fields: [name, label, { type, options, full, required, placeholder }] → values, or null if cancelled */
  function form(title, fields, values = {}, okText = 'Save') {
    return new Promise(resolve => {
      let out = null;
      const m = A.modal(title, `<form class="form-grid">${fields.map(([k, l, o = {}]) => `<div class="form-group ${o.full || o.type === 'area' ? 'form-full' : ''}"><label for="bf_${k}">${esc(l)}${o.required ? ' *' : ''}</label>${
        o.options ? `<select id="bf_${k}" name="${k}">${o.options.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x || 'None']; return `<option value="${esc(v)}" ${String(values[k] ?? '') === String(v) ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`
        : o.type === 'area' ? `<textarea id="bf_${k}" name="${k}" rows="3">${esc(values[k] ?? '')}</textarea>`
        : `<input id="bf_${k}" name="${k}" type="${o.type || 'text'}" ${o.type === 'number' ? 'step="any" min="0"' : ''} placeholder="${esc(o.placeholder || '')}" value="${esc(values[k] ?? '')}" ${o.required ? 'required' : ''} />`}</div>`).join('')}
        <div class="modal-actions form-full"><button type="button" data-close>Cancel</button><button class="btn-primary">${esc(okText)}</button></div></form>`, { onClose: () => resolve(out) });
      const f = $('form', m.el);
      setTimeout(() => { const x = $('input, select, textarea', f); if (x) x.focus(); }, 30);
      f.addEventListener('submit', e => {
        e.preventDefault();
        out = {}; fields.forEach(([k, , o = {}]) => { const v = f.elements[k].value.trim(); out[k] = o.type === 'number' ? +v || 0 : v; });
        m.close();
      });
    });
  }

  /* ---------- open questions: worked out from the records every time, never typed ---------- */
  function issues() {
    const out = [], add = (text, view, extra) => out.push({ text, view, extra });
    P.items.filter(live).forEach(it => {
      const n = countsOf(it), s = it.source_sheet_id;
      if (!(it.width > 0) || !(it.height > 0)) add(`${it.mark_tag}: width or height is missing`, 'qty');
      if (!s) add(`${it.mark_tag}: no source sheet`, 'qty');
      if (!n) add(`${it.mark_tag}: quantity ${it.quantity}, not marked on any drawing yet`, 'draw', s);
      else if (n !== +it.quantity) add(`${it.mark_tag}: quantity is ${it.quantity} but ${n} marked on the drawings`, 'draw', s);
      if (it.status !== 'Approved') add(`${it.mark_tag}: ${it.status === 'Requires verification' ? 'requires verification' : 'not approved yet'}`, 'qty');
    });
    const tags = P.items.filter(live).map(i => i.building + '|' + i.mark_tag);
    [...new Set(tags.filter((t, i) => tags.indexOf(t) !== i))].forEach(t => add(`${t.split('|')[1]}: listed twice in ${t.split('|')[0]}`, 'qty'));
    const sg = suggested(); if (sg.length) add(`${sg.length} AI suggestion${sg.length > 1 ? 's' : ''} not accepted or rejected`, 'draw', sg[0].sheet_id);
    const ch = P.compare ? P.compare.changes.filter(c => c.state === 'Open').length : 0; if (ch) add(`${ch} revision change${ch > 1 ? 's' : ''} not decided`, 'compare');
    if (!P.items.length) add('No takeoff lines yet', 'qty');
    return out;
  }
  const issueList = list => `<ul class="bm-list">${list.map(i => `<li><span aria-hidden="true">⚠️</span><div>${esc(i.text)}</div><button type="button" class="btn-sm" data-goto="${i.view}" data-extra="${esc(i.extra || '')}">Open</button></li>`).join('')}</ul>`;

  /* ---------- ABCO master takeoff and pricing checker ---------- */
  function masterChecks() {
    const out = [], add = (status, area, text) => out.push({ status, area, text });
    const active = P.items.filter(live);
    active.forEach(it => {
      if (!(+it.width > 0) || !(+it.height > 0)) add('FAIL','Takeoff',it.mark_tag+': width or height is missing.');
      if (!(+it.quantity > 0)) add('FAIL','Takeoff',it.mark_tag+': quantity must be greater than zero.');
      if (!it.source_sheet_id || !sheetOf(it.source_sheet_id)) add('REVIEW','Traceability',it.mark_tag+': source sheet is missing.');
      if (countsOf(it) !== +it.quantity) add('REVIEW','Drawing count',it.mark_tag+': quantity differs from verified count markups; confirm the measurement method.');
      if (!['Approved','Confirmed'].includes(it.status)) add('REVIEW','Approval',it.mark_tag+': line is not approved ('+it.status+').');
      if (!it.glass_spec && it.item_type !== 'Louver') add('REVIEW','Specification',it.mark_tag+': glass specification is blank.');
      if (!it.frame_system) add('REVIEW','Specification',it.mark_tag+': frame system is blank.');
    });
    const dup = new Map();
    active.forEach(it => { const k=A.norm((it.building||'')+'|'+(it.mark_tag||'')); dup.set(k,(dup.get(k)||0)+1); });
    dup.forEach((n,k)=>{if(n>1)add('FAIL','Duplicates',k.replace('|',' / ')+': appears '+n+' times.');});
    P.sheets.forEach(s=>{
      if(s.file_id&&!fileOf(s))add('FAIL','Drawing',s.sheet_number+': PDF record missing.');
      if(s.art!=='schedule'&&!P.calibrations.some(x=>x.sheet_id===s.id))add('REVIEW','Calibration',s.sheet_number+': scale not calibrated.');
    });
    const rates=P.pricing.rates||{};
    if(active.some(i=>i.status==='Approved')&&!(+rates.glass>0))add('REVIEW','Pricing','Glass rate is zero or missing; confirm whether priced elsewhere.');
    if(active.some(i=>i.status==='Approved'&&i.item_type!=='Entrance / door')&&!(+rates.frame>0))add('REVIEW','Pricing','Frame rate is zero or missing; confirm whether priced elsewhere.');
    if(!(+rates.multiplier>0))add('FAIL','Pricing','Customer price multiplier must be greater than zero.');
    if(!P.project.name)add('FAIL','Proposal readiness','Project name is missing.');
    if(!P.project.client_gc)add('REVIEW','Proposal readiness','Customer / GC is missing.');
    if(!active.length)add('FAIL','Takeoff','No takeoff lines are recorded.');
    if(suggested().length)add('REVIEW','AI suggestions',suggested().length+' suggested markups remain unverified.');
    const changes=P.compare?P.compare.changes.filter(x=>x.state==='Open').length:0;
    if(changes)add('REVIEW','Revisions',changes+' revision changes remain undecided.');
    if(!out.length)add('PASS','Overall','No issues found by these automated checks. Estimator review is still required.');
    return out;
  }
  function checkerPanel() {
    const checks=masterChecks(), fail=checks.filter(x=>x.status==='FAIL').length, review=checks.filter(x=>x.status==='REVIEW').length;
    return `<section class="panel"><h2>ABCO Master Takeoff &amp; Pricing Checker</h2><p class="muted small">Automated consistency checks only. This does not verify field conditions, manufacturer compliance, current vendor prices or contract requirements.</p><div class="kpi-grid"><div class="kpi-tile"><div class="kpi-label">Failed</div><div class="kpi-value">${fail}</div></div><div class="kpi-tile"><div class="kpi-label">Needs review</div><div class="kpi-value">${review}</div></div><div class="kpi-tile"><div class="kpi-label">Passed</div><div class="kpi-value">${checks.filter(x=>x.status==='PASS').length}</div></div></div><div class="table-wrap"><table><thead><tr><th>Status</th><th>Area</th><th>Finding</th></tr></thead><tbody>${checks.map(x=>`<tr><td><span class="pill ${x.status==='FAIL'?'pill-urgent':x.status==='REVIEW'?'pill-high':'pill-normal'}">${x.status}</span></td><td>${esc(x.area)}</td><td>${esc(x.text)}</td></tr>`).join('')}</tbody></table></div><p class="muted small">PASS applies only to the specific automated checks. Human approval remains mandatory.</p></section>`;
  }

  /* ---------- page frame ---------- */
  function frame(html, full) {
    const p = P && P.project;
    document.body.classList.toggle('bm-draw', !!full);
    $('#bmProj').innerHTML = p ? `<a href="#dash" title="All takeoffs" aria-label="All takeoffs">‹</a><h1 title="${esc(p.name)}">${esc(p.name.replace(/ \(sample\)$/, ''))}</h1><span>${p.revision ? `Rev ${esc(p.revision)}, ` : ''}${p.bid_due_at ? `bid due ${esc(A.prettyDate(p.bid_due_at))}, ` : ''}<b>${esc(p.status.toLowerCase())}</b></span>` : '<h1>BEAMER</h1>';
    $('#bmNav').innerHTML = p ? VIEWS.map(([v, l]) => `<button type="button" class="${route.view === v ? 'on' : ''}" ${route.view === v ? 'aria-current="page"' : ''} data-view="${v}">${l}</button>`).join('')
      : [['dash', 'Takeoffs'], ['vendors', 'Vendor library']].map(([v, l]) => `<button type="button" class="${route.view === v ? 'on' : ''}" ${route.view === v ? 'aria-current="page"' : ''} data-top="${v}">${l}</button>`).join('');
    const on = $('#bmNav .on'); if (on && $('#bmNav').scrollWidth > $('#bmNav').clientWidth) $('#bmNav').scrollLeft = on.offsetLeft - 60;
    root.innerHTML = `<div id="bmView">${html}</div>`;
    $$('[data-view]').forEach(b => b.addEventListener('click', () => go(b.dataset.view)));
    $$('[data-top]').forEach(b => b.addEventListener('click', () => { location.hash = b.dataset.top; }));
    $$('[data-goto]', root).forEach(b => b.addEventListener('click', () => go(b.dataset.goto, undefined, b.dataset.extra)));
  }

  async function onRoute() {
    const [view, pid, extra] = location.hash.slice(1).split('-');
    const isP = VIEWS.some(v => v[0] === view);
    S.projects.watch(isP ? pid : '');
    if (isP && pid) {
      if (!P || P.project.id !== pid) { closeDocs(); ui.find = ''; ui.undo = []; ui.redo = []; ui.item = ''; ui.sel = ''; ui.sheet = ''; ui.tab = 'items'; ui.vb = null; ui.picked.clear(); }
      if (!P || P.project.id !== pid) { if (/^r[0-9a-f]{32}$/.test(pid)) { P = null; route = { view }; frame('<div class="loading">Opening the takeoff…</div>'); } }
      let got; try { got = await S.projects.open(pid); } catch (e) { P = null; if (location.hash.split('-')[1] !== pid) return; A.toast(e.message, true); location.hash = 'dash'; return; }
      if (location.hash.split('-')[1] !== pid) return;                       // the person went somewhere else meanwhile
      P = got; paintSave();
      if (!P) { A.toast('That takeoff is not in this browser.', true); location.hash = 'dash'; return; }
      if (extra && sheetOf(extra) && ui.sheet !== extra) { ui.sheet = extra; ui.vb = null; ui.sel = ''; }
      if (!sheetOf(ui.sheet)) ui.sheet = P.sheets[0].id;
      route = { view };
    } else { closeDocs(); P = null; route = { view: view === 'vendors' ? 'vendors' : 'dash' }; }
    await draw();
  }
  async function draw() { const y = window.scrollY; if (route.view !== 'draw') { PDF.view.clear(); PDF.dropThumbs(); } await ({ dash, vendors, setup, sheets, draw: workspace, marks: register, qty, summary, price, ai: assistant, compare, review })[route.view](); window.scrollTo(0, y); }

  /* ---------- shared takeoffs: how saving stands, and what other people changed ---------- */
  const SAVED = { saved: 'Saved for the team', saving: 'Saving…', offline: 'Not sent yet', unreachable: 'No connection', refused: 'Not saved', gone: 'Removed', browser: 'Only in this browser', memory: 'Not saved' };
  function paintSave() {
    const b = $('#bmSample'); if (!P) { b.textContent = 'About saving'; b.className = 'bm-sample'; return; }
    const s = S.projects.saving(P.project.id), n = s.conflicts.length;
    b.textContent = n ? `${n} change${n > 1 ? 's' : ''} to settle` : s.shared && !s.edit && s.state === 'saved' ? s.role && P.project.status === 'Approved' ? 'Approved, view only' : 'View only' : SAVED[s.state];
    b.className = 'bm-sample ' + (n || ['refused', 'gone', 'memory'].includes(s.state) ? 'bad' : ['offline', 'unreachable'].includes(s.state) ? 'wait' : s.shared ? 'ok' : '');
    const w = $('#wSaved'); if (w) w.textContent = SAVED[s.state];
  }
  /** Someone else's change is shown once this person is not in the middle of something */
  let due = 0, down = false;
  addEventListener('pointerdown', () => { down = true; }, true); ['pointerup', 'pointercancel'].forEach(k => addEventListener(k, () => { down = false; }, true));
  const busy = () => down || ui.path.length || $('.modal-backdrop') || $('.bm-pop') || (document.activeElement && root.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox]), textarea, select'));
  S.projects.onchange(pid => { clearTimeout(due); const go = guard(async () => { if (!P || P.project.id !== pid) return; if (busy()) { due = setTimeout(go, 700); return; } await refresh(); paintSave(); }); go(); }, () => paintSave());
  const recordName = (c, v) => { const x = v || {}; return { items: 'Line ' + (x.mark_tag || ''), marks: 'Markup ' + (x.label || x.markup_type || ''), scales: 'Scale', project: 'Project detail', files: x.name || 'Drawing file', sheets: 'Sheet ' + (x.sheet_number || ''), layers: 'Layer ' + (x.name || ''), summary: 'Scope notes', pricing: 'Pricing inputs', compare: 'Revision changes' }[c] || 'Record'; };
  const WORDS = { mark_tag: 'mark', glass_spec: 'glass', frame_system: 'frame', item_type: 'type', geometry_json: 'position', scale_ratio: 'scale', layer_id: 'layer', takeoff_item_id: 'takeoff line', dim_source: 'source', sheet_number: 'number', sheet_title: 'title' };
  /** The fields where two versions differ, as [field, mine, theirs] */
  function between(c) {
    const show = v => v === undefined || v === null || v === '' ? 'empty' : typeof v === 'object' ? 'changed' : String(v);
    if (!c.mine || !c.theirs) return [['', c.mine ? 'keeps it' : 'removed it', c.theirs ? 'changed it' : 'removed it']];
    if (typeof c.mine !== 'object') return [[c.k.replace(/_/g, ' '), show(c.mine), show(c.theirs)]];
    return [...new Set([...Object.keys(c.mine), ...Object.keys(c.theirs)])].filter(k => !/_(by|at)$/.test(k) && k !== 'system_category' && JSON.stringify(c.mine[k]) !== JSON.stringify(c.theirs[k])).map(k => [WORDS[k] || k.replace(/_/g, ' '), show(c.mine[k]), show(c.theirs[k])]);
  }
  function saveInfo() {
    const pid = P.project.id, s = S.projects.saving(pid);
    if (s.conflicts.length) {
      const m = A.modal('Two people changed the same thing', `<p>The other person's version is in the takeoff now. Choose which one to keep.</p><ul class="bm-list">${s.conflicts.map((c, i) => `<li><div><b>${esc(recordName(c.c, c.mine || c.theirs))}</b>${c.sheet ? `<span class="muted small"> on ${esc(sheetNo(c.sheet))}</span>` : ''}${between(c).slice(0, 6).map(([f, a, b]) => `<div class="small">${f ? esc(f) + ': ' : ''}you ${f ? 'have ' : ''}${esc(a)}, they ${f ? 'have ' : ''}${esc(b)}</div>`).join('')}</div><button type="button" class="btn-sm" data-mine="${i}">Use mine</button><button type="button" class="btn-sm" data-theirs="${i}">Keep theirs</button></li>`).join('')}</ul>`);
      const done = async (i, mine) => { m.close(); await S.projects.settle(pid, i, mine); ui.undo = []; ui.redo = []; await refresh(); paintSave(); if (S.projects.saving(pid).conflicts.length) saveInfo(); };
      $$('[data-mine]', m.el).forEach(b => b.addEventListener('click', guard(() => done(+b.dataset.mine, true)))); $$('[data-theirs]', m.el).forEach(b => b.addEventListener('click', guard(() => done(+b.dataset.theirs, false)))); return;
    }
    if (!s.shared) return aboutSaving();
    const text = { saved: s.edit ? 'Everyone on the team who can see takeoffs sees this one. Changes by other people show up here within about 20 seconds.' : P.project.status === 'Approved' ? 'This takeoff is approved. A reviewer can reopen it by changing it.' : 'You can look at this takeoff but not change it. An admin can change your role.', saving: 'Your last changes are on their way to the Hub.', offline: `The Hub could not be reached. ${s.kept ? 'Your changes are kept on this computer and are sent when the connection is back, also after you close the page.' : '<b>This browser cannot keep them</b>, so leave this page open.'}`, unreachable: 'The Hub could not be reached. You are looking at the last version it sent.', refused: `The Hub did not take your last changes: ${esc(s.error)}`, gone: esc(s.error) }[s.state];
    const m = A.modal(SAVED[s.state], `<p>${text}</p><div class="modal-actions">${s.state === 'refused' ? '<button type="button" id="svDrop">Drop my last changes</button>' : ''}${['offline', 'refused', 'unreachable'].includes(s.state) ? '<button type="button" class="btn-primary" id="svTry">Try again</button>' : '<button type="button" class="btn-primary" data-close>Close</button>'}</div>`);
    if ($('#svTry')) $('#svTry').addEventListener('click', guard(async () => { m.close(); await S.projects.retry(pid); paintSave(); }));
    if ($('#svDrop')) $('#svDrop').addEventListener('click', guard(async () => { m.close(); if (!await A.confirmBox('Go back to the version in the Hub? Your changes that were not saved are lost.', 'Drop them')) return; await S.projects.discard(pid); ui.undo = []; ui.redo = []; await refresh(); paintSave(); }));
  }
  const shareIt = guard(async (id, name) => {
    if (!await A.confirmBox(`Share ${name} with the team? Everyone who can open takeoffs will see it, with its markups and prices. PDFs from your computer are not uploaded.`, 'Share')) return;
    A.toast('Sharing…'); const to = await S.projects.share(id); A.toast('Shared with the team'); ui.undo = []; ui.redo = []; if (P) go('setup', to); else dash();
  });

  /* ---------- dashboard ---------- */
  const PROJECT_FIELDS = [['name', 'Project name', { required: true, full: true }], ['project_number', 'Project number'], ['bid_due_at', 'Bid due date', { type: 'date' }], ['client_gc', 'Client / GC'], ['architect', 'Architect'], ['address', 'Address', { full: true }],
    ['estimator_id', 'Estimator'], ['building', 'Building / phase'], ['drawing_set', 'Drawing set'], ['revision', 'Revision'], ['issue_date', 'Issue date', { type: 'date' }], ['drive_folder_url', 'Drive folder link', { full: true, placeholder: 'https://drive.google.com/…' }], ['pricing_sheet_url', 'Google pricing / takeoff sheet link', { full: true, placeholder: 'https://docs.google.com/spreadsheets/…' }], ['scope', 'Scope', { type: 'area' }], ['notes', 'Notes', { type: 'area' }]];
  async function dash() {
    const all = await S.projects.list(), v = await S.vendors.all(), f = ui.dash, shown = team.state; if (route.view !== 'dash') return; paintSave();
    const fetchTeam = guard(async () => { const was = JSON.stringify([shown, all.filter(p => p.shared)]), c = await S.projects.connect(); team = c; const now = JSON.stringify([c.state, c.rows]); if (route.view !== 'dash' || P) return; if (was !== now) { if (busy()) return paintLink(); fetched = Date.now(); return dash(); } paintLink(); });
    const paintLink = () => { const el = $('#dl'); if (el) el.textContent = { unknown: 'Looking for the team\'s takeoffs…', off: 'Team saving is not switched on in the Hub yet. Takeoffs are kept in this browser.', offline: 'The Hub could not be reached, so the team\'s takeoffs may be out of date.', on: '' }[team.state]; };
    const mine = p => A.norm(p.estimator_id) === A.norm(A.me());
    frame(`<div class="toolbar"><div class="filters">
        <input type="text" id="dq" placeholder="Search project, GC, estimator…" aria-label="Search takeoffs" value="${esc(f.q)}" />
        <select id="dw" aria-label="Whose">${[['', 'Team takeoffs'], ['me', 'My takeoffs']].map(([k, l]) => `<option value="${k}" ${f.who === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <select id="ds" aria-label="Status">${A.options(['In progress', 'Needs review', 'Approved'], f.st, 'Any status')}</select>
        <select id="dd" aria-label="Due">${[['', 'Any due date'], ['7', 'Due in 7 days'], ['late', 'Past due']].map(([k, l]) => `<option value="${k}" ${f.due === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="filters"><button type="button" class="btn-sm" id="dpricing">Pricing sheets</button><button type="button" class="btn-primary" id="dn">+ New takeoff</button></div></div>
      <div class="kpi-grid"><div class="kpi-tile"><div class="kpi-label">Takeoffs</div><div class="kpi-value">${all.length}</div></div>
        <div class="kpi-tile ${all.some(p => p.status === 'Needs review') ? 'warn' : ''}"><div class="kpi-label">Needs review</div><div class="kpi-value">${all.filter(p => p.status === 'Needs review').length}</div></div>
        <div class="kpi-tile"><div class="kpi-label">Due in 7 days</div><div class="kpi-value">${all.filter(p => p.bid_due_at && A.daysUntil(p.bid_due_at) >= 0 && A.daysUntil(p.bid_due_at) <= 7).length}</div></div>
        <div class="kpi-tile"><div class="kpi-label">Active vendors</div><div class="kpi-value">${v.vendors.filter(x => x.active).length}</div></div></div>
      <section class="panel"><h2>Takeoffs</h2><p class="muted small" id="dl" role="status"></p><div class="table-wrap" id="dt"></div></section>`);
    paintLink(); if (Date.now() - fetched > 5000) fetchTeam();
    const paint = () => {
      const rows = all.filter(p => (!f.st || p.status === f.st) && (f.who !== 'me' || mine(p)) && (!f.q || A.norm([p.name, p.project_number, p.client_gc, p.estimator_id].join(' ')).includes(A.norm(f.q)))
        && (!f.due || (p.bid_due_at && (f.due === 'late' ? A.daysUntil(p.bid_due_at) < 0 : A.daysUntil(p.bid_due_at) >= 0 && A.daysUntil(p.bid_due_at) <= +f.due))));
      A.dataTable($('#dt'), { key: 'beamer', empty: 'No takeoffs match. Clear the filters or start a new one.', onRow: p => go('draw', p.id), rows, cols: [
        { key: 'name', label: 'Project', get: p => p.name, html: p => `<a href="#draw-${p.id}">${esc(p.name)}</a><div class="muted small">${esc(p.project_number)}</div>` }, { key: 'gc', label: 'Client / GC', get: p => p.client_gc }, { key: 'est', label: 'Estimator', get: p => p.estimator_id },
        { key: 'due', label: 'Bid due', get: p => p.bid_due_at, html: p => esc(A.prettyDate(p.bid_due_at)) }, { key: 'sheets', label: 'Sheets', num: true, get: p => p.sheets }, { key: 'items', label: 'Lines', num: true, get: p => p.items }, { key: 'open', label: 'To review', num: true, get: p => p.open }, { key: 'status', label: 'Status', get: p => p.status, html: p => pill(p.status) }, { key: 'where', label: 'Saved', get: p => p.shared ? 'Team' : 'This browser', html: p => p.shared ? 'Team' : /\(sample\)$/.test(p.name) ? '<span class="muted">Sample</span>' : team.state === 'on' && team.edit ? `<button type="button" class="btn-sm" data-share="${p.id}">Share with team</button>` : 'This browser' }] });
    };
    $('#dt').addEventListener('click', e => { const b = e.target.closest('[data-share]'); if (!b) return; e.stopPropagation(); e.preventDefault(); shareIt(b.dataset.share, all.find(p => p.id === b.dataset.share).name); }, true);
    paint();
    [['#dq', 'q', 'input'], ['#dw', 'who', 'change'], ['#ds', 'st', 'change'], ['#dd', 'due', 'change']].forEach(([s, k, ev]) => $(s).addEventListener(ev, e => { f[k] = e.target.value; paint(); }));
    $('#dpricing').addEventListener('click', () => A.toast('Open a takeoff first, then use its Pricing tab.'));
    $('#dn').addEventListener('click', guard(async () => { const from = await fromBoard(null); if (!from) return; const d = await form('New takeoff', PROJECT_FIELDS, { estimator_id: A.me(), revision: 'A', building: 'Building A', ...from }, 'Create takeoff'); if (!d) return; if (from.board_project) d.board_project = from.board_project; let id = (await S.projects.save(d)).id;
      if (team.state === 'unknown') team = await S.projects.connect();
      if (team.state === 'on' && team.edit) { try { id = await S.projects.share(id); } catch (e) { A.toast('The takeoff is only in this browser for now. ' + e.message, true); return go('sheets', id); } }
      A.toast(team.state === 'on' && team.edit ? 'Takeoff created for the team. Open a PDF, or try it on the sample drawings.' : 'Takeoff created in this browser. Open your PDF, or try it on the sample drawings.'); go('sheets', id); }));
  }

  /* ---------- setup ---------- */
  function setup() {
    const p = P.project, link = A.safeLink(p.drive_folder_url, 'Open folder ↗');
    frame(`<section class="panel"><h2>Project details <button type="button" class="btn-sm" id="pe">Edit</button></h2><dl class="bm-dl">${PROJECT_FIELDS.map(([k, l]) => `<div><dt>${esc(l)}</dt><dd>${k === 'drive_folder_url' ? link || 'Not set' : k === 'pricing_sheet_url' ? A.safeLink(p.pricing_sheet_url, 'Open Google Sheet ↗') || 'Not set' : esc(/_at$|date/.test(k) ? A.prettyDate(p[k]) || 'Not set' : p[k] || 'Not set')}</dd></div>`).join('')}</dl></section>
      <section class="panel"><h2>Connections</h2><div class="x-actions">${mayEdit() ? '<button type="button" class="btn-sm" id="fbT">Fill in from the Estimation board</button>' : ''}${p.shared ? '<button type="button" class="btn-sm" id="rmT">Remove takeoff</button>' : team.state === 'on' && team.edit && !/\(sample\)$/.test(p.name) ? '<button type="button" class="btn-sm" id="shT">Share with team</button>' : ''}</div>${p.board_project ? `<p class="muted small">Linked to ${esc(p.board_project)} on the Estimation board.</p>` : ''}</section>
      <section class="panel"><h2>Project files in Google Drive</h2><div id="beamerExtras"></div></section>`);
    projectFiles($('#beamerExtras'));
    if ($('#fbT')) $('#fbT').addEventListener('click', guard(async () => { const d = await fromBoard(p); if (!d) return; await S.projects.save({ id: p.id, ...d }); A.toast('Filled in from the Estimation board'); await refresh(); }));
    if ($('#shT')) $('#shT').addEventListener('click', () => shareIt(p.id, p.name));
    if ($('#rmT')) $('#rmT').addEventListener('click', guard(async () => { if (!await A.confirmBox(`Remove ${p.name} for the whole team? An admin can still find it in the Hub's records.`, 'Remove')) return; await S.projects.remove(p.id); A.toast('Removed'); location.hash = 'dash'; }));
    $('#pe').addEventListener('click', doIt(async () => { const d = await form('Edit project', PROJECT_FIELDS, p); return d ? S.projects.save({ id: p.id, ...d }) : false; }, 'Saved'));
  }

  /* ---------- the Estimation board and the project's Drive files ---------- */
  const boardName = () => P.project.board_project || P.project.name;      // the Hub keeps files and activity under the board's own name
  /** Lets the person pick a project from the Estimation board. Resolves with its details, {} to type them in, or null when closed. */
  async function fromBoard(p) {
    let deals = null, why = ''; try { deals = ((await A.apiGet('estimation')) || {}).deals || []; } catch (e) { why = e.message; }
    return new Promise(done => {
      let out = null; const m = A.modal(p ? 'Fill in from the Estimation board' : 'New takeoff: which project?', `<div class="stack">${deals && deals.length ? '<input type="text" id="fbQ" placeholder="Search project, GC or estimator…" aria-label="Search the Estimation board"><div id="fbL" style="max-height:46vh;overflow:auto"></div>' : `<p class="muted">${esc(why || 'There are no projects on the Estimation board.')}</p>`}<div class="modal-actions">${p ? '<button type="button" id="fbX">Cancel</button>' : '<button type="button" id="fbN">Not on the board, type it in</button>'}</div></div>`, { onClose: () => done(out) });
      if ($('#fbX', m.el)) $('#fbX', m.el).addEventListener('click', () => m.close()); if ($('#fbN', m.el)) $('#fbN', m.el).addEventListener('click', () => { out = {}; m.close(); });
      if (!deals || !deals.length) return;
      const paint = () => { const q = A.norm($('#fbQ', m.el).value), l = deals.filter(d => d.name && (!q || A.norm([d.name, d.gc, d.estimator, d.location].join(' ')).includes(q))); const show = l.slice(0, 60);
        $('#fbL', m.el).innerHTML = show.length ? `<ul class="bm-list">${show.map(d => `<li><div><b>${esc(d.name)}</b><div class="muted small">${esc([d.gc, d.location, d.estimator, d.dueIso ? 'due ' + A.prettyDate(d.dueIso) : '', d.stage].filter(Boolean).join(', '))}</div></div><button type="button" class="btn-sm" data-fb="${deals.indexOf(d)}">Choose</button></li>`).join('')}</ul>${l.length > 60 ? '<p class="muted small">Type more to narrow the list.</p>' : ''}` : '<p class="muted">No project matches.</p>';
        $$('[data-fb]', m.el).forEach(b => b.addEventListener('click', () => { const d = deals[b.dataset.fb], v = { name: d.name, board_project: d.name, client_gc: d.gc, address: d.location, estimator_id: d.estimator, bid_due_at: d.dueIso, revision: d.revision, pricing_sheet_url: /docs\.google\.com\/spreadsheets\//.test(d.link || '') ? d.link : '' };
          out = {}; Object.keys(v).forEach(k => { if (v[k] && (!p || k === 'board_project' || !p[k])) out[k] = v[k]; }); m.close(); })); };      // what is filled in already stays
      $('#fbQ', m.el).addEventListener('input', A.debounce(paint, 120)); paint(); setTimeout(() => $('#fbQ', m.el) && $('#fbQ', m.el).focus(), 30);
    });
  }
  /** The Hub's own files panel for this project, with a button on each PDF that opens it here */
  function projectFiles(box) {
    if (!box) return; const pid = P.project.id;
    const mark = () => $$('.x-item a[href]', box).forEach(a => {
      if (!/\.pdf$/i.test(a.textContent.trim()) || !/drive\.google\.com/.test(a.href) || !mayEdit() || a.parentElement.querySelector('[data-open]')) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn-sm'; b.style.cssText = 'justify-self:start;align-self:flex-start;width:auto'; b.dataset.open = '1'; b.textContent = 'Open in BEAMER'; a.after(' ', b);
      b.addEventListener('click', guard(async () => {
        if (!P || P.project.id !== pid) return; const has = P.files.find(f => f.drive_id && a.href.includes(f.drive_id)); if (has) return go('draw', pid, P.sheets.find(s => s.file_id === has.id).id);
        if (!P.project.shared) throw new Error(team.state === 'on' ? 'Share this takeoff with the team first (Setup). Then drawings open straight from Drive.' : 'Opening from Drive needs the team saving update. For now, download the PDF and use "Open PDF from this computer".');
        b.disabled = true; b.textContent = 'Opening…'; try { await addDrive(a.href); } finally { b.disabled = false; b.textContent = 'Open in BEAMER'; }
      }));
    });
    new MutationObserver(mark).observe(box, { childList: true, subtree: true });
    A.mountExtras(box, { board: 'Estimation', project: boardName() }).catch(e => { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; });
  }

  /* ---------- drawing set ---------- */
  function sheets() {
    frame(`<section class="panel"><h2>Drawing set <span class="filters">${P.project.shared ? '<button type="button" class="btn-sm" id="sd">Add from Google Drive</button>' : later('Add from Google Drive', 'Share this takeoff with the team first')}<button type="button" class="btn-sm" id="tb">Read title blocks</button><button type="button" class="btn-primary" id="so">Open PDF from this computer</button></span></h2>
      ${P.files.length ? `<ul class="bm-list">${P.files.map(f => `<li><div><b>${esc(f.name)}</b><div class="muted small">${f.pages} page${f.pages > 1 ? 's' : ''}, ${mb(f.size)}, added by ${esc(f.added_by)}. ${docs.get(f.id) && docs.get(f.id).doc ? 'Open now.' : f.drive_id ? 'Opens from Google Drive when you view a page.' : 'Opens from this computer when you view a page.'}</div></div><button type="button" class="btn-sm" data-bw="${f.id}" title="A copy of the drawing with your markups, which can be edited in Bluebeam">Save marked-up PDF</button><button type="button" class="btn-sm" data-br="${f.id}">Bring in markups…</button><button type="button" class="btn-sm" data-rf="${f.id}">Remove</button></li>`).join('')}</ul><p class="muted small">BEAMER saves the markups and scales, never a copy of the drawing. A PDF from Google Drive opens for everyone on the takeoff. One from your computer opens only for people who have the same file${P.project.shared && P.files.some(f => !f.drive_id) ? '. Add it from Google Drive as well and it opens for everyone' : ''}.</p>`
        : '<p class="muted small">The sheets below are samples. Open your own PDF, or drop one on this page. It stays on your computer and is never uploaded or changed.</p>'}<div class="table-wrap" id="st"></div></section>`);
    $('#so').addEventListener('click', openPdf); $('#tb').addEventListener('click', nameSheets); if ($('#sd')) $('#sd').addEventListener('click', fromDrive);
    [['bw', saveMarked], ['br', bringIn]].forEach(([k, fn]) => $$(`[data-${k}]`, root).forEach(b => b.addEventListener('click', async () => { b.disabled = true; await fn(P.files.find(x => x.id === b.dataset[k])); b.disabled = false; })));
    const drivePanel = document.createElement('section'); drivePanel.className = 'panel'; drivePanel.innerHTML = '<h2>Project files in Google Drive</h2><div id="beamerDrawingExtras"></div>'; root.querySelector('.panel').after(drivePanel); projectFiles($('#beamerDrawingExtras'));
    $$('[data-rf]', root).forEach(b => b.addEventListener('click', async () => { const f = P.files.find(x => x.id === b.dataset.rf), n = P.markups.filter(m => (sheetOf(m.sheet_id) || {}).file_id === f.id).length;
      if (await A.confirmBox(`Remove ${f.name} from this takeoff?${n ? ` Its ${n} markup${n > 1 ? 's' : ''} and scales are deleted too.` : ''} The PDF itself is not touched.`, 'Remove')) doIt(async () => { closeDoc(f.id); await S.drawings.removeFile(P.project.id, f.id); ui.undo = []; ui.redo = []; ui.sheet = ''; ui.sel = ''; }, 'Removed')(); }));
    A.dataTable($('#st'), { key: 'beamersheets', rows: P.sheets, onRow: s => go('draw', undefined, s.id), cols: [
      { key: 'n', label: 'Sheet', get: s => s.sheet_number, html: s => `<a href="#draw-${P.project.id}-${s.id}">${esc(s.sheet_number)}</a>` }, { key: 't', label: 'Title', get: s => s.sheet_title }, { key: 'd', label: 'Discipline', get: s => s.discipline }, { key: 'r', label: 'Revision', get: s => s.revision }, { key: 'dt', label: 'Date', get: s => s.date, html: s => esc(A.prettyDate(s.date)) },
      { key: 'f', label: 'File', get: s => `${s.file_name}, page ${s.page_number} of ${s.file_id ? P.files.find(f => f.id === s.file_id).pages : P.sheets.filter(x => !x.file_id).length}` }, { key: 'c', label: 'Scale', get: s => s.scale_text, html: s => `${esc(s.scale_text)}<div class="small ${scaleOf(s.id) ? 'muted' : 'due-soon'}">${s.art === 'schedule' ? 'No scale needed' : scaleOf(s.id) ? 'Calibrated' : 'Not calibrated'}</div>` },
      { key: 'p', label: 'Processing', get: s => s.review_status }, { key: 'x', label: '', get: () => '', html: s => `<button type="button" class="btn-sm" data-ed="${s.id}">Edit</button>` }] });
    $('#st').addEventListener('click', e => { const b = e.target.closest('[data-ed]'); if (!b) return; const s = sheetOf(b.dataset.ed);
      doIt(async () => { const d = await form('Edit sheet', [['sheet_number', 'Sheet number', { required: true }], ['sheet_title', 'Title', { required: true }], ['discipline', 'Discipline'], ['revision', 'Revision'], ['date', 'Date', { type: 'date' }], ['scale_text', 'Scale shown on the sheet']], s); return d ? S.drawings.saveSheet(P.project.id, s.id, d) : false; }, 'Saved')(); });
  }

  /* ---------- PDFs from this computer. BEAMER keeps a pointer to the file where the browser allows it, never a copy. ---------- */
  let team = { state: 'unknown', edit: false }, fetched = 0;        // the Hub, and when its list was last asked for
  const docs = new Map();        // file id → { doc } open, { busy } opening, { need, error, handle } waiting for the person
  const mb = n => n < 1e6 ? Math.max(1, Math.round(n / 1000)) + ' KB' : num(n / 1e6, n < 1e7 ? 1 : 0) + ' MB';
  const fileOf = s => s.file_id ? P.files.find(f => f.id === s.file_id) : null;
  const handleKey = id => ((A.session() || {}).email || '') + '|' + id;      // another person signed in here does not get the pointer
  const closeDoc = id => { const d = docs.get(id); docs.delete(id); if (d && d.doc) { if (PDF.view.doc === d.doc) PDF.view.clear(); d.doc.close(); } };
  const closeDocs = () => [...docs.keys()].forEach(closeDoc);
  const redraw = () => { if (P && ['draw', 'sheets'].includes(route.view) && !$('.modal-backdrop')) draw(); };
  const askPassword = again => A.ask(again ? 'That password did not work' : 'This PDF has a password', { label: 'Password', type: 'password', placeholder: 'Used once, never saved', okText: 'Open' });
  function ready(id, doc) { const f = P && P.files.find(x => x.id === id); doc.bare = !!(f && f.bare); docs.set(id, { doc }); doc.onFail = e => { docs.set(id, { need: true, error: e.message }); PDF.view.clear(); redraw(); }; }
  async function openPdf(given) {
    try {
      const got = given && given.file ? given : await PDF.pick(); if (!got) return;
      if (!/\.pdf$/i.test(got.file.name)) throw new Error('Choose a PDF file.');
      const pid = P.project.id; A.toast('Opening ' + got.file.name + '…');
      const doc = await PDF.open(PDF.fromFile(got.file), askPassword); if (!P || P.project.id !== pid) return doc.close();
      let r; try { r = await S.drawings.addFile(pid, { name: got.file.name, size: got.file.size, fingerprint: doc.id, pages: doc.pages }); } catch (e) { doc.close(); throw e; }
      ready(r.file.id, doc); PDF.remember(handleKey(r.file.id), got.handle);
      ui.undo = []; ui.redo = []; ui.sheet = r.first; ui.vb = null; ui.fit = true; ui.sel = ''; A.toast(`${got.file.name}: ${doc.pages} page${doc.pages > 1 ? 's' : ''}`);
      P = await S.projects.open(pid); if (location.hash === `#draw-${pid}-${r.first}`) draw(); else go('draw', pid, r.first);
    } catch (e) { A.toast(e.message, true); }
  }
  /* markups to and from PDF, for Bluebeam (beamer-bluebeam.js) */
  async function opened(f) {
    if (!(docs.get(f.id) || {}).doc) await reopen(f, !f.drive_id);
    const d = docs.get(f.id); if (!d || !d.doc) throw new Error((d && d.error) || `Open ${f.name} first.`); return d.doc;
  }
  const saveMarked = guard(async f => {
    const doc = await opened(f), list = [];
    for (const s of P.sheets.filter(x => x.file_id === f.id)) {
      const marks = P.markups.filter(m => m.sheet_id === s.id && m.verification_status === 'Verified'); if (!marks.length) continue;
      const page = s.page || await doc.geometry(s.page_number), here = marks.filter(m => m.markup_type === 'count'), lines = [...new Set(here.map(m => m.takeoff_item_id))].map(itemOf).filter(Boolean);
      const perInch = m => { const c = BM.scaleAt(P.calibrations, s.id, m.geometry_json.points[0]); return c ? c.scale_ratio * 100 * (page.unit || 1) : 0; };
      list.push({ index: s.page_number - 1, page, marks: marks.map(m => ({ m, color: colorOf(m), text: measureOf(m), item: itemOf(m.takeoff_item_id), per: perInch(m) })),
        legend: lines.length ? { at: s.legend || [0.03, 0.04], rows: lines.map(it => ({ color: itemColor(it), text: `${it.mark_tag}  ${here.filter(m => m.takeoff_item_id === it.id).length} of ${it.quantity}  ${feet(it.width)} x ${feet(it.height)}` })) } : null });
    }
    if (!list.length) throw new Error('There are no markups on this drawing yet.');
    A.toast('Making the marked-up copy…'); const blob = await BeamerBluebeam.write(doc.source, list, A.me()), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = f.name.replace(/\.pdf$/i, '') + ' - marked up.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    A.toast('Marked-up copy saved. The original PDF is unchanged.'); S.projects.exported(P.project.id, 'marked-up PDF');
  });
  const bringIn = guard(async f => {
    if (!mayEdit()) throw new Error('You can look at this takeoff but not change it.');
    const pid = P.project.id, which = await new Promise(ok => { let v = ''; const m = A.modal('Bring in markups', `<p>Markups made in Bluebeam become BEAMER markups you can edit. Openings named like W1 (4'-0" x 5'-0") also become takeoff lines to review.</p><div class="modal-actions"><button type="button" data-w="copy">From a marked-up copy…</button><button type="button" class="btn-primary" data-w="own">From this drawing</button></div>`, { onClose: () => ok(v) }); $$('[data-w]', m.el).forEach(b => b.addEventListener('click', () => { v = b.dataset.w; m.close(); })); });
    if (!which) return;
    const got = which === 'copy' ? await PDF.pick() : null; if (which === 'copy' && !got) return;
    const source = got ? PDF.fromFile(got.file) : (await opened(f)).source; A.toast('Reading the markups…');
    const r = await BeamerBluebeam.read(source); if (r.pages !== f.pages) throw new Error(`That PDF has ${r.pages} pages and this drawing has ${f.pages}. Choose a marked-up copy of the same drawing.`);
    if (!P || P.project.id !== pid) return;
    const n = await S.drawings.importMarks(pid, f.id, r.marks, !got, !Object.keys(r.left).length), left = Object.entries(r.left); ui.undo = []; ui.redo = []; await refresh();
    const d = docs.get(f.id), now = P && P.files.find(x => x.id === f.id); if (d && d.doc && now) d.doc.bare = !!now.bare;
    A.modal('Markups', `<p>${n.added} new, ${n.changed} changed, ${n.same} already the same.${n.lines ? ` ${n.lines} new takeoff line${n.lines > 1 ? 's' : ''} to review. Each quantity is the number of openings marked, so check any "Qty" notes on the drawing.` : ''}</p>${left.length ? `<p class="muted">Not brought in: ${left.map(([k, c]) => `${c} ${esc(k.toLowerCase())}`).join(', ')}. They stay on the PDF.</p>` : ''}<div class="modal-actions"><button type="button" class="btn-primary" data-close>Close</button></div>`);
  });
  /** Opens a PDF that is in one of the Hub's Drive folders and adds it to the takeoff. It is read in small pieces and never copied. */
  async function addDrive(file, before = () => {}) {
    const pid = P.project.id, l = await S.drawings.drive.link(file), doc = await PDF.open(S.drawings.drive.linked(l), askPassword); if (!P || P.project.id !== pid) return doc.close();
    let r; try { r = await S.drawings.addFile(pid, { name: l.name, size: l.size, fingerprint: doc.id, pages: doc.pages, drive_id: l.drive_id }); } catch (e) { doc.close(); throw e; }
    before(); closeDoc(r.file.id); ready(r.file.id, doc); ui.undo = []; ui.redo = []; ui.sheet = r.first; ui.vb = null; ui.fit = true; ui.sel = ''; A.toast(`${l.name}: ${doc.pages} page${doc.pages > 1 ? 's' : ''}`);
    P = await S.projects.open(pid); go('draw', pid, r.first);
  }
  const fromDrive = guard(async () => {
    if (!mayEdit()) throw new Error('You can look at this takeoff but not change it.');
    const pid = P.project.id, folder = P.project.drive_folder_url;
    const m = A.modal('Add from Google Drive', `<form class="ask-form"><label for="gdL">Link to the PDF or its folder</label><input id="gdL" value="${esc(folder || '')}" placeholder="https://drive.google.com/…" /><div class="modal-actions"><button class="btn-primary">Look</button></div></form><div id="gdR" role="status"></div>`);
    const out = $('#gdR', m.el), say = t => { out.innerHTML = `<p class="muted">${esc(t)}</p>`; };
    const add = async file => { say('Opening the drawing…'); try { await addDrive(file, () => m.close()); } catch (e) { say(e.message); } };
    const look = async v => {
      if (!v) return; if (!/folders\//.test(v)) return add(v);
      say('Looking in the folder…');
      try { const l = await S.drawings.drive.list(v); if (!l.length) return say('There are no PDFs in that folder.');
        out.innerHTML = `<ul class="bm-list">${l.map(f => `<li><div><b>${esc(f.name)}</b><div class="muted small">${mb(f.size)}${f.folder ? ', in ' + esc(f.folder) : ''}</div></div><button type="button" class="btn-sm" data-gd="${esc(f.id)}">Add</button></li>`).join('')}</ul>`;
        $$('[data-gd]', out).forEach(b => b.addEventListener('click', () => add(b.dataset.gd)));
      } catch (e) { say(e.message); }
    };
    $('form', m.el).addEventListener('submit', e => { e.preventDefault(); look($('#gdL', m.el).value.trim()); }); if (folder) look(folder);
  });
  /** Opens a file this takeoff already knows. ask: the person pressed the button, so the browser may show its own prompt. */
  async function reopen(f, ask) {
    const was = docs.get(f.id); if (was && (was.busy || was.doc)) return;
    docs.set(f.id, { busy: true }); const pid = P.project.id, mine = () => P && P.project.id === pid && (docs.get(f.id) || {}).busy;
    try {
      if (f.drive_id) { const doc = await PDF.open(S.drawings.drive.source(pid, f), askPassword); if (!mine()) return doc.close(); if (doc.id !== f.fingerprint) { doc.close(); throw new Error(`${f.name} was replaced in Google Drive after this takeoff was marked. Add the new version as another file.`); } ready(f.id, doc); return redraw(); }
      let handle = await PDF.recall(handleKey(f.id)), file = null;
      if (handle) { const o = { mode: 'read' }, may = await handle.queryPermission(o); if (may === 'granted' || (ask && await handle.requestPermission(o) === 'granted')) file = await handle.getFile().catch(() => null); }
      if (!file && ask && (!handle || was && was.tried)) { const got = await PDF.pick(); if (got) { file = got.file; handle = got.handle; } }
      if (!mine()) return;
      if (!file) { docs.set(f.id, { need: true, tried: ask }); return redraw(); }
      if (file.size !== f.size) throw new Error(`${file.name} is not the same file. This takeoff was marked on ${f.name}, ${mb(f.size)}.`);
      const doc = await PDF.open(PDF.fromFile(file), askPassword); if (!mine()) return doc.close();
      if (doc.id !== f.fingerprint) { doc.close(); throw new Error(`${file.name} has different content from the PDF this takeoff was marked on. Add it as a new file instead.`); }
      ready(f.id, doc); if (ask) PDF.remember(handleKey(f.id), handle);
    } catch (e) { if (mine()) docs.set(f.id, { need: true, tried: true, error: e.message }); }
    redraw();
  }
  /** Sheet names inside the PDF are read after the first page is on screen, so they never slow it down */
  async function nameFile(f, d) { if (d.named || !P.sheets.some(s => s.file_id === f.id && s.auto)) return; d.named = true; const names = await d.doc.names(), n = await S.drawings.nameSheets(f.id, names); if (n && P && P.files.some(x => x.id === f.id)) { P = await S.projects.open(P.project.id); redraw(); } }
  PDF.view.onready = async (doc, n, g) => { const s = P && P.sheets.find(x => x.page_number === n && x.file_id && (docs.get(x.file_id) || {}).doc === doc); if (!s || s.page) return; s.page = g; await S.drawings.setView(s.id, { page: g }); if (ui.sheet === s.id) { ui.vb = null; redraw(); } };
  PDF.view.onstate = state => {
    const el = $('#pdfSt'); if (el) { el.className = 'bm-chip ' + state; el.innerHTML = { loading: 'Opening page…', refining: 'Refining…', failed: 'This page did not load. <button type="button" id="pdfRe">Try again</button>' }[state] || ''; if ($('#pdfRe')) $('#pdfRe').addEventListener('click', PDF.view.retry); }
    const k = $('#pdfKind'); if (k) k.textContent = PDF.view.kind ? PDF.view.kind + ' page' : '';
    if (state === 'sharp' && P) { const s = sheetOf(ui.sheet), f = s && fileOf(s), d = f && docs.get(f.id); if (d && d.doc) nameFile(f, d).catch(() => {}); }
  };
  const canDrop = e => P && ['draw', 'sheets'].includes(route.view) && e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  document.addEventListener('dragover', e => { if (canDrop(e)) e.preventDefault(); });
  document.addEventListener('drop', async e => { if (!canDrop(e)) return; e.preventDefault(); const it = e.dataTransfer.items[0], file = e.dataTransfer.files[0]; if (!file) return; const h = it && it.getAsFileSystemHandle ? await it.getAsFileSystemHandle().catch(() => null) : null; openPdf({ file, handle: h }); });

  /* ---------- the sheets (sample drawings, in beamer-sheets.js) ---------- */
  const art = s => s.file_id ? '' : BeamerSheets.art(s, P.project, P.sheets.filter(x => !x.file_id).length), thumb = s => BeamerSheets.thumb(s, P.project, P.sheets.filter(x => !x.file_id).length);
  $('#bmDefs').innerHTML = `<defs>${BeamerSheets.DEFS}</defs>`;

  /* ---------- markups on a sheet ---------- */
  const sizeOf = m => pageOf(sheetOf(m.sheet_id)), pointsOf = m => { const g = sizeOf(m); return m.geometry_json.points.map(p => [p[0] * g.w, p[1] * g.h]); };
  const zOf = s => { const g = pageOf(s); return Math.max(g.w, g.h) / 3600; };            // markups are drawn for a 36 inch sheet; other sizes are scaled to match
  const turnOf = s => s.turn || 0;
  const layerColor = id => (P.layers.find(l => l.id === id) || {}).color || '#0c7fa3';
  const colorOf = m => m.color || layerColor(m.layer_id);
  const itemColor = it => layerColor(S.takeoff.layerFor(it.item_type));
  const valuesOf = m => BM.values(m, sizeOf(m), P.calibrations);
  const measureOf = m => {
    if (m.raw) return ''; const v = valuesOf(m), t = m.markup_type;
    if (v.problem) return v.problem === 'Set the scale first' ? '' : v.problem;
    if (t === 'angle') return v.angle == null ? '' : num(v.angle, 1) + '°';
    if (t === 'length' || t === 'polylength') return long(v.length);
    if (t === 'area') return `${long(v.width)} x ${long(v.height)} = ${num(v.area, 1)} SF`;
    if (t === 'perimeter') return long(v.perimeter);
    if (t === 'polygon') return num(v.area, 1) + ' SF';
    if (t === 'volume') return num(v.volume, 1) + ' CF';
    return '';
  };
  /** The mark's name on a small colored plate; dashed when it is only a suggestion */
  function plate(cx, cy, t, col, dashed, turn = 0) {
    const w = String(t).length * 22 + 34;
    return `<g ${turn ? `transform="rotate(${-turn} ${cx} ${cy})"` : ''}><rect x="${cx - w / 2}" y="${cy - 23}" width="${w}" height="46" rx="6" fill="${dashed ? '#fff' : col}" stroke="${col}" stroke-width="4" ${dashed ? 'stroke-dasharray="9 6"' : ''}/><text x="${cx}" y="${cy + 11}" font-size="32" font-weight="700" text-anchor="middle" fill="${dashed ? col : '#fff'}" font-family="'Red Hat Display',Arial,sans-serif">${esc(t)}</text></g>`;
  }
  function shape(m, c, opts = {}) {
    const sh = sheetOf(m.sheet_id), z = zOf(sh), turn = turnOf(sh), p = pointsOf(m).map(q => [q[0] / z, q[1] / z]), col = colorOf(m), [x, y] = p[0], [X, Y] = p[1] || p[0], on = ui.sel === m.id && !opts.paper, two = p.length > 1, sug = m.verification_status === 'Suggested';
    const label = (lx, ly, t, a = 'middle') => t ? `<text ${turn ? `transform="rotate(${-turn} ${lx} ${ly})"` : ''} x="${lx}" y="${ly}" font-size="38" font-weight="700" text-anchor="${a}" fill="${col}" stroke="#fff" stroke-width="9" paint-order="stroke" font-family="'Red Hat Display',Arial,sans-serif">${esc(t)}</text>` : '';
    const l = Math.min(x, X), t = Math.min(y, Y), w = Math.abs(X - x), h = Math.abs(Y - y), dash = sug ? 'stroke-dasharray="20 12"' : '';
    let g = '';
    if (m.markup_type === 'count') g = two ? `<rect x="${l}" y="${t}" width="${w}" height="${h}" fill="${col}" fill-opacity="${sug ? 0.08 : 0.24}" stroke="${col}" stroke-width="${on ? 9 : 5}" ${dash}/>${plate(l + w / 2, h < 60 ? t + h + 35 : t + h / 2, m.label, col, sug, turn)}` : plate(x, y, m.label, col, sug, turn);
    if (m.markup_type === 'length') g = `<path d="M${x} ${y}L${X} ${Y}" stroke="${col}" stroke-width="8"/><circle cx="${x}" cy="${y}" r="11" fill="${col}"/><circle cx="${X}" cy="${Y}" r="11" fill="${col}"/>${label((x + X) / 2, (y + Y) / 2 - 22, measureOf(m))}`;
    if (m.markup_type === 'area') g = `<rect x="${l}" y="${t}" width="${w}" height="${h}" fill="${col}" fill-opacity="0.18" stroke="${col}" stroke-width="6"/>${label(l + w / 2, t - 18, measureOf(m))}`;
    if (m.markup_type === 'cloud') { const n = Math.max(2, Math.round(w / 60)), k = Math.max(2, Math.round(h / 60)), a = w / n, b = h / k; let d = `M${l} ${t}`; for (let i = 0; i < n; i++) d += `a${a / 2} ${a / 2} 0 0 1 ${a} 0`; for (let i = 0; i < k; i++) d += `a${b / 2} ${b / 2} 0 0 1 0 ${b}`; for (let i = 0; i < n; i++) d += `a${a / 2} ${a / 2} 0 0 1 ${-a} 0`; for (let i = 0; i < k; i++) d += `a${b / 2} ${b / 2} 0 0 1 0 ${-b}`; g = `<path d="${d}" fill="${col}" fill-opacity="0" stroke="${col}" stroke-width="6"/>${label(l + w / 2, t + h / 2, m.label)}`; }
    if (m.markup_type === 'text') g = label(x, y, m.label, 'start');
    const path = p.map((q, i) => (i ? 'L' : 'M') + q[0] + ' ' + q[1]).join(''), dots = p.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="9" fill="${col}"/>`).join(''), many = BM.MULTI.includes(m.markup_type);
    if (m.markup_type === 'polylength') { const q = p[Math.floor(p.length / 2)]; g = `<path d="${path}" fill="none" stroke="${col}" stroke-width="8" stroke-linejoin="round"/>${dots}${label(q[0], q[1] - 24, measureOf(m))}`; }
    if (BM.CLOSED.includes(m.markup_type)) { const cx = p.reduce((n, q) => n + q[0], 0) / p.length, cy = p.reduce((n, q) => n + q[1], 0) / p.length; g = `<path d="${path}Z" fill="${col}" fill-opacity="${m.markup_type === 'perimeter' ? 0.05 : 0.18}" stroke="${col}" stroke-width="6" stroke-linejoin="round"/>${label(cx, cy + 12, measureOf(m))}`; }
    if (m.markup_type === 'angle') g = `<path d="${path}" fill="none" stroke="${col}" stroke-width="7"/>${dots}${p[1] ? label(p[1][0] + 40, p[1][1] - 26, measureOf(m), 'start') : ''}`;
    if (m.markup_type === 'pen') g = `<path d="${path}" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`;
    const head = (fx, fy, tx, ty) => { const a = Math.atan2(ty - fy, tx - fx); return `<path d="M${tx} ${ty}L${tx - 38 * Math.cos(a - 0.42)} ${ty - 38 * Math.sin(a - 0.42)}L${tx - 38 * Math.cos(a + 0.42)} ${ty - 38 * Math.sin(a + 0.42)}Z" fill="${col}"/>`; };
    if (m.markup_type === 'arrow') g = `<path d="M${x} ${y}L${X} ${Y}" stroke="${col}" stroke-width="7"/>${head(x, y, X, Y)}`;
    if (m.markup_type === 'callout') { const wide = Math.max(90, String(m.label).length * 19 + 36); g = `<path d="M${X} ${Y}L${x} ${y}" stroke="${col}" stroke-width="6"/>${head(X, Y, x, y)}<g ${turn ? `transform="rotate(${-turn} ${X} ${Y})"` : ''}><rect x="${X - wide / 2}" y="${Y - 30}" width="${wide}" height="60" rx="6" fill="#fff" stroke="${col}" stroke-width="5"/><text x="${X}" y="${Y + 11}" font-size="33" font-weight="600" text-anchor="middle" fill="#1d2529" font-family="'Red Hat Text',Arial,sans-serif">${esc(m.label)}</text></g>`; }
    const grip = (gx, gy, i) => `<rect data-h="${i}" x="${gx - 13}" y="${gy - 13}" width="26" height="26" fill="#fff" stroke="${col}" stroke-width="5" style="cursor:nwse-resize"/>`;
    const grips = !on || m.markup_type === 'pen' ? '' : many ? p.map((q, i) => grip(q[0], q[1], i)).join('') : ['length', 'arrow', 'callout'].includes(m.markup_type) ? grip(x, y, 0) + grip(X, Y, 3) : two ? [[x, y], [X, y], [x, Y], [X, Y]].map((q, i) => grip(q[0], q[1], i)).join('') : `<rect x="${x - 60}" y="${y - 45}" width="${m.markup_type === 'text' ? 120 + String(m.label).length * 20 : 120}" height="78" fill="none" stroke="${col}" stroke-width="4" stroke-dasharray="14 9"/>`;
    return `<g data-m="${m.id}" ${z === 1 ? '' : `transform="scale(${z})"`} style="cursor:pointer">${g}${grips}</g>`;
  }
  const thumbOf = s => { const d = docs.get(s.file_id), url = d && d.doc && PDF.cachedThumb(d.doc, s.page_number); return url ? `src="${url}"` : ''; };
  const visible = sid => { const on = new Set(P.layers.filter(l => l.visible).map(l => l.id)); return P.markups.filter(m => m.sheet_id === sid && m.verification_status !== 'Rejected' && on.has(m.layer_id)); };
  /** Yellow legend box, as on ABCO takeoffs */
  function legend(sid, at) {
    const here = P.markups.filter(m => m.sheet_id === sid && m.markup_type === 'count' && m.verification_status === 'Verified'), items = [...new Set(here.map(m => m.takeoff_item_id))].map(itemOf).filter(Boolean);
    if (!items.length) return '';
    const s = sheetOf(sid), g = pageOf(s), z = zOf(s), turn = turnOf(s), spot = at || s.legend, [lx, ly] = spot ? [spot[0] * g.w, spot[1] * g.h] : PDF.geometry.toPage(g, turn, [110 * z, 100 * z]);
    const rows = items.map(it => ({ it, qty: here.filter(m => m.takeoff_item_id === it.id).length }));
    const rowH = 46, width = 720, height = 112 + rows.length * rowH;
    return `<g data-legend style="cursor:move" transform="translate(${lx} ${ly}) rotate(${-turn}) scale(${z}) translate(-110 -100)" font-family="'Red Hat Text',Arial,sans-serif" fill="#17232c">
      <rect x="110" y="100" width="${width}" height="${height}" rx="8" fill="#fff" stroke="#243746" stroke-width="3"/>
      <path d="M110 108Q110 100 118 100H822Q830 100 830 108V158H110Z" fill="#eaf0f4"/>
      <text x="136" y="140" font-size="30" font-weight="700">TAKEOFF LEGEND</text>
      <text x="794" y="138" font-size="18" text-anchor="end" fill="#536574">${rows.length} ITEM${rows.length === 1 ? '' : 'S'}</text>
      <path d="M128 172H812" stroke="#b9c5ce" stroke-width="1.5"/>
      <text x="136" y="195" font-size="17" font-weight="700" fill="#536574">MARK / TYPE</text><text x="490" y="195" font-size="17" font-weight="700" fill="#536574">SIZE</text><text x="794" y="195" font-size="17" font-weight="700" text-anchor="end" fill="#536574">QTY</text>
      ${rows.map(({it,qty},i)=>`<rect x="128" y="${207+i*rowH}" width="24" height="24" rx="4" fill="${itemColor(it)}" stroke="#334" stroke-width="1"/><text x="168" y="${226+i*rowH}" font-size="22" font-weight="600">${esc(it.mark_tag)} · ${esc(it.item_type || 'Item')}</text><text x="490" y="${226+i*rowH}" font-size="21">${esc(feet(it.width))} × ${esc(feet(it.height))}</text><text x="794" y="${226+i*rowH}" font-size="22" font-weight="700" text-anchor="end">${qty}</text>`).join('')}
    </g>`;
  }

  /* ---------- drawing workspace ---------- */
  const ICON = { cursor: 'M4 3l10 5-4.3 1.6L8 14z', hand: 'M6 9V4.500a1.200 1.200 0 012.400 0V8M8.400 8V3.400a1.200 1.200 0 012.400 0V8M10.800 8V4.500a1.200 1.200 0 012.400 0V11c0 3-1.700 5-4.600 5-2.300 0-3.400-1-4.500-3L2.600 10.200c.8-1 2-.8 2.700.2L6 11.500', count: 'M9 2.500a6.500 6.500 0 100 13 6.500 6.500 0 000-13zM9 6v6M6 9h6', length: 'M2.500 12.500l10-10 3 3-10 10zM6 9l1.500 1.500M8.500 6.500L10 8M11 4l1.500 1.500', area: 'M3 3h12v12H3zM3 9l6-6M3 15L15 3M9 15l6-6', cloud: 'M5 14a2.500 2.500 0 01-1-4.800A2.500 2.500 0 016.500 5.500 3 3 0 0112 5.500a2.500 2.500 0 012.500 3.700A2.500 2.500 0 0113 14a2.600 2.600 0 01-4 .4A2.600 2.600 0 015 14z', text: 'M4 5V3.500h10V5M9 3.500v11M7 14.500h4', callout: 'M8 3h7v5H8zM8 7l-5 7M3 14l.5-3M3 14l2.700-1.300', arrow: 'M3 15L15 3M9.500 3H15v5.500', scale: 'M2 6.500h14v5H2zM5 6.500v2.500M8 6.500v3.500M11 6.500v2.500M14 6.500v3.500', undo: 'M6 4L3 7l3 3M3 7h7.500a4 4 0 010 8H7', redo: 'M12 4l3 3-3 3M15 7H7.500a4 4 0 000 8H11', turn: 'M14.500 9a5.500 5.500 0 11-1.800-4.100M13 2v3.200H9.800', fit: 'M3 7V3h4M11 3h4v4M15 11v4h-4M7 15H3v-4', left: 'M2.500 3.500h13v11h-13zM7 3.500v11', right: 'M2.500 3.500h13v11h-13zM11 3.500v11', only: 'M3 7V3h4M11 3h4v4M15 11v4h-4M7 15H3v-4M7 7h4v4H7z', items: 'M3 4.500h12M3 9h12M3 13.500h12M7 3v12', marks: 'M4 14l.8-3.200L12 3.500l2.500 2.500-7.300 7.200z', detail: 'M3 5h5M12 5h3M3 13h3M10 13h5M10 3.300a1.700 1.700 0 100 3.400 1.700 1.700 0 000-3.400zM8 11.300a1.700 1.700 0 100 3.400 1.700 1.700 0 000-3.400z', ai: 'M9 2.500l1.600 4.400L15 8.500l-4.400 1.600L9 14.500l-1.600-4.400L3 8.500l4.400-1.600z', prev: 'M11 4L6 9l5 5', next: 'M7 4l5 5-5 5', minus: 'M4 9h10', plus: 'M4 9h10M9 4v10', more: 'M4 9h.01M9 9h.01M14 9h.01' };
  Object.assign(ICON, { polylength: 'M2.500 13L6.500 5.500l4 6L15.500 4', perimeter: 'M3.500 6L10 3l5 5-3 6.500H5z', polygon: 'M3.500 6L10 3l5 5-3 6.500H5zM6 12l6-7M8.500 14.500l5-6', volume: 'M3 6l6-3 6 3v6.500l-6 3-6-3zM3 6l6 3 6-3M9 9v6.500', angle: 'M14.500 14.500h-12l9-11M8 14.500a6 6 0 00-1.900-4.300', pen: 'M2.500 12c2-6 4-7 5-5s-1 6 1 6 2.500-5 4-5 1 3 3 3', viewport: 'M2.500 5V2.500H5M13 2.500h2.500V5M15.500 13v2.500H13M5 15.500H2.500V13M5.500 9h7M5.500 7.500v3M12.500 7.500v3', tools: 'M3 3h5v5H3zM10 3h5v5h-5zM3 10h5v5H3zM12.500 10v5M10 12.500h5' });
  const icon = n => `<svg class="bm-i" viewBox="0 0 18 18" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
  const TOOLS = [['select', 'Select', 'V', 'cursor'], ['pan', 'Pan', 'H', 'hand'], ['count', 'Count', 'C'], ['length', 'Length', 'L'], ['area', 'Area', 'R'], ['cloud', 'Cloud', 'O'], ['text', 'Text', 'T'], ['scale', 'Set scale', 'K'], ['polylength', 'Polylength', 'P'], ['perimeter', 'Perimeter', 'M'], ['polygon', 'Area by points', 'G'], ['volume', 'Volume', 'U'], ['angle', 'Angle', 'N'], ['callout', 'Callout', 'Q'], ['arrow', 'Arrow', 'W'], ['pen', 'Pen', 'I'], ['viewport', 'Scale area', 'Y']];
  const TOOL = Object.fromEntries(TOOLS.map(t => [t[0], t[1]])), HOW = { polylength: 'Click each point along the run.', perimeter: 'Click each corner of the outline.', polygon: 'Click each corner of the area.', volume: 'Click each corner of the footprint.', angle: 'Click one side, the corner, then the other side.' };
  const TABS = [['items', 'Quantities'], ['marks', 'Markups'], ['detail', 'Properties'], ['ai', 'AI']];
  /* undo keeps only what a step changed, so it never takes back what someone else did meanwhile */
  const steps = (from, to) => { const a = new Map(from.map(m => [m.id, m])), b = new Map(to.map(m => [m.id, m])); return [...new Set([...a.keys(), ...b.keys()])].filter(id => JSON.stringify(a.get(id)) !== JSON.stringify(b.get(id))).map(id => ({ id, from: a.get(id) || null, to: b.get(id) || null })); };
  const core = m => m && JSON.stringify([m.geometry_json, m.label, m.layer_id, m.color, m.takeoff_item_id, m.custom, m.verification_status, m.depth, m.subject]);
  function noteUndo(list) { const s = steps(P.markups, list); if (s.length) ui.undo.push(s); if (ui.undo.length > 60) ui.undo.shift(); ui.redo = []; }
  async function setMarkups(list, action) { const from = P.markups; await S.drawings.setMarkups(P.project.id, list, action, from); noteUndo(list); await refresh(); }
  const step = (from, to, word) => guard(async () => { if (!ui[from].length) return; if (!mayEdit()) return A.toast('You can look at this takeoff but not change it.', true);
    const s = ui[from].pop(), key = from === 'undo' ? 'from' : 'to', now = new Map(P.markups.map(m => [m.id, m])), ok = s.filter(x => (core(now.get(x.id)) || null) === (core(x[key === 'from' ? 'to' : 'from']) || null)), put = new Map(ok.map(x => [x.id, x[key]]));
    ui.sel = ''; if (ok.length < s.length) A.toast('Someone else changed that markup, so it stays as it is.', true); if (!ok.length) return refresh(); ui[to].push(ok);
    await S.drawings.setMarkups(P.project.id, P.markups.filter(m => put.get(m.id) !== null).map(m => put.get(m.id) || m).concat(ok.filter(x => x[key] && !now.has(x.id)).map(x => x[key])), word, P.markups); await refresh(); });
  const undo = step('undo', 'redo', 'Undo'), redo = step('redo', 'undo', 'Redo');

  /* panels: remembered per person on this device. On small screens they are drawers and start closed. */
  const PREF = 'abco_beamer_ui_' + ((A.session() || {}).email || '');
  const pref = { left: true, right: true, only: false };
  try { const saved = JSON.parse(localStorage.getItem(PREF) || '{}'); Object.keys(pref).forEach(k => { if (typeof saved[k] === 'boolean') pref[k] = saved[k]; }); } catch (e) { /* first visit */ }
  const drawer = { left: false, right: false };
  const small = () => innerWidth <= 1100;
  const panes = () => small() ? drawer : pref.only ? { left: false, right: false } : pref;
  const savePref = () => { try { localStorage.setItem(PREF, JSON.stringify(pref)); } catch (e) { /* not remembered */ } };
  function setPane(k, open) {
    if (small()) { drawer.left = drawer.right = false; drawer[k] = open; return; }
    if (pref.only) { pref.only = false; pref.left = pref.right = false; }
    pref[k] = open; savePref();
  }
  /** Drawing only hides both panels; going back restores the ones that were open */
  function drawingOnly() {
    if (small()) { drawer.left = drawer.right = false; return; }
    const hidden = !panes().left && !panes().right;
    if (!hidden) pref.only = true; else { pref.only = false; if (!pref.left && !pref.right) pref.left = pref.right = true; }
    savePref();
  }

  const row = (col, on, data, tag, line, sub, end, warn) => `<button type="button" class="bm-row ${on ? 'on' : ''}" style="--k:${esc(col)}" ${data} aria-pressed="${!!on}"><b>${esc(tag)}</b><span>${esc(line)}<small>${esc(sub)}</small></span><strong class="${warn ? 'warn' : ''}">${esc(end)}</strong></button>`;
  function itemPanel(s) {
    const list = P.items.filter(live), here = list.filter(i => i.source_sheet_id === s.id), other = list.filter(i => i.source_sheet_id !== s.id);
    const line = it => { const n = countsOf(it); return row(itemColor(it), ui.item === it.id, `data-it="${it.id}"`, it.mark_tag, it.description || it.item_type, `${feet(it.width)} x ${feet(it.height)}`, `${n} of ${num(it.quantity)}`, n !== +it.quantity); };
    return [`<div class="bm-ph"><h2>Takeoff lines</h2><span>marked of quantity</span></div>${here.length ? `<h3>On ${esc(s.sheet_number)}</h3>${here.map(line).join('')}` : ''}${other.length ? `<h3>Other sheets</h3>${other.map(line).join('')}` : ''}${P.items.length ? '<p class="bm-note">Pick a line, then click each opening to count it, or drag a box over it.</p>' : '<p class="bm-note">No lines yet. Add the first one, then count it on the drawing.</p>'}`,
      `<span>${num(sums(P.items.filter(live)).n)} openings, ${num(sums(P.items.filter(live)).sf)} SF</span><button type="button" class="bm-lk" id="wAdd">Add line</button>`];
  }
  const kindOf = m => m.subject || TOOL[m.markup_type] || m.markup_type;
  const nameOf = m => m.label || kindOf(m);
  function marksPanel(s) {
    const list = P.markups.filter(m => m.sheet_id === s.id && m.verification_status !== 'Rejected'), c = scaleOf(s.id);
    return [`<div class="bm-ph"><h2>Markups on ${esc(s.sheet_number)}</h2><span>${list.length}</span></div>${list.map(m => { const it = itemOf(m.takeoff_item_id); return row(colorOf(m), ui.sel === m.id, `data-mk="${m.id}"`, m.markup_type === 'count' ? m.label : kindOf(m), m.markup_type === 'count' ? (it && it.description) || '' : measureOf(m) || m.label || (it && it.mark_tag) || '', m.created_by, m.verification_status, m.verification_status === 'Suggested'); }).join('') || '<p class="bm-note">No markups on this sheet yet.</p>'}`, ''];
  }
  function detailPanel() {
    const m = P.markups.find(x => x.id === ui.sel);
    if (!m) return ['<div class="bm-ph"><h2>Properties</h2></div><p class="bm-note">Click a markup on the drawing to see its size, glass and source.</p>', ''];
    const it = itemOf(m.takeoff_item_id), sheet = sheetNo(m.sheet_id), v = valuesOf(m), measured = m.markup_type === 'angle' || BM.SCALED.includes(m.markup_type), cols = P.project.columns || [], more = BM.cells(m, sizeOf(m), P.calibrations, it, cols).custom, sc = BM.scaleAt(P.calibrations, m.sheet_id, m.geometry_json.points[0]);
    const rows = [...(measured ? (v.problem ? [['Measured', v.problem]] : [['Length', v.length && long(v.length)], ['Size', v.width && `${long(v.width)} x ${long(v.height)}`], ['Area', v.area && num(v.area, 1) + ' SF'], ['Perimeter', v.perimeter && long(v.perimeter)], ['Depth', m.depth && feet(m.depth)], ['Volume', v.volume && `${num(v.volume, 1)} CF, ${num(v.volume / 27, 2)} CY`], ['Angle', v.angle && num(v.angle, 1) + '°'], ['Scale', m.markup_type !== 'angle' && sc && (sc.name ? sc.name + ', ' : '') + scaleName(sc)]]) : []), ...(it ? [['Line', measured ? it.mark_tag : ''], ['Size', `${feet(it.width)} x ${feet(it.height)}`], ['Quantity', `${num(it.quantity)} (${countsOf(it)} marked)`], ['Glass', it.glass_spec], ['Frame', it.frame_system], ['Finish', it.finish], ['Size from', it.dim_source], ['Line status', stText(it)]] : []), ['Sheet', sheet], ['Marked by', m.created_by], ...(m.confidence ? [['Confidence', m.confidence]] : [])].filter(r => r[1]);
    return [`<div class="bm-ph"><i class="bm-sw" style="--k:${esc(colorOf(m))}"></i><h2>${esc(nameOf(m))}</h2><span>${esc(m.verification_status)}</span></div><p class="bm-note">${esc(it && m.markup_type === 'count' ? it.description || it.item_type : m.markup_type)}</p>
      <dl class="bm-props">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}${cols.map(k => `<div><dt>${k.type === 'formula' ? esc(k.name) : `<label for="wc_${k.id}">${esc(k.name)}</label>`}</dt><dd>${customField(k, m, more, `id="wc_${k.id}"`)}</dd></div>`).join('')}<div><dt><label for="wLayer">Layer</label></dt><dd><select id="wLayer">${P.layers.map(l => `<option value="${l.id}" ${l.id === m.layer_id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></dd></div></dl>`,
      `<span class="bm-acts">${m.verification_status === 'Suggested' ? '<button type="button" class="bm-lk" data-ok1>Accept</button><button type="button" class="bm-lk" data-no1>Reject</button>' : it ? '<button type="button" class="bm-lk" id="wLine">Edit line</button>' : ''}${it && m.markup_type === 'area' && v.width ? '<button type="button" class="bm-lk" id="wUse" title="Put this width and height on the takeoff line">Use size</button>' : ''}${m.markup_type !== 'count' ? '<button type="button" class="bm-lk" id="wTool" title="Save as a tool to use again">Save tool</button>' : ''}${['text', 'cloud', 'callout'].includes(m.markup_type) ? '<button type="button" class="bm-lk" id="wText">Edit text</button>' : ''}</span><button type="button" class="bm-lk bad" id="wDel" aria-label="Delete markup">Delete markup</button>`];
  }
  /** One custom column of one markup, ready to fill in; formulas are read only */
  const customField = (k, m, more, attr) => { const x = more[k.id]; return k.type === 'formula' ? x === '' ? '' : num(x, 2) : k.type === 'choice' ? `<select ${attr} data-cc="${k.id}" data-cm="${m.id}" aria-label="${esc(k.name)}">${['', ...k.options].map(o => `<option ${o === x ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : `<input ${attr} type="${k.type === 'number' ? 'number' : 'text'}" step="any" data-cc="${k.id}" data-cm="${m.id}" value="${esc(x)}" aria-label="${esc(k.name)}" />`; };
  const wireCustom = () => $$('[data-cc]', root).forEach(b => b.addEventListener('change', guard(() => { const v = b.type === 'number' ? (b.value === '' ? '' : +b.value) : b.value, k = P.project.columns.find(c => c.id === b.dataset.cc); return setMarkups(P.markups.map(m => m.id === b.dataset.cm ? { ...m, custom: { ...m.custom, [k.id]: v } } : m), 'Set ' + k.name); })));
  let shelf = [];
  function toolsPanel() { return shelf.map(t => `<div class="bm-saved-tool"><button type="button" class="${ui.preset && ui.preset.id === t.id ? 'on' : ''}" data-ps="${t.id}" style="--k:${esc(t.color || layerColor(t.layer_id))}"><i class="bm-sw"></i><span>${esc(t.name)}<small>${esc(TOOL[t.markup_type])}</small></span></button><button type="button" data-px="${t.id}" aria-label="Remove ${esc(t.name)}" title="Remove from the library">×</button></div>`).join('') || '<p class="bm-note">Your saved tools show here. Click a markup, open Properties and press Save tool. It keeps the kind, layer, color and column values.</p>'; }
  function aiPanel(s) {
    const all = suggested(), list = all.filter(m => m.sheet_id === s.id), away = all.find(m => m.sheet_id !== s.id);
    return [`<div class="bm-ph"><h2>AI suggestions</h2><span>simulated</span></div><p class="bm-note">No AI model runs yet. Suggestions are canned for the sample drawings.${list.length ? ' Accepting adds a markup and never changes the quantity.' : ''}</p>
      ${list.map(m => `<div class="bm-row" style="--k:${esc(colorOf(m))}"><b>${esc(m.label)}</b><span>${esc(m.confidence)}<small>confidence</small></span><span class="bm-yn"><button type="button" data-ok="${m.id}">Accept</button><button type="button" data-no="${m.id}">Reject</button></span></div>`).join('')}
      <div class="bm-pad">${s.file_id ? '<span>Suggestions do not work on your own PDFs yet.</span>' : '<button type="button" class="bm-out" id="wSug">Suggest openings on this sheet</button>'}${away ? `<button type="button" class="bm-lk" data-sheet="${away.sheet_id}">${all.length - list.length} waiting on other sheets</button>` : ''}${later('Find a symbol')}${later('Read schedule')}<a class="bm-lk" href="#ai-${P.project.id}">Ask about this project</a></div>`,
      list.length ? `<button type="button" class="bm-lk" id="wAll">Accept all ${list.length}</button><button type="button" class="bm-lk bad" id="wNone">Reject all</button>` : ''];
  }

  /** "1/4" = 1'-0"" when the calibration is a usual architectural scale, otherwise feet per inch of paper */
  function scaleName(c) {
    const inch = 1 / (c.scale_ratio * 100), usual = [[3 / 32, '3/32'], [1 / 8, '1/8'], [3 / 16, '3/16'], [1 / 4, '1/4'], [3 / 8, '3/8'], [1 / 2, '1/2'], [3 / 4, '3/4'], [1, '1'], [1.5, '1-1/2'], [3, '3']].find(u => Math.abs(u[0] / inch - 1) < 0.015);
    return usual ? `${usual[1]}" = 1'-0"` : `1" = ${feet(c.scale_ratio * 100)}`;
  }

  const MORE = ['polylength', 'perimeter', 'polygon', 'volume', 'angle'];
  const PRINTED = [[3 / 32, '3/32"'], [1 / 8, '1/8"'], [3 / 16, '3/16"'], [1 / 4, '1/4"'], [3 / 8, '3/8"'], [1 / 2, '1/2"'], [3 / 4, '3/4"'], [1, '1"'], [1.5, '1-1/2"'], [3, '3"']];
  let watch = null, seen = null, shown = '';
  async function workspace() {
    shelf = await S.tools.list(); if (!P || route.view !== 'draw') return;
    const s = sheetOf(ui.sheet), c = scaleOf(s.id), needsScale = s.art !== 'schedule', at0 = P.sheets.indexOf(s), pages = P.sheets.length;
    const file = fileOf(s), open = file && docs.get(file.id), doc = open && open.doc, G = pageOf(s), turn = turnOf(s), F = PDF.geometry.size(G, turn);
    const hit = ui.hit && ui.hit.sheet === s.id && doc && s.page ? ui.hit : null; if (ui.hit && ui.hit.sheet !== s.id) ui.hit = null;
    if (file && !open) reopen(file);
    const marks = visible(s.id), show = panes(), cur = itemOf(ui.item) || P.items.find(i => i.source_sheet_id === s.id) || P.items[0], hidden = !show.left && !show.right;
    const scroll = $$('.bm-scroll', root).map(x => x.scrollTop);
    const tb = (k, words) => { const t = TOOLS.find(x => x[0] === k); return `<button type="button" class="bm-t ${ui.tool === k ? 'on' : ''}" data-tool="${k}" aria-pressed="${ui.tool === k}" aria-label="${t[1]}" title="${t[1]} (${t[2]})">${icon(t[3] || k)}${words ? `<span>${t[1]}</span>` : ''}</button>`; };
    const [body, foot] = ({ items: itemPanel, marks: marksPanel, detail: detailPanel, ai: aiPanel })[ui.tab](s), waiting = suggested().length;
    const marked = id => P.markups.filter(m => m.sheet_id === id && m.markup_type === 'count' && m.verification_status === 'Verified').length;
    frame(`<div class="bm-ws ${show.left ? 'has-left' : ''} ${show.right ? 'has-right' : ''}">
      <div class="bm-tools" role="toolbar" aria-label="Drawing tools">
        <div class="bm-g"><button type="button" class="bm-t ${show.left ? 'tog' : ''}" data-dr="left" aria-pressed="${!!show.left}" aria-label="Sheets and layers" title="Show or hide sheets and layers">${icon('left')}</button></div>
        <div class="bm-g">${tb('select')}${tb('pan')}</div>
        <div class="bm-g">${cur ? `<button type="button" class="bm-cur" id="wCur" style="--k:${esc(itemColor(cur))}" title="Active takeoff line. Click to change it."><i class="bm-sw"></i>${esc(cur.mark_tag)}</button>` : ''}${tb('count', 1)}${tb('length', 1)}${tb('area', 1)}${MORE.includes(ui.tool) ? tb(ui.tool, 1) : ''}<button type="button" class="bm-t" id="moreT" aria-haspopup="menu" aria-expanded="false" aria-label="More measuring tools" title="More measuring tools">${icon('more')}</button></div>
        <div class="bm-g">${tb('cloud')}${tb('text')}${tb('callout')}${tb('arrow')}${tb('pen')}</div>
        <div class="bm-g">${tb('scale', 1)}</div>
        <div class="bm-g"><button type="button" class="bm-t" id="ub" ${ui.undo.length ? '' : 'disabled'} aria-label="Undo" title="Undo (Ctrl+Z)">${icon('undo')}</button><button type="button" class="bm-t" id="rb" ${ui.redo.length ? '' : 'disabled'} aria-label="Redo" title="Redo (Ctrl+Y)">${icon('redo')}</button></div>
        <div class="bm-g end"><button type="button" class="bm-t bm-only" id="wOnly" title="${hidden ? 'Bring the panels back' : 'Hide both panels'}">${icon('only')}<span>${hidden ? 'Show panels' : 'Drawing only'}</span></button><button type="button" class="bm-t ${show.right ? 'tog' : ''}" data-dr="right" aria-pressed="${!!show.right}" aria-label="Takeoff panel" title="Show or hide the takeoff panel">${icon('right')}</button></div></div>
      <aside class="bm-left" aria-label="Sheets and layers"><div class="bm-tabs"><button type="button" class="${ui.nav === 'pages' ? 'on' : ''}" data-nav="pages">Sheets</button><button type="button" class="${ui.nav === 'layers' ? 'on' : ''}" data-nav="layers">Layers</button><button type="button" class="${ui.nav === 'tools' ? 'on' : ''}" data-nav="tools">Tools</button></div>${ui.nav === 'pages' && pages > 12 ? `<input type="search" class="bm-find" id="wFind" placeholder="Find a sheet" aria-label="Find a sheet" value="${esc(ui.find)}" />` : ''}<div class="bm-scroll">${ui.nav === 'tools' ? toolsPanel() : ui.nav === 'layers'
        ? P.layers.map(l => `<div class="bm-layer"><label><input type="checkbox" data-lv="${l.id}" ${l.visible ? 'checked' : ''} />${esc(l.name)}</label><input type="color" data-lc="${l.id}" value="${esc(l.color)}" aria-label="${esc(l.name)} color" /></div>`).join('')
        : P.sheets.map(x => { const k = marked(x.id), n = x.file_id ? k ? `${k} marked` : scaleOf(x.id) ? 'Scale set' : '' : x.art === 'schedule' ? '' : scaleOf(x.id) ? `${k} marked` : 'No scale'; return `<button type="button" class="bm-pg ${x.id === s.id ? 'on' : ''}" data-sheet="${x.id}" ${x.id === s.id ? 'aria-current="page"' : ''}><img ${x.file_id ? `data-th="${x.id}" ${thumbOf(x)}` : `src="${thumb(x)}"`} alt="" /><span><b>${esc(x.sheet_number)}</b><em class="${n === 'No scale' ? 'warn' : ''}">${n}</em></span><small>${esc(x.sheet_title)}</small></button>`; }).join('')}</div></aside>
      <div class="bm-canvas ${ui.tool === 'pan' ? 'pan' : ui.tool === 'select' ? '' : 'draw'}" id="cv"><svg id="svg" role="img" aria-label="${esc(s.sheet_number + ' ' + s.sheet_title)}"><g transform="${PDF.geometry.transform(G, turn)}">${doc ? '' : `<rect x="14" y="18" width="${G.w}" height="${G.h}" fill="#3f4d53" opacity=".35"/>`}${file && !doc ? `<rect width="${G.w}" height="${G.h}" fill="#fff"/>` : ''}${art(s)}<g id="vp">${P.calibrations.filter(v => v.sheet_id === s.id && v.box).map(v => { const z = zOf(s), [a, b, X, Y] = [v.box[0] * G.w / z, v.box[1] * G.h / z, v.box[2] * G.w / z, v.box[3] * G.h / z]; return `<g ${z === 1 ? '' : `transform="scale(${z})"`} pointer-events="none"><rect x="${a}" y="${b}" width="${X - a}" height="${Y - b}" fill="none" stroke="#5d6f78" stroke-width="4" stroke-dasharray="26 14"/><text x="${a + 12}" y="${b - 12}" font-size="28" font-weight="600" fill="#5d6f78" font-family="'Red Hat Text',Arial,sans-serif">${esc(v.name)}, ${esc(scaleName(v))}</text></g>`; }).join('')}</g><g id="lg">${legend(s.id)}</g><g id="mk">${[...marks].sort((a, b) => (a.id === ui.sel) - (b.id === ui.sel)).map(m => shape(m, c)).join('')}</g><g id="tmp"></g>${hit ? `<rect id="ht" x="${hit.box[0] * G.w - 8}" y="${hit.box[1] * G.h - 8}" width="${(hit.box[2] - hit.box[0]) * G.w + 16}" height="${(hit.box[3] - hit.box[1]) * G.h + 16}" fill="#ffd84d" fill-opacity=".35" stroke="#d99a00" stroke-width="3" pointer-events="none"/>` : ''}</g></svg>${hit && ['select', 'pan'].includes(ui.tool) ? `<div class="bm-cal"><span>Found "${esc(hit.q)}"</span><button type="button" id="hB">Back to results</button><button type="button" class="ghost" id="hX">Clear</button></div>` : ''}
        ${file ? '<div id="pdfSt" class="bm-chip" role="status"></div>' : ''}${file && !doc ? `<div class="bm-need">${!open || open.busy ? `<p>Opening ${esc(file.name)}…</p>` : `<h2>Open the drawing to go on</h2><p>${esc(open.error || (P.project.shared && file.added_by !== A.me() ? `${file.added_by} opened ${file.name} from their computer. Choose your copy of the same file, or add it from Google Drive.` : `${file.name} is on your computer. BEAMER keeps your markups, not a copy of the PDF.`))}</p><button type="button" id="wOpen">${file.drive_id ? 'Try again' : open.tried || open.error ? 'Choose the file' : 'Open ' + esc(file.name)}</button>`}</div>` : ''}
        ${ui.tool === 'scale' ? `<div class="bm-cal"><span>Drag along a dimension you know, or</span><select id="wPrinted" aria-label="Printed scale"><option value="">choose the printed scale</option>${PRINTED.map(([v, l]) => `<option value="${v}">${esc(l)} = 1'-0"</option>`).join('')}</select><button type="button" id="wVp">Scale areas…</button></div>` : ''}
        ${ui.tool === 'viewport' ? '<div class="bm-cal"><span>Drag a box around the detail that has its own scale.</span></div>' : ''}${BM.MULTI.includes(ui.tool) ? `<div class="bm-cal" id="wPath"><span>${HOW[ui.tool]}</span>${ui.tool === 'angle' ? '' : '<button type="button" id="pFin">Finish</button>'}<button type="button" class="ghost" id="pBack">Undo point</button></div>` : ''}
        ${!file && needsScale && !c && ui.tool !== 'scale' ? '<div class="bm-cal"><span>Set the scale before you measure this sheet.</span><button type="button" id="calNow">Set scale</button></div>' : ''}</div>
      <aside class="bm-right" aria-label="Takeoff panel"><div class="bm-body"><div class="bm-tabs">${TABS.map(([k, l]) => `<button type="button" class="${ui.tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div><div class="bm-scroll">${body}</div>${foot ? `<div class="bm-foot">${foot}</div>` : ''}</div>
        <div class="bm-strip">${TABS.map(([k, l]) => `<button type="button" data-open="${k}" aria-label="${l}" title="${l}">${icon(k)}${k === 'ai' && waiting ? `<u>${waiting}</u>` : ''}</button>`).join('')}</div></aside>
      <div class="bm-status"><span class="bm-pager"><button type="button" id="pv" aria-label="Previous sheet" ${at0 ? '' : 'disabled'}>${icon('prev')}</button><button type="button" id="gp" class="bm-goto" title="Go to a sheet"><b>${esc(s.sheet_number)}, ${at0 + 1} of ${pages}</b></button><button type="button" id="nx" aria-label="Next sheet" ${at0 < pages - 1 ? '' : 'disabled'}>${icon('next')}</button></span>
        <span class="bm-scale" title="${c ? esc(c.printed ? c.calibration_method : `${c.calibration_method}, ${feet(c.reference_length)}`) : ''}">${!needsScale ? 'No scale on this sheet' : c ? `Scale ${esc(scaleName(c))}${P.calibrations.some(v => v.sheet_id === s.id && v.box) ? ' and scale areas' : ''}, ${c.printed ? 'not checked' : 'set by ' + esc(c.confirmed_by)}` : 'Scale not set'}</span>${file ? '<span class="bm-saved" id="pdfKind"></span>' : ''}<span class="bm-saved" id="wSaved">${esc(SAVED[S.projects.saving(P.project.id).state])}</span>
        <span class="bm-pager end"><button type="button" id="tn" aria-label="Turn the sheet" title="Turn the sheet on screen">${icon('turn')}</button><button type="button" id="zo" aria-label="Zoom out">${icon('minus')}</button><b id="zp"></b><button type="button" id="zi" aria-label="Zoom in">${icon('plus')}</button><button type="button" id="zf" aria-label="Fit sheet" title="Fit sheet (F)">${icon('fit')}</button></span></div></div>`, true);
    $$('.bm-scroll', root).forEach((x, i) => { x.scrollTop = scroll[i] || 0; });
    const pid = P.project.id, svg = $('#svg'), cv = $('#cv'), V = () => ui.vb;
    const applyVb = () => { svg.setAttribute('viewBox', `${V().x} ${V().y} ${V().w} ${V().h}`); $('#zp').textContent = Math.round(cv.clientWidth / (V().w / 100 * 96) * 100) + '%'; if (doc) PDF.view.move(V(), cv.clientWidth); };
    if (doc) { cv.prepend(PDF.view.el); PDF.view.show(doc, s.page_number, turn); PDF.view.onstate(PDF.view.state); } else PDF.view.clear();
    /* the visible part of the sheet always has the canvas's own shape; a fitted sheet stays fitted when panels open or close */
    const sync = () => {
      const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
      if (!ui.vb || ui.fit) { const k = Math.max(F.w * 1.028 / W, F.h * 1.042 / H); ui.fit = true; ui.vb = { x: F.w / 2 - W * k / 2, y: F.h / 2 - H * k / 2, w: W * k, h: H * k }; }
      else { const v = V(), k = v.w / (ui.cw || W); ui.vb = { x: v.x + v.w / 2 - W * k / 2, y: v.y + v.h / 2 - H * k / 2, w: W * k, h: H * k }; }
      ui.cw = W; applyVb();
    };
    if (hit && hit.zoom) {      // go to what the search found
      const W = cv.clientWidth, H = cv.clientHeight, x = (hit.box[0] + hit.box[2]) / 2 * G.w, y = (hit.box[1] + hit.box[3]) / 2 * G.h, [X, Y] = PDF.geometry.toPage({ w: F.w, h: F.h }, (360 - turn) % 360, [x, y]);
      if (W && H) { const w = Math.min(F.w, Math.max(900, (hit.box[2] - hit.box[0]) * G.w * 3)); hit.zoom = false; ui.fit = false; ui.cw = W; ui.vb = { x: X - w / 2, y: Y - w * H / W / 2, w, h: w * H / W }; }
    }
    if (hit && $('#hX')) { $('#hX').addEventListener('click', () => { ui.hit = null; draw(); }); $('#hB').addEventListener('click', () => { ui.hit = null; go('ai'); }); }
    sync(); if (watch) watch.disconnect(); watch = new ResizeObserver(sync); watch.observe(cv);
    const zoom = (f, at) => { const v = V(), w = Math.min(Math.max(F.w, F.h) * 2.5, Math.max(file ? 100 : 250, v.w * f)), k = w / v.w, [cx, cy] = at || [v.x + v.w / 2, v.y + v.h / 2]; ui.fit = false; ui.vb = { x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k, w, h: v.h * k }; applyVb(); };
    const spot = e => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; };      // on the sheet as it is turned
    const at = e => PDF.geometry.toPage(G, turn, spot(e));                                                                                 // on the page itself
    const tool = (t, preset = null) => { if (t !== ui.tool) ui.path = []; if (file && !['select', 'pan'].includes(t) && !(doc && s.page)) { A.toast(doc ? 'One moment, the page is still opening.' : 'Open the PDF first.', true); return; } if (BM.SCALED.includes(t) && !P.calibrations.some(v => v.sheet_id === s.id)) { A.toast(needsScale ? 'Set the scale for this sheet first.' : 'This sheet has no scale to measure from.', true); return; } if ((t === 'scale' || t === 'viewport') && !needsScale) { A.toast('A schedule sheet has no scale.', true); return; } if (t === 'count' && !ui.item) { if (cur) ui.item = cur.id; else { ui.tab = 'items'; A.toast('Add a takeoff line first, then mark it on the drawing.'); } } ui.tool = t; ui.preset = preset; draw(); };
    const openSheet = id => { drawer.left = false; if (id !== ui.sheet) { ui.path = []; ui.sheet = id; ui.vb = null; ui.sel = ''; if (ui.tab === 'detail') ui.tab = 'items'; } const h = `#draw-${pid}-${ui.sheet}`; if (location.hash !== h) history.pushState(null, '', h); draw(); };   // drawn at once, so a quick next click is never lost
    const pick = id => { ui.sel = id; const m = P.markups.find(x => x.id === id); if (m && m.takeoff_item_id) ui.item = m.takeoff_item_id; if (id) { ui.tab = 'detail'; if (small()) setPane('right', true); } draw(); };
    ui.keys = { finish: () => finish(), back: () => { if (!ui.path.length) return false; ui.path.pop(); rubber(); return true; }, cancel: () => { if (ui.path.length) { ui.path = []; rubber(); } else if (ui.preset || !['select', 'pan'].includes(ui.tool)) tool('select'); }, tool, zoom, fit: () => { ui.fit = true; sync(); } };
    $('#zi').addEventListener('click', () => zoom(0.77)); $('#zo').addEventListener('click', () => zoom(1.3)); $('#zf').addEventListener('click', ui.keys.fit);
    $('#pv').addEventListener('click', () => openSheet(P.sheets[at0 - 1].id)); $('#nx').addEventListener('click', () => openSheet(P.sheets[at0 + 1].id));
    $('#ub').addEventListener('click', undo); $('#rb').addEventListener('click', redo);
    $('#moreT').addEventListener('click', e => {
      e.stopPropagation(); const old = $('.bm-pop'); if (old) return old.remove();
      const r = $('#moreT').getBoundingClientRect(), el = document.createElement('div'); el.className = 'bm-pop'; el.setAttribute('role', 'menu'); el.style.cssText = `top:${r.bottom + 4}px;left:${Math.max(6, Math.min(r.left - 60, innerWidth - 226))}px`;
      el.innerHTML = MORE.map(k => { const t = TOOLS.find(x => x[0] === k); return `<button type="button" role="menuitem" data-mt="${k}">${icon(k)}<span>${t[1]}</span><kbd>${t[2]}</kbd></button>`; }).join('');
      root.append(el); $('#moreT').setAttribute('aria-expanded', 'true'); $('button', el).focus();
      const shut = ev => { if (ev.type === 'keydown' && ev.key !== 'Escape') return; el.remove(); document.removeEventListener('click', shut); document.removeEventListener('keydown', shut, true); if (ev.type === 'keydown') ev.stopPropagation(); };
      document.addEventListener('click', shut); document.addEventListener('keydown', shut, true);
      $$('[data-mt]', el).forEach(b => b.addEventListener('click', () => tool(b.dataset.mt)));
    });
    $$('[data-ps]', root).forEach(b => b.addEventListener('click', () => { const t = shelf.find(x => x.id === b.dataset.ps); drawer.left = false; tool(t.markup_type, t); }));
    $$('[data-px]', root).forEach(b => b.addEventListener('click', doIt(async () => { const t = shelf.find(x => x.id === b.dataset.px); if (!await A.confirmBox(`Remove the tool ${t.name}? Markups made with it stay.`, 'Remove')) return false; if (ui.preset && ui.preset.id === t.id) ui.preset = null; await S.tools.remove(t.id); })));
    if ($('#wVp')) $('#wVp').addEventListener('click', () => {
      const list = P.calibrations.filter(v => v.sheet_id === s.id && v.box), m = A.modal('Scale areas on ' + s.sheet_number, `<p class="muted">Use these when a sheet has details at different scales. Anything measured inside an area uses that area's scale.</p>${list.length ? `<ul class="bm-list">${list.map(v => `<li><div><b>${esc(v.name)}</b><div class="muted small">${esc(scaleName(v))}${v.printed ? ', not checked' : ''}</div></div><button type="button" class="btn-sm" data-vx="${v.id}">Remove</button></li>`).join('')}</ul>` : ''}<div class="modal-actions"><button type="button" class="btn-primary" id="vpNew">Draw a scale area</button></div>`);
      $('#vpNew', m.el).addEventListener('click', () => { m.close(); tool('viewport'); }); $$('[data-vx]', m.el).forEach(b => b.addEventListener('click', () => { m.close(); doIt(() => S.drawings.removeScale(pid, b.dataset.vx), 'Removed')(); }));
    });
    if ($('#pFin')) $('#pFin').addEventListener('click', () => finish()); if ($('#pBack')) $('#pBack').addEventListener('click', () => ui.keys.back());
    if ($('#calNow')) $('#calNow').addEventListener('click', () => tool('scale'));
    if ($('#wCur')) $('#wCur').addEventListener('click', () => { ui.tab = 'items'; setPane('right', true); draw(); });
    $('#wOnly').addEventListener('click', () => { drawingOnly(); draw(); });
    $$('[data-tool]', root).forEach(b => b.addEventListener('click', () => tool(b.dataset.tool)));
    $$('[data-dr]', root).forEach(b => b.addEventListener('click', () => { setPane(b.dataset.dr, !panes()[b.dataset.dr]); draw(); }));
    $$('[data-open]', root).forEach(b => b.addEventListener('click', () => { ui.tab = b.dataset.open; setPane('right', true); draw(); }));
    $$('[data-nav]', root).forEach(b => b.addEventListener('click', () => { ui.nav = b.dataset.nav; draw(); }));
    $$('[data-sheet]', root).forEach(b => b.addEventListener('click', () => openSheet(b.dataset.sheet)));
    /* thumbnails are drawn only for the rows in view, and never before the page itself */
    if (seen) seen.disconnect(); PDF.dropThumbs();
    seen = new IntersectionObserver(list => list.forEach(x => { if (!x.isIntersecting) return; seen.unobserve(x.target); const q = sheetOf(x.target.dataset.th), d = q && docs.get(q.file_id); if (d && d.doc) PDF.thumb(d.doc, q.page_number).then(url => { const i = $(`[data-th="${q.id}"]`); if (i) i.src = url; }).catch(() => {}); }), { root: $('.bm-left .bm-scroll'), rootMargin: '120px' });
    $$('[data-th]', root).forEach(i => { if (!i.getAttribute('src')) seen.observe(i); });
    const find = () => $$('.bm-left [data-sheet]', root).forEach(b => { b.hidden = !!ui.find && !A.norm(b.textContent).includes(A.norm(ui.find)); });
    if ($('#wFind')) { find(); $('#wFind').addEventListener('input', e => { ui.find = e.target.value; find(); }); }
    if (shown !== s.id) { shown = s.id; const on = $('.bm-pg.on', root); if (on) on.scrollIntoView({ block: 'nearest' }); }
    if ($('#wOpen')) $('#wOpen').addEventListener('click', () => reopen(file, true));
    if ($('#wPrinted')) $('#wPrinted').addEventListener('change', doIt(async e => { if (!e.target.value) return false; await S.drawings.setPrintedScale(pid, s.id, +e.target.value); ui.tool = 'pan'; A.toast('Scale set. Measure one known dimension to check it: a reduced PDF needs a different scale.'); }));
    $('#tn').addEventListener('click', guard(async () => { await S.drawings.setView(s.id, { turn: (turn + 90) % 360 }); ui.vb = null; await refresh(); }));
    $('#gp').addEventListener('click', guard(async () => {
      const hit = v => { const t = A.norm(v); return P.sheets.find(x => A.norm(x.sheet_number) === t) || (/^\d+$/.test(t) && P.sheets[+t - 1]) || P.sheets.find(x => A.norm(x.sheet_number + ' ' + x.sheet_title).includes(t)); };
      const v = await A.ask('Go to a sheet', { placeholder: `A-201, or 1 to ${pages}`, okText: 'Go', check: x => x.trim() && hit(x) ? '' : 'No sheet with that name or number' }); if (v != null) openSheet(hit(v).id);
    }));
    $$('[data-tab]', root).forEach(b => b.addEventListener('click', () => { ui.tab = b.dataset.tab; draw(); }));
    $$('[data-mk]', root).forEach(b => b.addEventListener('click', () => pick(b.dataset.mk)));
    $$('[data-lv]', root).forEach(b => b.addEventListener('change', doIt(() => S.drawings.setLayer(pid, b.dataset.lv, { visible: b.checked }))));
    $$('[data-lc]', root).forEach(b => b.addEventListener('change', doIt(() => S.drawings.setLayer(pid, b.dataset.lc, { color: b.value }))));
    $$('[data-it]', root).forEach(b => b.addEventListener('click', () => { ui.item = b.dataset.it; const it = itemOf(ui.item); ui.tool = 'count'; drawer.right = false; if (it.source_sheet_id && sheetOf(it.source_sheet_id)) openSheet(it.source_sheet_id); else draw(); }));
    if ($('#wAdd')) $('#wAdd').addEventListener('click', () => editItem(null));
    if ($('#wLine')) $('#wLine').addEventListener('click', () => editItem(itemOf(P.markups.find(m => m.id === ui.sel).takeoff_item_id)));

    const review1 = (ids, ok) => doIt(async () => { const was = P.markups; await S.ai.review(pid, ids, ok); P = await S.projects.open(pid); const s = steps(was, P.markups); if (s.length) ui.undo.push(s); ui.redo = []; }, ok ? 'Accepted' : 'Rejected');
    if ($('#wSug')) $('#wSug').addEventListener('click', doIt(async () => { const n = await S.ai.suggest(pid, s.id); if (n) { ui.undo = []; ui.redo = []; } A.toast(n ? `${n} simulated suggestion${n > 1 ? 's' : ''}` : 'Nothing new to suggest on this sheet'); }));
    $$('[data-ok]', root).forEach(b => b.addEventListener('click', review1([b.dataset.ok], true))); $$('[data-no]', root).forEach(b => b.addEventListener('click', review1([b.dataset.no], false)));
    const mine = suggested().filter(m => m.sheet_id === s.id).map(m => m.id);
    if ($('#wAll')) { $('#wAll').addEventListener('click', review1(mine, true)); $('#wNone').addEventListener('click', review1(mine, false)); }
    if ($('[data-ok1]', root)) { $('[data-ok1]', root).addEventListener('click', review1([ui.sel], true)); $('[data-no1]', root).addEventListener('click', review1([ui.sel], false)); }
    if ($('#wDel')) $('#wDel').addEventListener('click', delSel);
    wireCustom();
    if ($('#wUse')) $('#wUse').addEventListener('click', doIt(async () => { const m = P.markups.find(x => x.id === ui.sel), it = itemOf(m.takeoff_item_id), v = valuesOf(m), w = +v.width.toFixed(3), h = +v.height.toFixed(3);
      if (!await A.confirmBox(`Change ${it.mark_tag} from ${feet(it.width)} x ${feet(it.height)} to ${long(w)} x ${long(h)}, measured on ${s.sheet_number}?`, 'Change size')) return false; await S.takeoff.saveItem(pid, { id: it.id, width: w, height: h, dim_source: 'Measured' }, 'Measured on ' + s.sheet_number); }, 'Size changed'));
    if ($('#wTool')) $('#wTool').addEventListener('click', doIt(async () => { const m = P.markups.find(x => x.id === ui.sel), name = await A.ask('Save as a tool', { label: 'Name', placeholder: 'Caulk line, Demo area…', value: m.subject || '', okText: 'Save tool' }); if (!name) return false;
      await S.tools.save({ name, markup_type: m.markup_type, layer_id: m.layer_id, color: m.color, depth: m.depth || 0, label: ['text', 'cloud', 'callout'].includes(m.markup_type) ? m.label : '', custom: Object.fromEntries((P.project.columns || []).filter(k => k.type !== 'formula' && m.custom && m.custom[k.id] !== undefined).map(k => [k.name, m.custom[k.id]])) }); ui.nav = 'tools'; }, 'Saved in Tools'));
    const change = (data, word) => setMarkups(P.markups.map(m => m.id === ui.sel ? { ...m, ...data } : m), word);
    if ($('#wLayer')) $('#wLayer').addEventListener('change', guard(e => change({ layer_id: e.target.value }, 'Moved to another layer')));
    if ($('#wText')) $('#wText').addEventListener('click', guard(async () => { const v = await A.ask('Edit text', { value: (P.markups.find(m => m.id === ui.sel) || {}).label, okText: 'Save' }); if (v != null) await change({ label: v }, 'Edited text'); }));

    /* pointer work: one handler, by tool */
    const inPage = p => [Math.min(1, Math.max(0, p[0] / G.w)), Math.min(1, Math.max(0, p[1] / G.h))];
    const inPage2 = q => q.map(v => Math.min(1, Math.max(0, v)));
    const add = (o, word) => { const t = ui.preset, own = t ? { layer_id: t.layer_id, color: t.color, subject: t.name, custom: Object.fromEntries((P.project.columns || []).filter(k => t.custom[k.name] !== undefined).map(k => [k.id, t.custom[k.name]])) } : {}; return setMarkups([...P.markups, S.drawings.newMarkup({ sheet_id: s.id, ...o, ...own })], word); };
    /** Shift keeps a line level, upright or at 45 degrees */
    const steady = (e, a, b) => { if (!e || !e.shiftKey) return b; const x = (b[0] - a[0]) * G.w, y = (b[1] - a[1]) * G.h, n = Math.PI / 4, k = Math.round(Math.atan2(y, x) / n) * n, l = x * Math.cos(k) + y * Math.sin(k); return [a[0] + l * Math.cos(k) / G.w, a[1] + l * Math.sin(k) / G.h]; };
    const lineOf = () => { const it = itemOf(ui.item); return { takeoff_item_id: it ? it.id : '', layer_id: it ? S.takeoff.layerFor(it.item_type) : 'notes' }; };
    /* tools that take one click per point */
    const rubber = to => { if (!BM.MULTI.includes(ui.tool)) return; const pts = [...ui.path, ...(to ? [to] : [])]; $('#tmp').innerHTML = !ui.path.length ? '' : pts.length < 2 ? shape({ id: 'tmp', sheet_id: s.id, markup_type: 'pen', layer_id: 'notes', geometry_json: { points: [pts[0], pts[0]] } }) : shape({ ...lineOf(), id: 'tmp', sheet_id: s.id, depth: 0, raw: ui.tool === 'volume', markup_type: ui.tool === 'angle' && pts.length < 3 ? 'pen' : pts.length < 3 ? 'polylength' : ui.tool, label: '', geometry_json: { points: pts } }); };
    const finish = guard(async () => {
      const t = ui.tool, need = t === 'polylength' ? 2 : 3, pts = ui.path; if (!BM.MULTI.includes(t) || !pts.length) return;
      if (pts.length < need) return A.toast(`Click at least ${need} points.`, true);
      const m = { ...lineOf(), geometry_json: { points: pts }, markup_type: t, label: '' }, v = BM.values({ ...m, sheet_id: s.id, depth: 1 }, G, P.calibrations); if (v.problem) return A.toast(v.problem + '. Undo a point and try again.', true);
      ui.path = [];
      if (t === 'volume') { const d = ui.preset && ui.preset.depth ? ui.preset.depth : parseFeet(await A.ask('Depth or thickness', { placeholder: "6\" or 0.5", okText: 'Add volume', check: x => parseFeet(x) > 0 ? '' : 'Enter feet or inches, like 0.5 or 6"' }) || ''); if (!(d > 0)) { rubber(); return; } m.depth = d; }
      await add(m, 'Added ' + TOOL[t].toLowerCase());
    });
    rubber();
    /** Moves a markup, or drags one of its corners (0 to 3) */
    const moved = (m, from, to, h) => {
      const dx = (to[0] - from[0]) / G.w, dy = (to[1] - from[1]) / G.h, pts = m.geometry_json.points.map(p => [...p]);
      if (h == null) { const lim = (v, i) => Math.min(1 - Math.max(...pts.map(p => p[i])), Math.max(-Math.min(...pts.map(p => p[i])), v)), X = lim(dx, 0), Y = lim(dy, 1); pts.forEach(p => { p[0] += X; p[1] += Y; }); }
      else if (BM.MULTI.includes(m.markup_type)) pts[h] = inPage(to);
      else { const q = inPage(to); pts[h % 2][0] = q[0]; pts[h > 1 ? 1 : 0][1] = q[1]; }
      return { ...m, geometry_json: { ...m.geometry_json, points: pts } };
    };
    let d = null;
    svg.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.15 : 0.87, spot(e)); }, { passive: false });
    svg.addEventListener('pointerdown', e => {
      if (e.button > 1 || d) return; e.preventDefault();
      const g = e.target.closest('[data-m]'), h = e.target.dataset.h;
      d = { id: e.pointerId, sx: e.clientX, sy: e.clientY, p: at(e), vb: { ...V() }, k: svg.getScreenCTM().a, pan: ui.tool === 'pan' || e.button === 1, m: g ? g.dataset.m : '', h: h == null ? null : +h };
      if (ui.tool === 'select' && d.m && !d.pan) d.edit = P.markups.find(m => m.id === d.m);
      if (ui.tool === 'select' && !d.m && e.target.closest('[data-legend]')) d.legend = s.legend || PDF.geometry.toPage(G, turn, [110 * zOf(s), 100 * zOf(s)]).map((v, i) => v / (i ? G.h : G.w));
      svg.setPointerCapture(e.pointerId);
    });
    const legendTo = q => inPage([d.legend[0] * G.w + q[0] - d.p[0], d.legend[1] * G.h + q[1] - d.p[1]]);
    const far = e => Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6;
    svg.addEventListener('pointermove', e => {
      if (!d) { if (ui.path.length) rubber(steady(e, ui.path[ui.path.length - 1], inPage(at(e)))); return; }
      if (e.pointerId !== d.id) return;
      if (d.pan) { if (far(e)) ui.fit = false; ui.vb = { ...d.vb, x: d.vb.x - (e.clientX - d.sx) / d.k, y: d.vb.y - (e.clientY - d.sy) / d.k }; applyVb(); return; }
      if (d.edit && far(e)) { const g = $(`[data-m="${d.m}"]`, svg); if (g) g.style.opacity = 0.25; $('#tmp').innerHTML = shape({ ...moved(d.edit, d.p, at(e), d.h), id: 'tmp' }, c); return; }
      if (d.legend) { $('#lg').innerHTML = legend(s.id, legendTo(at(e))); return; }
      if (BM.MULTI.includes(ui.tool)) { if (ui.path.length) rubber(inPage(at(e))); return; }
      if (ui.tool === 'pen') { const q = inPage(at(e)), l = d.ink || (d.ink = [inPage(d.p)]), k = l[l.length - 1]; if (Math.hypot((q[0] - k[0]) * G.w, (q[1] - k[1]) * G.h) * d.k > 3 && l.length < 1500) l.push(q); $('#tmp').innerHTML = shape({ id: 'tmp', sheet_id: s.id, markup_type: 'pen', layer_id: 'notes', geometry_json: { points: l } }); return; }
      const kind = ui.tool === 'scale' ? 'length' : ui.tool === 'viewport' ? 'area' : ui.tool, it = itemOf(ui.item);
      if (['length', 'area', 'cloud', 'scale', 'arrow', 'callout', 'viewport'].includes(ui.tool) || (ui.tool === 'count' && it && far(e))) $('#tmp').innerHTML = shape({ id: 'tmp', sheet_id: s.id, markup_type: kind, raw: ui.tool === 'scale' || ui.tool === 'viewport', layer_id: it && ['length', 'area', 'count'].includes(kind) ? S.takeoff.layerFor(it.item_type) : 'notes', label: kind === 'count' ? it.mark_tag : '', color: ui.tool === 'scale' ? '#c0392b' : ui.preset ? ui.preset.color || layerColor(ui.preset.layer_id) : '', geometry_json: { points: [inPage(d.p), ['length', 'scale', 'arrow'].includes(ui.tool) ? inPage2(steady(e, inPage(d.p), inPage(at(e)))) : inPage(at(e))] } }, c);
    });
    svg.addEventListener('pointercancel', () => { d = null; draw(); });
    svg.addEventListener('pointerup', guard(async e => {
      if (!d || e.pointerId !== d.id) return;
      const s0 = d, q = at(e), dragged = far(e), spotL = d.legend && dragged ? legendTo(q) : null; d = null;
      if (spotL) { await S.drawings.setView(s.id, { legend: spotL }); return refresh(); }
      if (s0.pan) { if (!dragged && ui.tool === 'pan' && (s0.m || ui.sel)) pick(s0.m); return; }
      if (ui.tool === 'select') { if (dragged && s0.edit) { ui.sel = s0.m; const n = moved(s0.edit, s0.p, q, s0.h); return setMarkups(P.markups.map(m => m.id === s0.m ? n : m), (s0.h == null ? 'Moved ' : 'Resized ') + nameOf(n)); } return pick(s0.m); }
      if (BM.MULTI.includes(ui.tool)) {
        const last = ui.path[ui.path.length - 1], n = inPage2(last ? steady(e, last, inPage(q)) : inPage(q)), near = p => p && Math.hypot((n[0] - p[0]) * G.w, (n[1] - p[1]) * G.h) * s0.k < 8;
        if (near(last) || (BM.CLOSED.includes(ui.tool) && ui.path.length > 2 && near(ui.path[0]))) return finish();
        ui.path.push(n); rubber(); return ui.tool === 'angle' && ui.path.length === 3 ? finish() : undefined;
      }
      if (ui.tool === 'pen') return s0.ink && s0.ink.length > 1 ? add({ geometry_json: { points: s0.ink }, markup_type: 'pen', layer_id: 'notes', label: '' }, 'Added pen line') : undefined;
      const pts = [inPage(s0.p), ['length', 'scale', 'arrow'].includes(ui.tool) ? inPage2(steady(e, inPage(s0.p), inPage(q))) : inPage(q)], it = itemOf(ui.item), layer = it ? S.takeoff.layerFor(it.item_type) : 'notes';
      if (ui.tool === 'count') { if (!it) return A.toast('Pick a takeoff line first.', true); return add({ takeoff_item_id: it.id, geometry_json: { points: dragged ? pts : [pts[1]] }, markup_type: 'count', layer_id: layer, label: it.mark_tag }, 'Counted ' + it.mark_tag); }
      if (ui.tool === 'text') { const v = await A.ask('Add text', { placeholder: 'Note on the drawing', okText: 'Add' }); return v ? add({ geometry_json: { points: [pts[1]] }, markup_type: 'text', layer_id: 'notes', label: v }, 'Added text') : undefined; }
      if (!dragged) { $('#tmp').innerHTML = ''; return A.toast('Press and drag from one point to the other.'); }
      if (ui.tool === 'viewport') {
        const [a, b] = pts, box = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
        const d = await form('Scale area', [['name', 'Name', { required: true, placeholder: 'Detail 3' }], ['inches', 'Printed scale', { options: PRINTED.map(([v, l]) => [v, `${l} = 1'-0"`]) }]], { inches: 1.5 }, 'Add scale area'); $('#tmp').innerHTML = ''; if (!d) return;
        await S.drawings.setPrintedScale(pid, s.id, +d.inches, box, d.name); ui.tool = 'scale'; A.toast('Scale area added. To check it, drag along a known dimension inside it.'); return refresh();
      }
      if (ui.tool === 'callout') { const v = ui.preset && ui.preset.label || await A.ask('Callout', { placeholder: 'What to say', okText: 'Add' }); if (!v) { $('#tmp').innerHTML = ''; return; } return add({ geometry_json: { points: pts }, markup_type: 'callout', layer_id: 'notes', label: v }, 'Added callout'); }
      if (ui.tool === 'scale') {
        const v = await A.ask('Set the scale', { label: 'Real distance between the two points', placeholder: "90 or 90'-0\"", okText: 'Set scale', check: x => parseFeet(x) > 0 ? '' : 'Enter feet, like 90, 90.5 or 90\'-6"' });
        $('#tmp').innerHTML = ''; if (v == null) return;
        await S.drawings.calibrate(pid, s.id, { points: pts, feet: parseFeet(v) }); ui.tool = 'pan'; A.toast('Scale set for ' + s.sheet_number); return refresh();
      }
      const note = ui.tool === 'cloud' || ui.tool === 'arrow'; return add({ takeoff_item_id: note || !it ? '' : it.id, geometry_json: { points: pts }, markup_type: ui.tool, layer_id: note ? 'notes' : layer, label: ui.preset && ui.preset.label || '' }, `Added ${ui.tool}`);
    }));
  }
  const delSel = guard(async () => { const m = P.markups.find(x => x.id === ui.sel); if (!m) return; ui.sel = ''; await setMarkups(P.markups.filter(x => x.id !== m.id), 'Deleted ' + (m.label || m.markup_type)); A.toast('Deleted. Undo brings it back.'); });
  document.addEventListener('keydown', e => {
    if (route.view !== 'draw' || !P || !ui.keys || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || $('.modal-backdrop') || e.altKey) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) { if (k === 'z') { e.preventDefault(); (e.shiftKey ? redo : undo)(); } else if (k === 'y') { e.preventDefault(); redo(); } return; }
    if (k === 'enter' && ui.path.length) { e.preventDefault(); return ui.keys.finish(); } if (k === 'escape') return ui.keys.cancel(); if ((k === 'backspace' || k === 'delete') && ui.keys.back()) return e.preventDefault();
    const t = TOOLS.find(x => x && x[2].toLowerCase() === k);
    if (t) ui.keys.tool(t[0]); else if (k === 'f') ui.keys.fit(); else if (k === '+' || k === '=') ui.keys.zoom(0.77); else if (k === '-') ui.keys.zoom(1.3); else if ((k === 'delete' || k === 'backspace') && ui.sel) delSel();
  });

  /* ---------- markup register: every markup with its measurements and the takeoff's own columns ---------- */
  function register() {
    const pid = P.project.id, cols = P.project.columns || [], f = ui.reg, one = (v, d = 1) => v == null ? '' : num(v, d);
    const all = P.markups.map(m => { const it = itemOf(m.takeoff_item_id), s = sheetOf(m.sheet_id); return { m, it, s, v: BM.cells(m, sizeOf(m), P.calibrations, it, cols), kind: kindOf(m), layer: (P.layers.find(l => l.id === m.layer_id) || {}).name || '' }; });
    const kinds = [...new Set(all.map(r => r.kind))].sort(), used = P.sheets.filter(s => all.some(r => r.s === s)), opt = (list, v, any) => A.options(list, v, any);
    frame(`<div class="toolbar"><div class="filters"><input type="text" id="gq" placeholder="Search markups…" aria-label="Search markups" value="${esc(f.q)}" /><select id="gt" aria-label="Kind">${opt(kinds, f.type, 'Any kind')}</select><select id="gs" aria-label="Sheet"><option value="">Any sheet</option>${used.map(s => `<option value="${s.id}" ${f.sheet === s.id ? 'selected' : ''}>${esc(s.sheet_number)}</option>`).join('')}</select><select id="gl" aria-label="Layer">${opt([...new Set(all.map(r => r.layer))].sort(), f.layer, 'Any layer')}</select><select id="gv" aria-label="Status">${opt(['Verified', 'Suggested', 'Rejected'], f.st, 'Any status')}</select></div>
        <div class="filters"><label class="check">Precision <select id="gp2">${BM.PRECISIONS.map(([v, l]) => `<option value="${v}" ${(P.project.precision || '1') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label><button type="button" class="btn-sm" id="gc">Columns…</button><button type="button" class="btn-sm" id="gx">Download CSV</button></div></div>
      <section class="panel"><h2>Markup register</h2><p class="bm-sums" id="gsum"></p><div class="table-wrap" id="gtb"></div></section>`);
    const T = [{ key: 'kind', label: 'Kind', get: r => r.kind, html: r => `<a href="#draw-${pid}-${r.s.id}" data-gm="${r.m.id}">${esc(r.kind)}</a>` }, { key: 'label', label: 'Label', get: r => r.m.label }, { key: 'line', label: 'Line', get: r => r.it ? r.it.mark_tag : '' }, { key: 'sheet', label: 'Sheet', get: r => r.s.sheet_number, html: r => `${esc(r.s.sheet_number)}<div class="muted small">page ${r.s.page_number}</div>`, csv: r => r.s.sheet_number }, 
      ...[['length', 'Length', long], ['area', 'Area (SF)', one], ['perimeter', 'Perimeter', long], ['volume', 'Volume (CF)', one], ['angle', 'Angle', one]].filter(([k]) => all.some(r => r.v[k] != null)).map(([k, l, show]) => ({ key: k, label: l, num: true, get: r => r.v[k] == null ? '' : r.v[k], sort: r => r.v[k] == null ? -1 : r.v[k], html: r => r.v.problem && k === 'length' ? `<span class="due-soon">${esc(r.v.problem)}</span>` : r.v[k] == null ? '' : esc(show(r.v[k])), csv: r => r.v[k] == null ? '' : +r.v[k].toFixed(3) })),
      ...cols.map(k => ({ key: k.id, label: k.name, num: k.type === 'number' || k.type === 'formula', get: r => r.v.custom[k.id], html: r => customField(k, r.m, r.v.custom, ''), csv: r => k.type === 'formula' && r.v.custom[k.id] !== '' ? +r.v.custom[k.id].toFixed(4) : r.v.custom[k.id] })),
      { key: 'layer', label: 'Layer', get: r => r.layer }, { key: 'by', label: 'Marked by', get: r => r.m.created_by, html: r => `${esc(r.m.created_by)}<div class="muted small">${esc(A.prettyDate(String(r.m.created_at).slice(0, 10)))}</div>`, csv: r => r.m.created_by }, { key: 'st', label: 'Status', get: r => r.m.verification_status, html: r => pill(r.m.verification_status) }];
    let shownRows = [];
    const paint = () => {
      shownRows = all.filter(r => (!f.type || r.kind === f.type) && (!f.sheet || r.s.id === f.sheet) && (!f.layer || r.layer === f.layer) && (!f.st || r.m.verification_status === f.st) && (!f.q || A.norm([r.kind, r.m.label, r.it && r.it.mark_tag, r.s.sheet_number, r.layer, ...cols.map(k => r.v.custom[k.id])].join(' ')).includes(A.norm(f.q))));
      const ok = shownRows.filter(r => r.m.verification_status === 'Verified'), sum = get => ok.reduce((n, r) => n + (+get(r) || 0), 0), by = t => ok.filter(r => t.includes(r.m.markup_type)), part = (l, x) => x ? `<span>${esc(l)} <b>${esc(x)}</b></span>` : '';
      const len = by(['length', 'polylength']).reduce((n, r) => n + (r.v.length || 0), 0), area = by(['area', 'polygon']).reduce((n, r) => n + (r.v.area || 0), 0), vol = by(['volume']).reduce((n, r) => n + (r.v.volume || 0), 0), per = by(['perimeter']).reduce((n, r) => n + (r.v.perimeter || 0), 0);
      $('#gsum').innerHTML = `<span><b>${shownRows.length}</b> of ${all.length} markups</span>${part('Counted', num(by(['count']).length))}${part('Length', len && long(len))}${part('Area', area && num(area, 1) + ' SF')}${part('Perimeter', per && long(per))}${part('Volume', vol && num(vol, 1) + ' CF')}${cols.filter(k => (k.type === 'number' || k.type === 'formula') && !k.name.includes('%')).map(k => part(k.name, num(sum(r => r.v.custom[k.id]), 2))).join('')}${ok.length < shownRows.length ? '<span class="muted">Totals leave out suggested and rejected markups.</span>' : ''}`;
      A.dataTable($('#gtb'), { key: 'beamermarks', rows: shownRows, cols: T, empty: all.length ? 'No markups match these filters.' : 'No markups yet. Count or measure something in the Workspace.', onRow: r => { ui.sel = ''; show(r.m); } });
    };
    const show = m => { ui.sheet = m.sheet_id; ui.vb = null; ui.sel = m.id; ui.tab = 'detail'; ui.tool = 'select'; go('draw', pid, m.sheet_id); };
    paint();
    $('#gtb').addEventListener('click', e => { const b = e.target.closest('[data-gm]'); if (b) { e.preventDefault(); show(P.markups.find(m => m.id === b.dataset.gm)); } });
    $('#gtb').addEventListener('change', guard(e => { const b = e.target.closest('[data-cc]'); if (!b) return; const v = b.type === 'number' ? (b.value === '' ? '' : +b.value) : b.value, k = cols.find(c => c.id === b.dataset.cc); return setMarkups(P.markups.map(m => m.id === b.dataset.cm ? { ...m, custom: { ...m.custom, [k.id]: v } } : m), 'Set ' + k.name); }));
    [['#gq', 'q', 'input'], ['#gt', 'type', 'change'], ['#gs', 'sheet', 'change'], ['#gl', 'layer', 'change'], ['#gv', 'st', 'change']].forEach(([s, k, ev]) => $(s).addEventListener(ev, e => { f[k] = e.target.value; paint(); }));
    $('#gp2').addEventListener('change', doIt(e => S.projects.setPrefs(pid, { precision: e.target.value })));
    $('#gx').addEventListener('click', () => A.downloadCsv(`${P.project.project_number || 'takeoff'}-markups.csv`, T.map(c => ({ label: c.label, get: c.get, csv: c.key === 'length' || c.key === 'perimeter' || c.csv ? c.csv : undefined })).concat([{ label: 'File', get: r => r.s.file_name }, { label: 'Page', get: r => r.s.page_number }]), shownRows));
    $('#gc').addEventListener('click', columnsBox);
  }
  /** Add or remove the takeoff's own columns */
  function columnsBox() {
    const pid = P.project.id, cols = P.project.columns || [], usedBy = k => cols.filter(c => c.type === 'formula' && c.id !== k.id && c.formula.toLowerCase().includes(k.name.toLowerCase()));
    const m = A.modal('Your columns', `${cols.length ? `<ul class="bm-list">${cols.map(k => `<li><div><b>${esc(k.name)}</b><div class="muted small">${esc(k.type === 'formula' ? '= ' + k.formula.replace(/^\s*=/, '').trim() : k.type === 'choice' ? 'Choice: ' + k.options.join(', ') : k.type === 'number' ? 'Number' : 'Text')}</div></div><button type="button" class="btn-sm" data-kx="${k.id}">Remove</button></li>`).join('')}</ul>` : '<p class="muted">Add columns for anything you track on markups, such as Finish, Phase, Waste % or a price. A formula works out a number from other columns.</p>'}<div class="modal-actions"><button type="button" class="btn-primary" id="kNew">Add column</button></div>`);
    $$('[data-kx]', m.el).forEach(b => b.addEventListener('click', async () => { const k = cols.find(c => c.id === b.dataset.kx), u = usedBy(k); m.close(); if (u.length) return A.toast(`${k.name} is used in the formula ${u[0].name}. Remove that one first.`, true); if (await A.confirmBox(`Remove the column ${k.name} and its values?`, 'Remove')) doIt(() => S.projects.setPrefs(pid, { columns: cols.filter(c => c !== k) }), 'Removed')(); }));
    $('#kNew', m.el).addEventListener('click', doIt(async () => {
      m.close(); const d = await form('Add column', [['name', 'Name', { required: true, placeholder: 'Waste %' }], ['type', 'Kind', { options: [['text', 'Text'], ['number', 'Number'], ['choice', 'Choice from a list'], ['formula', 'Formula']] }], ['options', 'Choices, separated by commas', { full: true, placeholder: 'Only for a choice column' }], ['formula', 'Formula', { full: true, placeholder: '[Area] * (1 + [Waste %] / 100)' }]], {}, 'Add column'); if (!d) return false;
      const taken = [...BM.NAMES, ...cols.map(c => c.name)]; if (/[[\]]/.test(d.name)) throw new Error('A column name cannot have square brackets.'); if (taken.some(n => n.toLowerCase() === d.name.toLowerCase())) throw new Error(`There is already a column called ${d.name}.`);
      const options = d.options.split(',').map(x => x.trim()).filter(Boolean); if (d.type === 'choice' && !options.length) throw new Error('Type the choices, separated by commas.');
      if (d.type === 'formula') { const bad = BM.check(d.formula, taken); if (bad) throw new Error(`${bad}. You can use: ${taken.join(', ')}.`); }
      await S.projects.setPrefs(pid, { columns: [...cols, { id: 'k' + Date.now().toString(36), name: d.name, type: d.type, ...(d.type === 'choice' ? { options } : {}), ...(d.type === 'formula' ? { formula: d.formula } : {}) }] });
    }, 'Column added'));
  }

  /* ---------- quantities ---------- */
  async function editItem(it) {
    await doIt(async () => {
      const d = await form(it ? 'Edit ' + it.mark_tag : 'Add takeoff line', [['mark_tag', 'Mark', { required: true, placeholder: 'SF3' }], ['item_type', 'Type', { options: ITEM_TYPES }], ['description', 'Description', { full: true }], ['width', 'Width (ft)', { type: 'number' }], ['height', 'Height (ft)', { type: 'number' }], ['quantity', 'Quantity', { type: 'number' }], ['unit', 'Unit', { options: ['EA', 'SF', 'LF', 'SET'] }],
        ['horiz', 'Horizontal members', { type: 'number' }], ['vert', 'Vertical members', { type: 'number' }], ['door', 'Door', { options: DOORS }], ['dim_source', 'Where the size came from', { options: ['Manual', 'Schedule', 'Measured', ...(it && !['Manual', 'Schedule', 'Measured'].includes(it.dim_source) ? [it.dim_source] : [])] }], ['building', 'Building'], ['elevation', 'Elevation'], ['source_sheet_id', 'Source sheet', { options: [['', 'Not set'], ...P.sheets.map(s => [s.id, `${s.sheet_number} ${s.sheet_title}`])] }], ['finish', 'Finish'],
        ['glass_spec', 'Glass', { full: true }], ['frame_system', 'Frame / system', { full: true }], ['notes', 'Notes', { type: 'area' }]], it || { unit: 'EA', quantity: 1, horiz: 2, vert: 2, building: P.project.building || 'Building A', source_sheet_id: route.view === 'draw' ? ui.sheet : '', item_type: 'Storefront', dim_source: 'Manual' });
      if (!d) return false;
      const saved = await S.takeoff.saveItem(P.project.id, it ? { id: it.id, ...d } : d); if (!it) ui.item = saved.id;
    }, it ? 'Saved' : 'Line added')();
  }
  /** Approved, confirmed and unconfirmed quantities, never mixed */
  function split() { const L = P.items.filter(live); return [['Approved', sums(L.filter(i => i.status === 'Approved'))], ['Confirmed, not approved', sums(L.filter(i => i.status === 'Confirmed'))], ['Not confirmed', sums(L.filter(i => !['Approved', 'Confirmed'].includes(i.status)))]]; }
  const stateBar = () => `<div class="bm-state">${split().map(([l, t]) => `<div><span>${l}</span><b>${num(t.n)}</b> openings, ${num(t.sf)} SF</div>`).join('')}</div>`;
  function qty() {
    const pid = P.project.id, q = A.norm(ui.q);
    const rows = P.items.filter(i => (!ui.st || stText(i) === ui.st) && (!q || A.norm([i.mark_tag, i.description, i.item_type, i.glass_spec, i.frame_system, sheetNo(i.source_sheet_id)].join(' ')).includes(q)));
    const key = i => ui.group === 'sheet' ? sheetNo(i.source_sheet_id) || 'No sheet' : i[ui.group] || 'Not set';
    const groups = ui.group ? [...new Set(rows.map(key))].sort() : [''];
    ui.picked = new Set([...ui.picked].filter(id => rows.some(r => r.id === id)));
    frame(`<div class="toolbar"><div class="filters"><input type="text" id="qq" placeholder="Search mark, glass, sheet…" aria-label="Search lines" value="${esc(ui.q)}" /><select id="qs" aria-label="Status">${A.options([...new Set(P.items.map(stText))].sort(), ui.st, 'Any status')}</select>
        <select id="qg" aria-label="Group by">${[['building', 'Group by building'], ['elevation', 'Group by elevation'], ['sheet', 'Group by sheet'], ['item_type', 'Group by type'], ['', 'No groups']].map(([k, l]) => `<option value="${k}" ${ui.group === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="filters"><button type="button" class="btn-sm" id="qx">Download CSV</button><button type="button" class="btn-primary" id="qa">+ Add line</button></div></div>
      ${ui.picked.size ? `<div class="bm-bulk"><b>${ui.picked.size} selected</b>${canApprove() ? '<button type="button" class="btn-sm" id="bOk">Approve</button>' : ''}<button type="button" class="btn-sm" id="bCon">Confirm</button><button type="button" class="btn-sm" id="bRev">Send back to review</button><select id="bSt" aria-label="Set another status"><option value="">Other status…</option><option>Requires verification</option><option>Rejected</option><option>Superseded</option></select><button type="button" class="btn-sm" id="bBld">Set building…</button><button type="button" class="btn-sm" id="bGl">Set glass…</button></div>` : ''}
      ${stateBar()}<div class="table-scroll"><table class="data-table bm-grid"><thead><tr><th><input type="checkbox" id="qall" aria-label="Select all" ${rows.length && ui.picked.size === rows.length ? 'checked' : ''} /></th><th>Mark</th><th>Type</th><th>Description</th><th class="num">Width (ft)</th><th class="num">Height (ft)</th><th class="num">Quantity</th><th class="num">Marked</th><th class="num">Total SF</th><th>Glass</th><th>Source</th><th>Status</th><th></th></tr></thead><tbody>
      ${groups.map(g => { const list = rows.filter(r => !ui.group || key(r) === g); return (ui.group ? `<tr class="bm-group"><td></td><td colspan="5">${esc(g)}</td><td class="num" data-label="Quantity">${num(sums(list.filter(live)).n)}</td><td></td><td class="num" data-label="Total SF">${num(sums(list.filter(live)).sf)}</td><td colspan="4"></td></tr>` : '') + list.map(r => { const n = countsOf(r); return `<tr class="${live(r) ? '' : 'bm-dead'}"><td><input type="checkbox" data-pick="${r.id}" aria-label="Select ${esc(r.mark_tag)}" ${ui.picked.has(r.id) ? 'checked' : ''} /></td><td data-label="Mark"><b>${esc(r.mark_tag)}</b></td><td data-label="Type">${esc(r.item_type)}</td><td class="t-wrap" data-label="Description">${esc(r.description)}${r.notes ? `<div class="muted small">${esc(r.notes)}</div>` : ''}</td>
        ${['width', 'height', 'quantity'].map(k => `<td class="num" data-label="${{ width: 'Width (ft)', height: 'Height (ft)', quantity: 'Quantity' }[k]}"><input type="number" min="0" step="any" data-f="${k}" data-id="${r.id}" value="${esc(r[k])}" aria-label="${esc(r.mark_tag)} ${k}" /></td>`).join('')}<td class="num ${n === +r.quantity ? '' : 'due-soon'}" data-label="Marked">${n}</td><td class="num" data-label="Total SF">${num(r.width * r.height * r.quantity)}</td><td class="t-wrap" data-label="Glass">${esc(r.glass_spec)}</td>
        <td data-label="Source">${r.source_sheet_id ? `<a href="#draw-${pid}-${r.source_sheet_id}">${esc(sheetNo(r.source_sheet_id))}</a>` : 'Not set'}<div class="muted small">${esc(r.dim_source)}</div></td><td data-label="Status">${pill(stText(r))}</td><td><button type="button" class="btn-sm" data-ed="${r.id}">Edit</button> <button type="button" class="icon-btn" data-hi="${r.id}" title="History of ${esc(r.mark_tag)}" aria-label="History of ${esc(r.mark_tag)}">🕘</button></td></tr>`; }).join(''); }).join('')}
      ${rows.length ? `<tr class="bm-total"><td></td><td colspan="5">Total shown</td><td class="num" data-label="Quantity">${num(sums(rows.filter(live)).n)}</td><td></td><td class="num" data-label="Total SF">${num(sums(rows.filter(live)).sf)}</td><td colspan="4"></td></tr>` : '<tr><td colspan="13" class="muted">No lines here yet. Add one, or clear the search.</td></tr>'}</tbody></table></div>
      <p class="muted small">Changing a size or quantity on a confirmed or approved line sends it back to review. Rejected and superseded lines stay on record and are left out of every total. ${canApprove() ? '' : 'Approving needs a reviewer or a Hub admin.'}</p>`);
    $('#qq').addEventListener('input', A.debounce(e => { ui.q = e.target.value; const p = e.target.selectionStart; qty(); const x = $('#qq'); x.focus(); x.setSelectionRange(p, p); }, 200));
    $('#qs').addEventListener('change', e => { ui.st = e.target.value; qty(); }); $('#qg').addEventListener('change', e => { ui.group = e.target.value; qty(); });
    $('#qa').addEventListener('click', () => editItem(null));
    $('#qx').addEventListener('click', () => S.projects.exported(P.project.id, 'quantities') || A.downloadCsv(`${P.project.project_number || 'takeoff'}-quantities.csv`, [['Building', 'building'], ['Elevation', 'elevation'], ['Mark', 'mark_tag'], ['Type', 'item_type'], ['Description', 'description'], ['Width (ft)', 'width'], ['Height (ft)', 'height'], ['Quantity', 'quantity'], ['Glass', 'glass_spec'], ['Frame / system', 'frame_system'], ['Finish', 'finish'], ['Status', 'status'], ['Notes', 'notes']].map(([label, k]) => ({ label, get: r => r[k] })).concat({ label: 'Sheet', get: r => sheetNo(r.source_sheet_id) }), rows));
    $('#qall').addEventListener('change', e => { ui.picked = new Set(e.target.checked ? rows.map(r => r.id) : []); qty(); });
    $$('[data-pick]', root).forEach(b => b.addEventListener('change', () => { b.checked ? ui.picked.add(b.dataset.pick) : ui.picked.delete(b.dataset.pick); qty(); }));
    $$('[data-f]', root).forEach(b => b.addEventListener('change', () => { const v = parseFloat(b.value); if (!(v >= 0)) { A.toast('Enter a number, 0 or more.', true); b.value = itemOf(b.dataset.id)[b.dataset.f]; return; } doIt(() => S.takeoff.saveItem(pid, { id: b.dataset.id, [b.dataset.f]: v }))(); }));
    $$('[data-ed]', root).forEach(b => b.addEventListener('click', () => editItem(itemOf(b.dataset.ed))));
    $$('[data-hi]', root).forEach(b => b.addEventListener('click', () => { const it = itemOf(b.dataset.hi), h = P.revisions.filter(r => r.takeoff_item_id === it.id); const m = A.modal('History of ' + it.mark_tag, `${h.length ? `<ul class="bm-list">${h.map(r => `<li><div>${esc(r.field)}: ${esc(r.old_value)} → <b>${esc(r.new_value)}</b>${r.reason ? ` (${esc(r.reason)})` : ''}<div class="muted small">${esc(r.changed_by)}, ${esc(new Date(r.changed_at).toLocaleString())}</div></div></li>`).join('')}</ul>` : '<p class="muted">No size or quantity changes yet.</p>'}<div class="modal-actions"><button type="button" class="btn-danger" data-rm>Remove this line</button></div>`);
      $('[data-rm]', m.el).addEventListener('click', async () => { m.close(); if (await A.confirmBox(`Remove ${it.mark_tag} and its marks on the drawings?`, 'Remove')) doIt(async () => { await S.takeoff.remove(pid, it.id); ui.undo = []; ui.redo = []; if (ui.item === it.id) ui.item = ''; ui.sel = ''; }, 'Removed')(); }); }));
    const ids = () => [...ui.picked], after = fn => doIt(async () => { const r = await fn(); if (r !== false) ui.picked.clear(); return r; }, 'Updated');
    if ($('#bOk')) $('#bOk').addEventListener('click', after(() => S.takeoff.setStatus(pid, ids(), 'Approved')));
    if ($('#bCon')) { $('#bCon').addEventListener('click', after(() => S.takeoff.setStatus(pid, ids(), 'Confirmed'))); $('#bSt').addEventListener('change', e => { const v = e.target.value; if (v) after(() => S.takeoff.setStatus(pid, ids(), v))(); }); }
    if ($('#bRev')) { $('#bRev').addEventListener('click', after(() => S.takeoff.setStatus(pid, ids(), 'Needs review')));
      [['#bBld', 'building', 'Building'], ['#bGl', 'glass_spec', 'Glass']].forEach(([s, k, l]) => $(s).addEventListener('click', after(async () => { const v = await A.ask(`Set ${l.toLowerCase()} on ${ui.picked.size} lines`, { label: l, okText: 'Set' }); return v ? S.takeoff.bulk(pid, ids(), k, v) : false; }))); }
  }

  /* ---------- summary (screen and paper share this) ---------- */
  function rollup(name, key) { const m = new Map(); P.items.filter(i => i.status === 'Approved').forEach(i => { const k = key(i) || 'Not set', r = m.get(k) || [0, 0]; r[0] += +i.quantity; r[1] += i.width * i.height * i.quantity; m.set(k, r); }); return `<div><h2>${name}</h2><table><thead><tr><th></th><th class="num">Quantity</th><th class="num">SF</th></tr></thead><tbody>${[...m].map(([k, r]) => `<tr><td>${esc(k)}</td><td class="num">${num(r[0])}</td><td class="num">${num(r[1])}</td></tr>`).join('') || '<tr><td colspan="3">Nothing approved yet.</td></tr>'}</tbody></table></div>`; }
  const NOTES = [['inclusions', 'Inclusions'], ['exclusions', 'Exclusions'], ['assumptions', 'Assumptions'], ['alternates', 'Alternates'], ['clarifications', 'Clarifications']];
  const lineTable = (list, empty, st) => `<div class="table-wrap"><table><thead><tr><th>Type</th><th>Mark</th><th>Description</th><th class="num">Width</th><th class="num">Height</th><th>Glass</th><th>Frame / system</th><th class="num">Quantity</th><th>Unit</th><th class="num">SF</th><th>Sheet</th>${st ? '<th>Status</th>' : ''}</tr></thead><tbody>${list.map(i => `<tr><td>${esc(i.item_type)}</td><td><b>${esc(i.mark_tag)}</b></td><td>${esc(i.description)}</td><td class="num">${feet(i.width)}</td><td class="num">${feet(i.height)}</td><td>${esc(i.glass_spec)}</td><td>${esc(i.frame_system)}</td><td class="num">${num(i.quantity)}</td><td>${esc(i.unit)}</td><td class="num">${num(i.width * i.height * i.quantity)}</td><td>${esc(sheetNo(i.source_sheet_id))}</td>${st ? `<td>${esc(stText(i))}</td>` : ''}</tr>`).join('') + (list.length ? `<tr class="bm-total"><td colspan="7">Total</td><td class="num">${num(sums(list).n)}</td><td></td><td class="num">${num(sums(list).sf)}</td><td></td>${st ? '<td></td>' : ''}</tr>` : `<tr><td colspan="12">${empty}</td></tr>`)}</tbody></table></div>`;
  /** What was measured on the drawings, added up by kind */
  function measuredTable() {
    const m = new Map(); P.markups.filter(x => x.verification_status === 'Verified' && BM.SCALED.includes(x.markup_type)).forEach(x => { const v = valuesOf(x), k = kindOf(x), r = m.get(k) || { n: 0, length: 0, area: 0, volume: 0, sheets: new Set() }; r.n++; r.length += v.length || (x.markup_type === 'perimeter' ? v.perimeter || 0 : 0); r.area += ['area', 'polygon'].includes(x.markup_type) ? v.area || 0 : 0; r.volume += v.volume || 0; r.sheets.add(sheetNo(x.sheet_id)); m.set(k, r); });
    return m.size ? `<h2>Measured on the drawings</h2><table><thead><tr><th>Kind</th><th class="num">Markups</th><th class="num">Length</th><th class="num">SF</th><th class="num">CF</th><th>Sheets</th></tr></thead><tbody>${[...m].map(([k, r]) => `<tr><td>${esc(k)}</td><td class="num">${r.n}</td><td class="num">${r.length ? long(r.length) : ''}</td><td class="num">${r.area ? num(r.area, 1) : ''}</td><td class="num">${r.volume ? num(r.volume, 1) : ''}</td><td>${esc([...r.sheets].join(', '))}</td></tr>`).join('')}</tbody></table>` : '';
  }
  function summaryDoc() {
    const rest = P.items.filter(i => live(i) && i.status !== 'Approved');
    const p = P.project, open = issues(), index = P.files.length ? P.sheets.filter(s => scaleOf(s.id) || P.markups.some(m => m.sheet_id === s.id) || P.items.some(i => i.source_sheet_id === s.id)) : P.sheets;
    return `<div class="bm-meta bm-dl">${[['Project', p.name], ['Number', p.project_number], ['GC / client', p.client_gc], ['Location', p.address], ['Bid date', A.prettyDate(p.bid_due_at)], ['Drawing set', `${p.drawing_set || ''} Rev ${p.revision || ''}`], ['Prepared by', p.estimator_id], ['Reviewed by', p.status === 'Approved' ? `${p.reviewed_by}, ${new Date(p.reviewed_at).toLocaleDateString()}` : 'Not reviewed yet'], ['Status', p.status], ['Generated', new Date().toLocaleString()]].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v || 'Not set')}</dd></div>`).join('')}</div>
      ${stateBar()}
      <h2>Approved quantities</h2>${lineTable(P.items.filter(i => i.status === 'Approved'), 'Nothing is approved yet.')}
      ${rest.length ? `<h2>Not approved yet</h2><p>${rest.length === 1 ? 'This line is' : `These ${rest.length} lines are`} not part of the approved totals.</p>${lineTable(rest, '', true)}` : ''}
      ${P.items.some(i => i.status === 'Approved') ? `<h2>Approved totals</h2>
      <div class="bm-dl" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">${rollup('By type', i => i.item_type)}${rollup('By building', i => i.building)}${rollup('By elevation', i => i.elevation)}${rollup('By sheet', i => sheetNo(i.source_sheet_id))}</div>` : ''}
      ${measuredTable()}<h2>Scope notes</h2><dl class="bm-dl">${NOTES.map(([k, l]) => `<div><dt>${l}</dt><dd>${esc(P.summary[k] || 'None')}</dd></div>`).join('')}</dl>
      <h2>Outstanding items (${open.length})</h2>${open.length ? `<ul>${open.map(i => `<li>${esc(i.text)}</li>`).join('')}</ul>` : '<p>None.</p>'}
      <h2>Drawing index</h2>${P.sheets.length > index.length ? `<p>${index.length} of ${P.sheets.length} sheets: the ones used in this takeoff.</p>` : ''}<table><thead><tr><th>Sheet</th><th>Title</th><th>Revision</th><th>Date</th><th>Page</th></tr></thead><tbody>${index.map(s => `<tr><td>${esc(s.sheet_number)}</td><td>${esc(s.sheet_title)}</td><td>${esc(s.revision)}</td><td>${esc(A.prettyDate(s.date))}</td><td>${s.page_number}</td></tr>`).join('')}</tbody></table>`;
  }
  const printIt = guard(async () => {
    const marked = P.sheets.filter(s => P.markups.some(m => m.sheet_id === s.id && m.verification_status === 'Verified')), pics = {};
    for (const s of marked) if (s.file_id && !(docs.get(s.file_id) || {}).doc) throw new Error(`Open ${s.file_name} in the workspace first, so its marked-up sheets can be printed.`);
    const mine = marked.filter(s => s.file_id); let n = 0;
    try { for (const s of mine) { A.toast(`Preparing sheet ${++n} of ${mine.length}…`); pics[s.id] = await PDF.picture(docs.get(s.file_id).doc, s.page_number); const i = new Image(); i.src = pics[s.id]; await i.decode(); } }
    catch (e) { Object.values(pics).forEach(URL.revokeObjectURL); throw e; }
    $('#bmPrint').innerHTML = `<div class="bm-paper"><h1>ABCO Glazing takeoff: ${esc(P.project.name)}</h1>${P.project.status === 'Approved' ? '' : '<p><b>DRAFT, not approved</b></p>'}${summaryDoc()}</div>${marked.map(s => `<div class="bm-sheet"><h2>${esc(s.sheet_number)} ${esc(s.sheet_title)}</h2><svg viewBox="0 0 ${PDF.geometry.size(pageOf(s), turnOf(s)).w} ${PDF.geometry.size(pageOf(s), turnOf(s)).h}"><g transform="${PDF.geometry.transform(pageOf(s), turnOf(s))}">${pics[s.id] ? `<image href="${pics[s.id]}" width="${pageOf(s).w}" height="${pageOf(s).h}"/>` : art(s)}${legend(s.id)}${P.markups.filter(m => m.sheet_id === s.id && m.verification_status === 'Verified').map(m => shape(m, scaleOf(s.id), { paper: true })).join('')}</g></svg></div>`).join('')}`;
    document.body.classList.add('bm-printing');
    window.addEventListener('afterprint', () => { document.body.classList.remove('bm-printing'); $('#bmPrint').innerHTML = ''; Object.values(pics).forEach(URL.revokeObjectURL); }, { once: true });
    window.print(); S.projects.exported(P.project.id, 'takeoff PDF');
  });
  function summary() {
    frame(`<div class="toolbar"><span class="muted">Page 1 of the takeoff PDF, built from the takeoff lines.</span><div class="filters"><button type="button" class="btn-sm" id="sn">Edit scope notes</button><button type="button" class="btn-primary" id="sp">Print / save as PDF</button></div></div><section class="panel bm-doc">${summaryDoc()}</section>`);
    $('#sp').addEventListener('click', printIt);
    $('#sn').addEventListener('click', doIt(async () => { const d = await form('Scope notes', NOTES.map(([k, l]) => [k, l, { type: 'area' }]), P.summary); return d ? S.projects.saveSummary(P.project.id, d) : false; }, 'Saved'));
  }

  /* ---------- pricing ---------- */
  function price() {
    const pr = P.pricing, L = S.pricing.LAYOUT, r = pr.rates, ready = P.items.filter(i => i.status === 'Approved'), held = P.items.filter(i => live(i) && i.status !== 'Approved');
    const rows = ready.map(i => ({ it: i, g: S.pricing.groupOf(i), ...S.pricing.row(i, pr) }));
    const groups = [...L.groups, 'Other'].filter(g => rows.some(x => x.g === g)), sum = k => rows.reduce((n, x) => n + x[k], 0);
    const sumKeys = ['hardware', 'totalGlass', 'totalFrame', 'doorCost', 'total', 'customer', 'sfTotal'];
    const cell = (x, c) => c.key === 'hardware' ? `<input type="number" min="0" step="any" data-hw="${x.it.id}" value="${esc(x.hardware)}" aria-label="${esc(x.type)} hardware" />` : c.num == null ? esc(x[c.key]) : num(x[c.key], c.num);
    const RATES = [['frame', 'Frame, per LF'], ['glass', 'Glass, per SF'], ['single', 'Single door, each'], ['double', 'Double door, each'], ['multiplier', 'Customer price = cost x']];
    frame(`<section class="panel"><h2>Google pricing / takeoff sheet</h2><p class="muted small">Use the Google Sheet already linked to this project in Estimation. You can also add or change its link in Project Setup. The link opens in your signed-in company Google account.</p><div class="x-actions"><button type="button" class="btn-sm" id="openPricingSheet">Open linked Google Sheet ↗</button><button type="button" class="btn-sm" id="editPricingSheet">Add / change sheet link</button><a class="btn-sm" href="estimation.html" target="_blank" rel="noopener">Open Estimation ↗</a></div><p class="muted small">${P.project.pricing_sheet_url ? 'A project sheet link is saved.' : 'No sheet link is saved in this BEAMER takeoff yet.'}</p></section>
      <section class="panel"><h2>Rates <span class="chip chip-warn">Made-up numbers</span></h2><div class="form-grid three">${RATES.map(([k, l]) => `<div class="form-group"><label for="rt_${k}">${esc(l)}</label><input id="rt_${k}" type="number" min="0" step="any" data-rate="${k}" value="${esc(r[k])}" /></div>`).join('')}</div>
        <p class="muted small">Labor, freight, tax and lifts are not on this sheet. Add them in the workbook.</p></section>
      ${held.length ? `<div class="bm-demo"><span><b>${held.length} line${held.length > 1 ? 's' : ''} left out</b> until approved: ${esc(held.map(i => i.mark_tag).join(', '))}</span><button type="button" class="btn-sm" data-goto="qty">Open quantities</button></div>` : ''}
      <section class="panel"><h2>Sheet preview <button type="button" class="btn-sm" id="pc" ${rows.length ? '' : 'disabled'}>Download CSV</button></h2><div class="table-wrap"><table class="bm-grid"><thead><tr>${L.columns.map(c => `<th class="${c.num == null ? '' : 'num'}">${esc(c.label)}</th>`).join('')}</tr></thead><tbody>
        ${groups.map(g => `<tr class="bm-group"><td colspan="${L.columns.length}">${esc(g)}</td></tr>${rows.filter(x => x.g === g).map(x => `<tr>${L.columns.map(c => `<td class="${c.num == null ? '' : 'num'}">${cell(x, c)}</td>`).join('')}</tr>`).join('')}`).join('')}
        ${rows.length ? `<tr class="bm-total">${L.columns.map((c, i) => `<td class="${c.num == null ? '' : 'num'}">${i === 0 ? 'Total' : sumKeys.includes(c.key) ? num(sum(c.key), 0) : ''}</td>`).join('')}</tr>` : `<tr><td colspan="${L.columns.length}" class="muted">Approve takeoff lines to see them priced here.</td></tr>`}</tbody></table></div></section>`);
    $('#openPricingSheet').addEventListener('click', () => {
      const url = P.project.pricing_sheet_url;
      if (url && A.safeLink(url, 'Open')) window.open(url, '_blank', 'noopener');
      else A.toast('No Google Sheet link is saved. Add its link or open the matching estimate in Estimation.', true);
    });
    $('#editPricingSheet').addEventListener('click', guard(async () => { const d = await form('Google pricing / takeoff sheet', [['pricing_sheet_url', 'Google Sheets URL', { required: true, full: true, placeholder: 'https://docs.google.com/spreadsheets/…' }]], { pricing_sheet_url: P.project.pricing_sheet_url || '' }, 'Save link'); if (!d) return false; return S.projects.save({ id: P.project.id, pricing_sheet_url: d.pricing_sheet_url }); }, 'Google Sheet link saved'));
    const pid = P.project.id, val = b => { const v = parseFloat(b.value); if (v >= 0) return v; A.toast('Enter a number, 0 or more.', true); draw(); return null; };
    $$('[data-rate]', root).forEach(b => b.addEventListener('change', () => { const v = val(b); if (v != null) doIt(() => S.pricing.save(pid, { rates: { ...r, [b.dataset.rate]: v } }))(); }));
    $$('[data-hw]', root).forEach(b => b.addEventListener('change', () => { const v = val(b); if (v != null) doIt(() => S.pricing.save(pid, { hardware: { ...pr.hardware, [b.dataset.hw]: v } }))(); }));
    $('#pc').addEventListener('click', () => S.projects.exported(P.project.id, 'pricing sheet') || A.downloadCsv(`${P.project.project_number || 'takeoff'}-pricing-sample.csv`, L.columns.map(c => ({ label: c.label, get: x => c.num == null ? x[c.key] : Math.round(x[c.key] * 100) / 100 })), rows));
  }

  /* ---------- vendors ---------- */
  const expired = p => p.expiry_date && p.expiry_date < A.todayIso();
  const pState = p => p.state !== 'Active' ? p.state : expired(p) ? 'Expired' : 'Active';
  async function vendors() {
    const D = await S.vendors.all(), q = A.norm(ui.vq);
    const list = D.vendors.filter(v => (ui.vIn || v.active) && (!q || A.norm([v.company_name, v.contact_name, v.categories, v.territory, ...D.products.filter(p => p.vendor_id === v.id).map(p => p.product_line + ' ' + p.description)].join(' ')).includes(q)));
    const pend = D.prices.filter(p => p.state === 'Pending review'), prodOf = id => D.products.find(p => p.id === id), venOf = id => D.vendors.find(v => v.id === id);
    const VF = [['company_name', 'Company', { required: true, full: true }], ['contact_name', 'Contact'], ['email', 'Email', { type: 'email' }], ['phone', 'Phone'], ['website', 'Website'], ['categories', 'Categories', { placeholder: 'Frames, Glass, Hardware' }], ['territory', 'Region'], ['lead_time', 'Lead time'], ['terms', 'Terms'], ['notes', 'Notes', { type: 'area' }]];
    const cats = [...new Set(D.products.map(p => p.category))];
    frame(`<div class="toolbar"><div class="filters"><input type="text" id="vq" placeholder="Search vendor, product, region…" aria-label="Search vendors" value="${esc(ui.vq)}" /><label class="check"><input type="checkbox" id="vi" ${ui.vIn ? 'checked' : ''} /> Show inactive</label></div><div class="filters"><button type="button" class="btn-sm" id="vR">Research a price</button><button type="button" class="btn-sm" id="vendorResearch">Research prices with Claude ↗</button><button type="button" class="btn-sm" id="vendorQuoteHelp">Add a vendor quote</button><button type="button" class="btn-primary" id="vn">+ Add vendor</button></div></div>
      ${pend.length ? `<section class="panel"><h2>Prices waiting for review</h2><ul class="bm-list">${pend.map(p => { const pr = prodOf(p.vendor_product_id); return `<li><div><b>${esc(pr.product_line)}</b>, ${esc(venOf(pr.vendor_id).company_name)}: ${usd(p.unit_price)} per ${esc(p.unit)}<div class="muted small">${esc(p.source_type)}. Confidence: ${esc(p.confidence || 'not given')}. This is not a quote.</div></div>${canApprove() ? `<button type="button" class="btn-sm" data-pok="${p.id}">Approve</button><button type="button" class="btn-sm" data-pno="${p.id}">Reject</button>` : '<span class="muted small">Needs a reviewer</span>'}</li>`; }).join('')}</ul></section>` : ''}
      <section class="panel"><h2>Vendors</h2><div class="table-wrap" id="vt"></div></section>
      <section class="panel"><h2>Compare prices <select id="cc" style="width:auto" aria-label="Product category">${A.options(cats, ui.cat || cats[0])}</select></h2><div class="table-wrap" id="ct"></div></section>`);
    A.dataTable($('#vt'), { key: 'beamervendors', empty: 'No vendors match.', rows: list, onRow: v => vendorCard(v.id), cols: [{ key: 'c', label: 'Company', get: v => v.company_name, html: v => `<b>${esc(v.company_name)}</b>` }, { key: 'k', label: 'Categories', get: v => v.categories }, { key: 'p', label: 'Contact', get: v => v.contact_name, html: v => `${esc(v.contact_name)}<div class="muted small">${esc([v.email, v.phone].filter(Boolean).join(' · '))}</div>` }, { key: 'r', label: 'Region', get: v => v.territory }, { key: 'l', label: 'Lead time', get: v => v.lead_time }, { key: 'n', label: 'Products', num: true, get: v => D.products.filter(p => p.vendor_id === v.id).length }, { key: 's', label: 'Status', get: v => v.active ? 'Active' : 'Inactive', html: v => pill(v.active ? 'Active' : 'Inactive') }, { key: 'x', label: '', get: () => '', html: v => `<button type="button" class="btn-sm" data-vo="${v.id}">Open</button>` }] });
    $('#vt').addEventListener('click', e => { const b = e.target.closest('[data-vo]'); if (b) vendorCard(b.dataset.vo); });
    const cmp = () => {
      const cat = $('#cc').value; ui.cat = cat;
      const rows = D.products.filter(p => p.category === cat && p.active && venOf(p.vendor_id).active).map(p => ({ p, v: venOf(p.vendor_id), r: D.prices.filter(x => x.vendor_product_id === p.id && x.state === 'Active').sort((a, b) => b.effective_date.localeCompare(a.effective_date))[0] })).filter(x => x.r);
      const base = rows[0] || {};
      $('#ct').innerHTML = rows.length ? `<table><thead><tr><th>Vendor</th><th>Product</th><th>Specification</th><th class="num">Price</th><th>Unit</th><th>Source</th><th>Verified</th><th>Good until</th><th>Check</th></tr></thead><tbody>${rows.map(({ p, v, r: x }) => { const w = [x.unit !== base.r.unit ? `Different unit (${x.unit} against ${base.r.unit})` : '', p.specifications !== base.p.specifications ? 'Different specification' : '', expired(x) ? 'Price has expired' : ''].filter(Boolean); return `<tr><td>${esc(v.company_name)}</td><td>${esc(p.product_line)}</td><td>${esc(p.specifications)}</td><td class="num">${usd(x.unit_price)}</td><td>${esc(x.unit)}</td><td>${esc(x.source_type)}</td><td>${esc(A.prettyDate(x.verified_at))}</td><td>${esc(A.prettyDate(x.expiry_date) || 'Not given')}</td><td class="${w.length ? 'due-soon' : 'muted'}">${esc(w.join('. ') || 'Comparable')}</td></tr>`; }).join('')}</tbody></table><p class="muted small">Each row is checked against the first one.</p>` : '<p class="muted">No active prices in this category.</p>';
    };
    cmp(); $('#cc').addEventListener('change', cmp);
    $('#vR').addEventListener('click', researchPrice);
    $('#vq').addEventListener('input', A.debounce(async e => { ui.vq = e.target.value; await vendors(); const x = $('#vq'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }, 200));
    $('#vi').addEventListener('change', e => { ui.vIn = e.target.checked; draw(); });
    $('#vn').addEventListener('click', doIt(async () => { const d = await form('Add vendor', VF); return d ? S.vendors.save(d) : false; }, 'Vendor added'));
    $('#vendorResearch').addEventListener('click', async () => {
      const prompt = 'Research current indicative pricing for commercial glazing materials and systems relevant to ABCO Glazing. Prioritise official manufacturer and supplier sources. Return product/system, exact specification, unit, price and currency, date/source link, freight/tax assumptions, region and quote limitations. Clearly distinguish indicative web prices from confirmed supplier quotations. Do not invent prices.\n\nCurrent vendor library products:\n' + D.products.map(p => [p.manufacturer, p.product_line, p.sku_or_system, p.category, p.specifications, p.unit].join(' | ')).join('\n');
      const win = window.open('https://claude.ai/new', '_blank', 'noopener');
      try { await navigator.clipboard.writeText(prompt); A.toast('Pricing research prompt copied. Review and paste it into Claude.'); }
      catch (e) { A.modal('Pricing research prompt', '<p>Copy this prompt into Claude. No supplier has been contacted and no price has been verified.</p><textarea readonly style="width:100%;min-height:240px">' + esc(prompt) + '</textarea><div class="modal-actions"><button type="button" data-close>Close</button></div>'); }
      if (!win) A.toast('Allow pop-ups for this site to open Claude.', true);
    });
    $('#vendorQuoteHelp').addEventListener('click', () => A.modal('Record a vendor quotation', '<p class="muted small">Use the existing product record and Add price action to record a dated supplier quotation. If the quote is a PDF, first save it in the relevant project Drive folder and paste its Drive link into the source field.</p><div class="modal-actions"><button type="button" data-close>Close</button></div>'));
    [['pok', true], ['pno', false]].forEach(([k, ok]) => $$(`[data-${k}]`, root).forEach(b => b.addEventListener('click', doIt(() => S.vendors.reviewPrice(b.dataset[k], ok), ok ? 'Price approved' : 'Price rejected'))));

    function vendorCard(id) {
      const v = venOf(id), prods = D.products.filter(p => p.vendor_id === id);
      const m = A.modal(v.company_name, `<dl class="bm-dl">${VF.slice(1).map(([k, l]) => `<div><dt>${l}</dt><dd>${esc(v[k] || 'Not set')}</dd></div>`).join('')}</dl>
        <div class="section-title">Products and prices</div>${prods.map(p => `<div style="margin-bottom:.9rem"><b>${esc(p.product_line)}</b> <span class="muted small">${esc(p.description)} · ${esc(p.specifications)}</span><div class="table-wrap"><table><thead><tr><th class="num">Price</th><th>Unit</th><th>Source</th><th>From</th><th>Until</th><th>Verified by</th><th>Status</th></tr></thead><tbody>${D.prices.filter(x => x.vendor_product_id === p.id).sort((a, b) => b.effective_date.localeCompare(a.effective_date)).map(x => `<tr><td class="num">${usd(x.unit_price)}</td><td>${esc(x.unit)}</td><td>${esc(x.source_type)}</td><td>${esc(A.prettyDate(x.effective_date))}</td><td>${esc(A.prettyDate(x.expiry_date) || 'Not given')}</td><td>${esc(x.verified_by || 'Nobody yet')}</td><td>${pill(pState(x))}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">No prices yet.</td></tr>'}</tbody></table></div><div class="x-actions"><button type="button" class="btn-sm" data-ap="${p.id}">Add price</button><button type="button" class="btn-sm" data-ep="${p.id}">Edit product</button></div></div>`).join('') || '<p class="muted">No products yet.</p>'}
        <div class="modal-actions"><span class="left"><button type="button" data-act>${v.active ? 'Make inactive' : 'Make active'}</button></span><button type="button" data-np>Add product</button><button type="button" class="btn-primary" data-ev>Edit vendor</button></div>`, { wide: true });
      const run = (fn, msg) => { m.close(); return doIt(fn, msg)(); };
      const PF = [['product_line', 'Product line', { required: true }], ['category', 'Category', { required: true, placeholder: 'Storefront frame' }], ['manufacturer', 'Manufacturer'], ['sku_or_system', 'SKU / system'], ['description', 'Description', { full: true }], ['specifications', 'Specification', { full: true }], ['unit', 'Unit', { options: ['LF', 'SF', 'EA', 'SET'] }]];
      $('[data-ev]', m.el).addEventListener('click', () => run(async () => { const d = await form('Edit vendor', VF, v); return d ? S.vendors.save({ id, ...d }) : false; }, 'Saved'));
      $('[data-act]', m.el).addEventListener('click', () => run(() => S.vendors.save({ id, active: !v.active }), v.active ? 'Vendor is inactive. Its price history is kept.' : 'Vendor is active'));
      $('[data-np]', m.el).addEventListener('click', () => run(async () => { const d = await form('Add product', PF, { unit: 'LF' }); return d ? S.vendors.saveProduct({ ...d, vendor_id: id }) : false; }, 'Product added'));
      $$('[data-ep]', m.el).forEach(b => b.addEventListener('click', () => run(async () => { const d = await form('Edit product', PF, prodOf(b.dataset.ep)); return d ? S.vendors.saveProduct({ id: b.dataset.ep, ...d }) : false; }, 'Saved')));
      $$('[data-ap]', m.el).forEach(b => b.addEventListener('click', () => run(async () => { const d = await form('Add price', [['unit_price', 'Unit price (USD)', { type: 'number', required: true }], ['unit', 'Unit', { options: ['LF', 'SF', 'EA', 'SET'] }], ['source_type', 'Source', { options: S.vendors.SOURCES }], ['source_url', 'Link to the source'], ['effective_date', 'Price date', { type: 'date', required: true }], ['expiry_date', 'Good until', { type: 'date' }], ['freight', 'Freight', { type: 'number' }], ['discount', 'Discount %', { type: 'number' }], ['tax', 'Tax'], ['minimum_quantity', 'Minimum quantity', { type: 'number' }], ['terms', 'Terms', { full: true }]], { unit: prodOf(b.dataset.ap).unit, effective_date: A.todayIso() }); return d ? S.vendors.addPrice({ ...d, vendor_product_id: b.dataset.ap }) : false; }, 'Price added. Older prices are kept.')));
    }
  }

  /* ---------- reading the drawings (beamer-read.js): search and title blocks ---------- */
  /** Reads every page's text, file by file, telling how far it is. stop() ends it. */
  async function readAll(files, tell, stop) {
    const all = [], total = files.reduce((n, f) => n + f.pages, 0); let done = 0;
    for (const f of files) {
      const doc = await opened(f), names = new Map(P.sheets.filter(s => s.file_id === f.id).map(s => [s.page_number, s]));
      for (let n = 1; n <= f.pages; n++) { if (stop()) return null; const s = names.get(n), { lines } = await BeamerRead.page(doc, n); done++; if (s) all.push({ n, lines, sheet: s, file: f }); if (done % 5 === 0 || done === total) { tell(done, total); await new Promise(r => setTimeout(r)); } }
    }
    return all;
  }
  const pictures = pages => { const n = pages.filter(p => p.lines.length < 3).length; return n ? `${n} page${n > 1 ? 's are pictures' : ' is a picture'} with no text to read, such as a scan.` : ''; };
  const searchState = () => ui.search[P.project.id] || (ui.search[P.project.id] = { q: '', hits: null, note: '', run: 0 });
  function paintSearch() {
    const box = $('#sr'), t = searchState(); if (!box) return; const shown = t.hits || [];
    const mark = x => { const i = x.toLowerCase().indexOf(t.q.toLowerCase()); return i < 0 ? esc(x.slice(0, 220)) : `${i > 70 ? '…' : ''}${esc(x.slice(Math.max(0, i - 70), i))}<mark>${esc(x.slice(i, i + t.q.length))}</mark>${esc(x.slice(i + t.q.length, i + t.q.length + 130))}`; };
    box.innerHTML = `${t.note ? `<p class="muted small" role="status">${esc(t.note)}</p>` : ''}${shown.length ? `<ul class="bm-list">${shown.map((h, i) => `<li><div><a href="#draw-${P.project.id}-${h.sheet}" data-hit="${i}"><b>${esc(sheetNo(h.sheet))}</b> ${esc((sheetOf(h.sheet) || {}).sheet_title || '')}, page ${h.page}</a><div class="small">${mark(h.text)}</div></div></li>`).join('')}</ul>` : ''}`;
    $$('[data-hit]', box).forEach(a => a.addEventListener('click', e => { e.preventDefault(); showHit(shown[a.dataset.hit]); }));
  }
  const showHit = h => { ui.hit = { ...h, q: searchState().q, zoom: true }; ui.sheet = h.sheet; ui.vb = null; ui.sel = ''; ui.tool = 'select'; go('draw', P.project.id, h.sheet); };
  const runSearch = guard(async q => {
    q = q.trim(); if (q.length < 2) throw new Error('Type at least two letters.'); if (!P.files.length) throw new Error('Open a PDF first. The sample sheets have no text to search.');
    const t = searchState(), pid = P.project.id, run = ++t.run, stop = () => t.run !== run || !P || P.project.id !== pid; Object.assign(t, { q, hits: null, note: 'Reading the drawings…' }); paintSearch();
    try {
      const pages = await readAll(P.files, (n, all) => { t.note = `Reading page ${n} of ${all}…`; paintSearch(); }, stop); if (!pages) return;
      const hits = pages.flatMap(p => BeamerRead.find(p.lines, q).map(h => ({ sheet: p.sheet.id, page: p.n, text: h.text, box: h.box, exact: h.exact }))), exact = hits.filter(h => h.exact), use = exact.length ? exact : hits;
      t.hits = use.slice(0, 200); t.note = [use.length ? `${exact.length ? '' : 'The exact words were not found together. These places have all of them. '}${use.length} place${use.length > 1 ? 's' : ''} on ${new Set(use.map(h => h.sheet)).size} of ${pages.length} pages.${use.length > 200 ? ' The first 200 are listed.' : ''}` : `"${q}" was not found on ${pages.length} pages.`, pictures(pages)].filter(Boolean).join(' ');
    } catch (e) { t.note = ''; paintSearch(); throw e; }
    paintSearch();
  });
  const nameSheets = guard(async () => {
    if (!mayEdit()) throw new Error('You can look at this takeoff but not change it.'); if (!P.files.length) throw new Error('Open a PDF first. The sample sheets are named already.');
    const pid = P.project.id; let on = true; const m = A.modal('Read title blocks', '<p role="status" id="tbS">Reading the drawings…</p>', { wide: true, onClose: () => { on = false; } });
    let pages; try { pages = await readAll(P.files, (n, all) => { const x = $('#tbS', m.el); if (x) x.textContent = `Reading page ${n} of ${all}…`; }, () => !on || !P || P.project.id !== pid); } catch (e) { m.close(); throw e; } if (!pages) return;
    const rows = P.files.flatMap(f => { const own = pages.filter(p => p.file === f), t = BeamerRead.titles(own); return own.filter(p => t[p.n]).map(p => ({ s: p.sheet, ...t[p.n] })); }).filter(r => r.number !== r.s.sheet_number || (r.title && r.title !== r.s.sheet_title)), known = pages.length - rows.length, body = $('#tbS', m.el).parentElement;
    if (!rows.length) { body.innerHTML = `<p>Nothing to change. ${esc(pictures(pages) || 'The names already match, or no title block was found.')}</p><div class="modal-actions"><button type="button" class="btn-primary" data-close>Close</button></div>`; $$('[data-close]', body).forEach(b => b.addEventListener('click', () => m.close())); return; }
    body.innerHTML = `<p>Check these names against the drawings. Only the ticked ones are saved.${known ? ` ${known} other page${known > 1 ? 's stay' : ' stays'} as ${known > 1 ? 'they are' : 'it is'}.` : ''} ${esc(pictures(pages))}</p><div class="table-wrap"><table><thead><tr><th><input type="checkbox" id="tbA" aria-label="Tick all"></th><th>Page</th><th>Now</th><th>Sheet number</th><th>Title</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td><input type="checkbox" data-r="${i}" ${r.sure && r.s.auto !== false ? 'checked' : ''} aria-label="Use this name"></td><td>${r.s.page_number}</td><td>${esc(r.s.sheet_number)} ${esc(r.s.sheet_title)}</td><td><input type="text" data-n="${i}" value="${esc(r.number)}" aria-label="Sheet number" style="width:7rem"></td><td><input type="text" data-t="${i}" value="${esc(r.title || r.s.sheet_title)}" aria-label="Title"></td></tr>`).join('')}</tbody></table></div><div class="modal-actions"><button type="button" id="tbC">Cancel</button><button type="button" class="btn-primary" id="tbO">Use the ticked names</button></div>`;
    const ticks = $$('[data-r]', body); $('#tbA', body).checked = ticks.every(t => t.checked); $('#tbA', body).addEventListener('change', e => ticks.forEach(t => { t.checked = e.target.checked; })); $('#tbC', body).addEventListener('click', () => m.close());
    $('#tbO', body).addEventListener('click', guard(async () => {
      const list = ticks.filter(t => t.checked).map(t => ({ id: rows[t.dataset.r].s.id, sheet_number: $(`[data-n="${t.dataset.r}"]`, body).value.trim(), sheet_title: $(`[data-t="${t.dataset.r}"]`, body).value.trim() })); if (!list.length) throw new Error('Tick at least one sheet.'); if (list.some(x => !x.sheet_number)) throw new Error('A ticked sheet has no number.');
      await S.drawings.saveSheetNames(pid, list); m.close(); A.toast(`${list.length} sheet${list.length > 1 ? 's' : ''} named`); await refresh();
    }));
  });

  /* ---------- an RFI draft, filled in from the takeoff. The Hub's AI can word it, once it is set up. ---------- */
  const NOT_SET = 'AI is not set up on the Hub yet.', NOT_PRIVATE = 'Sending drawing text to AI is not allowed yet.';
  const draftRfi = guard(async () => {
    const lines = P.items.filter(live), first = lines.filter(i => i.status !== 'Approved' && i.notes)[0], cur = first ? first.id : '';
    const m = A.modal('Draft an RFI', `<form class="stack"><p class="muted small">A draft only. Nothing is sent or saved until you copy it.</p>
      <div class="form-group"><label for="rfL">Takeoff line</label><select id="rfL"><option value="">Not about one line</option>${lines.map(i => `<option value="${i.id}" ${i.id === cur ? 'selected' : ''}>${esc(i.mark_tag)}, ${feet(i.width)} x ${feet(i.height)}</option>`).join('')}</select></div>
      <div class="form-group"><label for="rfS">Sheet</label><select id="rfS">${P.sheets.map(s => `<option value="${s.id}">${esc(s.sheet_number)} ${esc(s.sheet_title)}</option>`).join('')}</select></div>
      <div class="form-group"><label for="rfQ">What needs an answer</label><textarea id="rfQ" rows="3" maxlength="2000" placeholder="The schedule and the elevation show different widths. Which one is right?"></textarea></div>
      <div class="x-actions"><button type="button" class="btn-sm" id="rfA" disabled>Word it with AI</button><span class="muted small" id="rfW" role="status">Checking AI…</span></div>
      <div class="form-group"><label for="rfT">Draft</label><textarea id="rfT" rows="13"></textarea></div>
      <div class="modal-actions"><button type="button" id="rfX">Close</button><button class="btn-primary">Copy draft</button></div></form>`, { wide: true });
    const el = k => $('#rf' + k, m.el), item = () => itemOf(el('L').value); let worded = null, typed = false;
    const size = i => `${feet(i.width)} x ${feet(i.height)}`;
    const write = () => { const s = sheetOf(el('S').value), i = item(), q = (worded ? worded.question : el('Q').value).trim();
      el('T').value = [`REQUEST FOR INFORMATION (draft)`, `Project: ${P.project.name}`, `Date: ${new Date().toLocaleDateString('en-US')}`, s ? `Drawing: ${s.sheet_number} ${s.sheet_title}${s.revision ? `, revision ${s.revision}` : ''}` : '', `Subject: ${worded && worded.subject ? worded.subject : i ? `Opening ${i.mark_tag}` : 'Glazing scope'}`, '', 'Question:', q || '(write the question above)', ...(i ? ['', 'Our takeoff shows:', `${i.mark_tag}: ${size(i)}, quantity ${i.quantity}${i.glass_spec ? `, glass ${i.glass_spec}` : ''}`] : []), ...(worded && worded.suggestion ? ['', 'Suggested answer, please confirm:', worded.suggestion] : [])].filter((x, n) => x || n > 3).join('\n'); typed = false; };
    const pick = () => { const i = item(); if (i && i.source_sheet_id && sheetOf(i.source_sheet_id)) el('S').value = i.source_sheet_id; if (i && i.notes && !el('Q').dataset.typed) el('Q').value = i.notes; worded = null; write(); };
    el('L').addEventListener('change', pick); el('S').addEventListener('change', () => { worded = null; write(); }); el('Q').addEventListener('input', () => { el('Q').dataset.typed = '1'; worded = null; if (!typed) write(); }); el('T').addEventListener('input', () => { typed = true; }); pick();
    el('X').addEventListener('click', () => m.close());
    $('form', m.el).addEventListener('submit', async e => { e.preventDefault(); try { await navigator.clipboard.writeText(el('T').value); A.toast('Draft copied'); } catch (x) { el('T').select(); A.toast('Press Ctrl+C to copy the draft.', true); } });
    BeamerAI.can().then(c => { if (!el('A')) return; const ok = c.ready && c.privateOk; el('A').disabled = !ok; el('W').textContent = ok ? 'Sends the line, sheet number and question to AI, not the drawing.' : c.ready ? NOT_PRIVATE : NOT_SET + ' You can still write and copy the draft.'; });
    el('A').addEventListener('click', guard(async () => {
      const i = item(), s = sheetOf(el('S').value), q = el('Q').value.trim(); if (!q) throw new Error('Write what needs an answer first.'); el('A').disabled = true; el('W').textContent = 'Working on the wording. This can take a minute…';
      try { const r = await BeamerAI.rfi({ takeoff: P.project.id, sheet: s ? s.sheet_number : '', marks: i ? [{ label: i.mark_tag, size: size(i), note: i.notes }] : [], question: q }); if (!el('T')) return; worded = r; write(); el('W').textContent = `Worded by AI${r.provider ? ` (${r.provider})` : ''}. Check it before you use it.`; }
      catch (e) { if (el('W')) el('W').textContent = ''; throw e; } finally { if (el('A')) el('A').disabled = false; }
    }));
  });

  /* ---------- price research on the web: public information about a product, never a quote ---------- */
  const PRICE_FIELDS = [['product', 'Product', 'Storefront framing, 2 in. x 4 1/2 in.'], ['size', 'Size', ''], ['glass', 'Glass', '1 in. insulated, low-E'], ['finish', 'Finish', 'Clear anodized'], ['region', 'Region', 'New York']];
  const researchPrice = guard(async () => {
    const m = A.modal('Research a price', `<form class="stack"><p class="muted small">Looks up public information on the web. Results are not vendor quotes. Leave out job and customer names.</p>${PRICE_FIELDS.map(([k, l, ph]) => `<div class="form-group"><label for="rp_${k}">${l}</label><input type="text" id="rp_${k}" name="${k}" maxlength="120" placeholder="${esc(ph)}" ${k === 'product' ? 'required' : ''}></div>`).join('')}
      <p class="muted small" id="rpW" role="status">Checking AI…</p><div id="rpR"></div><div class="modal-actions"><button type="button" id="rpG">Open a web search</button><button class="btn-primary" id="rpO" disabled>Research with AI</button></div></form>`, { wide: true });
    const f = $('form', m.el), say = t => { const w = $('#rpW', m.el); if (w) w.textContent = t; }, about = () => Object.fromEntries(PRICE_FIELDS.map(([k]) => [k, f.elements[k].value.trim()])); let ok = false;
    BeamerAI.can().then(c => { ok = c.ready && c.web; $('#rpO', m.el).disabled = !ok; say(ok ? '' : `${c.ready ? 'Web research is not set up on the Hub yet.' : NOT_SET} You can open a normal web search instead.`); });
    $('#rpG', m.el).addEventListener('click', () => { if (!f.reportValidity()) return; open('https://www.google.com/search?q=' + encodeURIComponent(Object.values(about()).filter(Boolean).join(' ') + ' price'), '_blank', 'noopener'); });
    f.addEventListener('submit', guard(async e => {
      e.preventDefault(); if (!ok) return; const b = $('#rpO', m.el); b.disabled = true; say('Searching the web. This can take a minute…');
      try { const r = await BeamerAI.research(about()), box = $('#rpR', m.el); if (!box) return; say('');
        box.innerHTML = `<div class="bm-msg a">${esc(r.text)}</div><p class="small"><b>Sources</b></p>${(r.sources || []).length ? `<ul class="bm-list">${r.sources.filter(s => /^https?:\/\//i.test(s.url)).map(s => `<li><div><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title || s.url)}</a><div class="muted small">${s.date ? esc(s.date) : 'No date on the page'}</div></div></li>`).join('')}</ul>` : '<p class="muted small">No sources came back, so do not rely on this.</p>'}<p class="muted small">Web research, not a vendor quote. Get a quote before you price a job.</p>`;
      } catch (x) { say(''); throw x; } finally { if ($('#rpO', m.el)) b.disabled = false; }
    }));
  });

  /* ---------- assistant and external AI launchpad ---------- */
  function assistant() {
    const chat = ui.chat[P.project.id] || (ui.chat[P.project.id] = []);
    const projectContext = () => [
      'ABCO BEAMER PROJECT CONTEXT (review before sharing externally)',
      'Project: ' + (P.project.name || ''),
      'Project number: ' + (P.project.project_number || ''),
      'Client / GC: ' + (P.project.client_gc || ''),
      'Address: ' + (P.project.address || ''),
      'Revision: ' + (P.project.revision || ''),
      'Sheets: ' + P.sheets.map(s => [s.sheet_number, s.sheet_title, 'revision ' + (s.revision || 'unspecified')].join(' — ')).join('; '),
      'Takeoff lines: ' + P.items.map(i => [i.mark_tag, i.item_type, i.width + ' x ' + i.height, i.unit, 'quantity ' + i.quantity, i.glass_spec, i.frame_system, 'status ' + i.status, 'sheet ' + sheetNo(i.source_sheet_id)].join(' | ')).join('\n'),
      'Open review issues: ' + issues().map(x => x.text).join('; '),
      'IMPORTANT: Do not invent dimensions, prices, code requirements or manufacturer approvals. Identify assumptions and cite sources.'
    ].join('\n');
    const tasks = {
      rfi: 'Draft a concise, professional Request for Information (RFI) for the following glazing project. Identify the exact drawing/specification discrepancy, state what is known, list the missing information, and ask a clear question. Do not invent facts.\n\n',
      specs: 'Research and explain the relevant glazing specifications and manufacturer requirements for this project. Prioritise official manufacturer documentation and applicable authoritative sources. Separate verified facts from assumptions and include source links.\n\n',
      price: 'Research indicative pricing for the listed glazing scope. Identify suitable manufacturers/vendors, required specifications, units, likely cost components and questions to send for a formal quote. Clearly label all researched prices as indicative, never as confirmed vendor quotations.\n\n'
    };
    const launch = async (task, provider) => {
      const prompt = (tasks[task] || '') + projectContext() + '\n\nPlease help with this request. Do not send communications or approve pricing.';
      const urls = { claude: 'https://claude.ai/new', chatgpt: 'https://chatgpt.com/', gemini: 'https://gemini.google.com/app' };
      const win = window.open(urls[provider] || urls.chatgpt, '_blank', 'noopener');
      try {
        await navigator.clipboard.writeText(prompt);
        A.toast('Project prompt copied. Review it before pasting into the AI service.');
      } catch (e) {
        A.modal('Copy project prompt', '<p class="muted small">Copy this prompt and paste it into your selected AI service. Nothing has been sent automatically.</p><textarea readonly style="width:100%;min-height:240px">' + esc(prompt) + '</textarea><div class="modal-actions"><button type="button" data-close>Close</button></div>');
        A.toast('Review the prompt before sharing project information.');
      }
      if (!win) A.toast('Your browser blocked the new tab. Allow pop-ups for this site.', true);
    };
    frame(`<section class="panel" style="max-width:860px"><h2>Ask about this project <span class="chip chip-warn">Local lookup</span></h2><p class="muted small">Answers below use this takeoff's saved lines and sheets. For broader research, use the external AI launchpad. Project information is copied only when you choose a task; review it before pasting.</p>
      <div class="bm-chat" aria-live="polite">${chat.map(m => `<div class="bm-msg ${m.q ? 'q' : 'a'}">${esc(m.q || m.text)}${m.cites && m.cites.length ? `<div class="small">Source: ${m.cites.map(c => `<a href="#draw-${P.project.id}-${c.id}">${esc(c.text)}</a>`).join(', ')}</div>` : ''}</div>`).join('')}</div>
      <div class="chips" style="margin-bottom:.6rem">${['What is SF1?', 'How many windows?', 'What still needs review?'].map(x => `<button type="button" class="chip" data-ask="${x}">${x}</button>`).join('')}</div>
      <form id="af" class="filters"><input type="text" id="aq" placeholder="Ask about a mark, a type or a sheet…" aria-label="Your question" style="flex:1" /><button class="btn-primary">Ask</button></form>
      <div class="x-actions"><button type="button" class="btn-sm" id="aRfi">Draft an RFI</button><button type="button" class="btn-sm" id="aPrice">Research a price</button></div>
      <h3 style="margin-top:1.1rem">External AI assistance</h3><p class="muted small">These buttons open the selected service and copy a project-specific prompt. No project data is transmitted automatically.</p>
      <div class="x-actions"><button type="button" class="btn-sm" data-ai-task="rfi" data-ai-provider="claude">Draft an RFI with Claude ↗</button><button type="button" class="btn-sm" data-ai-task="specs" data-ai-provider="chatgpt">Search specifications with ChatGPT ↗</button><button type="button" class="btn-sm" data-ai-task="price" data-ai-provider="gemini">Research pricing with Gemini ↗</button></div></section>
      <section class="panel" style="max-width:860px"><h2>Search the drawings and specs</h2><p class="muted small">Finds words in every PDF of this takeoff and shows where they are. It runs in your browser and uses no AI.</p>
      <form id="sf" class="filters" role="search"><input type="text" id="sq" placeholder="tempered, 08 41 13, clear anodized…" aria-label="Words to find" value="${esc(searchState().q)}" style="flex:1" /><button class="btn-primary">Search</button></form><div id="sr"></div></section>`);
    paintSearch(); $('#sf').addEventListener('submit', e => { e.preventDefault(); runSearch($('#sq').value); }); $('#aRfi').addEventListener('click', draftRfi); $('#aPrice').addEventListener('click', researchPrice);
    const ask = guard(async q => { q = q.trim(); if (!q) return; chat.push({ q }); chat.push(await S.ai.ask(P.project.id, q)); assistant(); $('#aq').focus(); });
    $('#af').addEventListener('submit', e => { e.preventDefault(); ask($('#aq').value); });
    $$('[data-ask]', root).forEach(b => b.addEventListener('click', () => ask(b.dataset.ask)));
    $$('[data-ai-task]', root).forEach(b => b.addEventListener('click', () => launch(b.dataset.aiTask, b.dataset.aiProvider)));
  }

  /* ---------- revision compare ---------- */
  function compare() {
    const c = P.compare;
    if (!c) { frame(`<section class="panel"><h2>Revisions</h2><p class="muted">This takeoff has one drawing revision, so there is nothing to compare.</p>${later('Add a new revision')}</section>`); return; }
    frame(`<section class="panel"><h2>Revision ${esc(c.from)} against ${esc(c.to)} <span class="chip chip-warn">Simulated</span></h2><p class="muted small">Sample differences. Accepting one updates the takeoff line and sends it back to review. The old value stays in the line's history.</p>
      <div class="table-wrap"><table><thead><tr><th>Change</th><th>Mark</th><th>Sheet</th><th>What changed</th><th>Rev ${esc(c.from)}</th><th>Rev ${esc(c.to)}</th><th class="num">Quantity +/−</th><th>Decision</th></tr></thead><tbody>${c.changes.map(x => `<tr><td>${esc(x.kind)}</td><td><b>${esc(x.mark)}</b></td><td>${esc(x.sheet)}</td><td class="t-wrap">${esc(x.why)}</td><td>${x.field ? `${esc(x.field)} ${esc(x.from)}` : ''}</td><td>${x.field ? `${esc(x.field)} ${esc(x.to)}` : ''}</td><td class="num">${x.field === 'quantity' ? (x.to - x.from > 0 ? '+' : '') + num(x.to - x.from) : '0'}</td><td>${x.state === 'Open' ? `<button type="button" class="btn-sm" data-cy="${x.id}">Accept</button> <button type="button" class="btn-sm" data-cn="${x.id}">Reject</button>` : esc(x.state)}</td></tr>`).join('')}</tbody></table></div><div class="x-actions">${later('Overlay the two drawings')}${later('Add a new revision')}</div></section>`);
    [['cy', true], ['cn', false]].forEach(([k, ok]) => $$(`[data-${k}]`, root).forEach(b => b.addEventListener('click', doIt(() => S.takeoff.decideChange(P.project.id, b.dataset[k], ok), ok ? 'Change accepted' : 'Change rejected'))));
  }

  /* ---------- review & export ---------- */
  function review() {
    const open = issues(), p = P.project, ok = !open.length;
    frame(`<div class="two-col"><section class="panel"><h2>Before approval</h2>${ok ? '<p>Nothing is open. This takeoff can be approved.</p>' : `<p>${open.length} thing${open.length > 1 ? 's' : ''} to settle first.</p>${issueList(open)}`}
        <div class="modal-actions">${p.status === 'In progress' ? '<button type="button" id="rs">Send for review</button>' : ''}${p.status === 'Approved' ? `<span class="muted">Approved by ${esc(p.reviewed_by)}</span>` : `<button type="button" class="btn-primary" id="ra" ${ok && canApprove() ? '' : 'disabled'} title="${esc(!canApprove() ? 'Needs a reviewer or a Hub admin' : ok ? '' : 'Settle the open points first')}">Approve takeoff</button>`}</div></section>
      <div><section class="panel"><h2>Export</h2><div class="x-actions"><button type="button" class="btn-sm" id="rp">Takeoff PDF (print)</button><button type="button" class="btn-sm" data-goto="qty">Quantities CSV</button><button type="button" class="btn-sm" id="openExportSheet">Open linked Google Sheet ↗</button></div><p class="muted small">The PDF has the summary first, then each marked-up sheet with its legend. Choose "Save as PDF" in the print window. Use the project files below to save it in the project's Drive folder.</p><div id="beamerExportExtras"></div></section>
      <section class="panel"><h2>Activity</h2><div id="acts"><p class="muted">Loading…</p></div></section></div></div>`);
    root.querySelector('#bmView').insertAdjacentHTML('beforeend', checkerPanel());
    S.projects.history(p.id).then(l => { const el = $('#acts'); if (el && P && P.project.id === p.id) el.innerHTML = l.length ? `<ul class="bm-list">${l.slice(0, 40).map(a => `<li><div>${esc(a.action)}<div class="muted small">${esc(a.actor_user_id)}, ${esc(a.eastern ? a.timestamp + ' Eastern' : new Date(a.timestamp).toLocaleString())}</div></div></li>`).join('')}</ul>` : '<p class="muted">No changes yet.</p>'; }, e => { const el = $('#acts'); if (el) el.innerHTML = `<p class="muted">${esc(e.message)}</p>`; });
    $('#rp').addEventListener('click', printIt);
    $('#openExportSheet').addEventListener('click', () => { const url = p.pricing_sheet_url; if (url && A.safeLink(url, 'Open')) window.open(url, '_blank', 'noopener'); else A.toast('No Google Sheet link is saved for this takeoff. Add it in Project Setup.', true); });
    projectFiles($('#beamerExportExtras'));
    if ($('#rs')) $('#rs').addEventListener('click', doIt(() => S.projects.setStatus(p.id, 'Needs review'), 'Sent for review'));
    if ($('#ra')) $('#ra').addEventListener('click', doIt(() => S.projects.setStatus(p.id, 'Approved'), 'Takeoff approved'));
  }

  /* ---------- the header: Hub menu, sample data, Robo Amir ---------- */
  $('#bmSample').addEventListener('click', () => P ? saveInfo() : aboutSaving());
  function aboutSaving() {
    const m = A.modal('About saving', `<p>Takeoffs marked Team are saved in the Hub and seen by everyone who can open takeoffs. The samples, the vendor library and saved tools are kept in this browser only${S.isMemoryOnly() ? ', and <b>this browser is not saving</b>, so changes to them are lost when you close the page' : ''}.</p><p>The projects, drawings, vendors and prices that come with BEAMER are made up. Google Sheets and AI are not connected yet.</p><div class="modal-actions"><button type="button" id="bmReset">Reset sample data</button><button type="button" class="btn-primary" data-close>Close</button></div>`);
    $('#bmReset', m.el).addEventListener('click', async () => { m.close(); if (await A.confirmBox('Put the sample data back? Takeoffs that are only in this browser are lost, including those on your own PDFs. Takeoffs shared with the team stay.', 'Reset')) { closeDocs(); S.reset(); Object.assign(ui, { undo: [], redo: [], chat: {}, search: {}, hit: null, item: '', sel: '' }); ui.picked.clear(); location.hash = 'dash'; await onRoute(); A.toast('Sample data is back'); } });
  }
  /* the Hub's side menu opens over the page here, so its remembered open or closed state on other pages is left alone */
  const menu = open => { document.body.classList.toggle('bm-menu', open); $('#railToggle').setAttribute('aria-expanded', open); };
  document.addEventListener('click', e => { if (e.target.closest('#railToggle')) { e.stopPropagation(); menu(!document.body.classList.contains('bm-menu')); } else if (e.target.id === 'bmScrim') menu(false); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
  $('#meChip').dataset.initials = (A.me().match(/\b\p{L}/gu) || ['?']).slice(0, 2).join('').toUpperCase();
  /* Robo Amir's button moves into the header, and his window docks beside the drawing instead of over it */
  const adopt = () => {
    const fab = $('.bot-fab'), panel = $('.bot-panel'); if (!fab || !panel) return false;
    $('.topbar-actions').insertBefore(fab, $('#bmSample').nextSibling);
    new MutationObserver(() => document.body.classList.toggle('bm-bot', panel.classList.contains('open'))).observe(panel, { attributes: true, attributeFilter: ['class'] });
    return true;
  };
  if (!adopt()) { const seek = new MutationObserver(() => { if (adopt()) seek.disconnect(); }); seek.observe(document.body, { childList: true }); }

  window.addEventListener('hashchange', guard(onRoute));
  guard(onRoute)();
})();
