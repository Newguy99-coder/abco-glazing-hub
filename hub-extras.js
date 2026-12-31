/* Steps for each stage, vendor prices we wait for, new bid invitations, and the search box (Dec 30). Needs app.js first. */
(function () {
  const A = window.ABCO; if (!A || window.HX) return;
  const { $, $$, esc, norm } = A;
  const age = n => n <= 0 ? 'today' : n === 1 ? '1 day' : n + ' days';

  /* ---------- steps ---------- */
  const stepsOf = (S, name) => (S.steps || {})[norm(name)] || [];
  function stepChip(S, name) {
    const s = stepsOf(S, name); if (!s.length) return '';
    const n = s.filter(x => x.done).length, left = s.filter(x => !x.done).map(x => x.t);
    return `<span class="chip ${n === s.length ? 'hx-chip-ok' : ''}" title="${esc(left.length ? 'Still to do: ' + left.join(', ') : 'Every step of this stage is done')}">${n === s.length ? '✓ ' : ''}${n} of ${s.length} steps</span>`;
  }
  /** The open steps of the stage a card just left, for the message after a move. */
  function openLine(S, name, stage) {
    const o = stepsOf(S, name).filter(x => !x.done).map(x => x.t);
    return o.length ? ` · Still open from ${stage}: ${o.slice(0, 3).join(', ')}${o.length > 3 ? ` and ${o.length - 3} more` : ''}` : '';
  }
  /** New page, older script: the part is hidden instead of showing buttons that can't work yet. */
  const hidePart = el => { el.classList.add('hidden'); const h = el.previousElementSibling; if (h && h.classList.contains('section-title')) h.classList.add('hidden'); el._draw = () => {}; };
  function mountSteps(el, { board, S, name, stage, onChange }) {
    if (!S.steps) return hidePart(el);
    const why = x => (S.stepRules || {})[x.rule] || '';
    const draw = () => {
      const s = stepsOf(S, name), n = s.filter(x => x.done).length;
      el.innerHTML = (s.length ? `<div class="hx-bar" role="img" aria-label="${n} of ${s.length} steps done"><i style="width:${Math.round(n / s.length * 100)}%"></i></div><div class="hx-steps">` + s.map((x, i) =>
        `<label class="hx-step ${x.done ? 'done' : ''} ${x.auto ? 'auto' : ''}" ${why(x) ? `title="Ticks itself when ${esc(why(x))}"` : ''}><input type="checkbox" data-i="${i}" ${x.done ? 'checked' : ''} ${x.auto ? 'disabled' : ''} />
          <span class="hx-t">${esc(x.t)}</span><span class="hx-by">${x.auto ? 'done by itself' : x.done ? esc(x.by) + (x.at ? ', ' + esc(A.stamp(x.at)) : '') : x.rule ? 'ticks itself' : ''}</span></label>`).join('') + '</div>'
        : `<div class="hx-empty">No steps are set for ${esc(stage || 'this stage')}.</div>`)
        + (A.isAdmin() ? `<button type="button" class="link-btn" data-edit style="margin-top:.4rem">Change the steps</button>` : '');
      $$('input[data-i]', el).forEach(b => b.addEventListener('change', async () => {
        const x = s[+b.dataset.i], want = b.checked;
        b.disabled = true;
        try { await A.ensureMe(); const r = await A.apiPost('stepTick', { board, project: name, step: x.t, done: want }); S.steps = S.steps || {}; S.steps[norm(name)] = r.steps; draw(); onChange && onChange(); }
        catch (err) { b.checked = !want; b.disabled = false; A.toast(err.message, true); }
      }));
      const ed = $('[data-edit]', el);
      if (ed) ed.addEventListener('click', () => editSteps(board, board === 'PM' ? S.pmStages : S.stages, onChange));
    };
    el._draw = draw; draw();
  }
  async function editSteps(board, stages, onChange) {
    let d; try { d = await A.apiGet('stepsetup', { board }); } catch (err) { return A.toast(err.message, true); }
    const names = [...new Set([...stages.map(s => String(s).trim()), ...d.rows.map(r => r.stage)])].filter(Boolean);
    const rules = v => '<option value="">Ticked by hand</option>' + Object.entries(d.rules).map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>By itself when ${esc(t)}</option>`).join('');
    const line = r => `<div class="hx-er"><input value="${esc(r.t || '')}" maxlength="120" placeholder="Step" aria-label="Step" /><select aria-label="How it is ticked">${rules(r.rule)}</select><button type="button" class="icon-btn" data-del aria-label="Remove step">✕</button></div>`;
    const m = A.modal(`Steps for ${board === 'PM' ? 'Project Management' : 'Estimation'}`, `<p class="muted small">Everyone sees the steps of the stage a card is in. Renaming a step clears its ticks.</p>
      ${names.map(s => `<div class="hx-edit" data-stage="${esc(s)}"><h4>${esc(s)}</h4><div data-list>${d.rows.filter(r => norm(r.stage) === norm(s)).map(line).join('')}</div><button type="button" class="btn-sm" data-more>+ Step</button></div>`).join('')}
      <div class="modal-actions"><button type="button" data-x>Cancel</button><button type="button" class="btn-primary" data-save>Save steps</button></div>`, { wide: true });
    m.el.addEventListener('click', async e => {
      const t = e.target;
      if (t.closest('[data-del]')) t.closest('.hx-er').remove();
      else if (t.closest('[data-more]')) { const l = $('[data-list]', t.closest('.hx-edit')); l.insertAdjacentHTML('beforeend', line({})); $('.hx-er:last-child input', l).focus(); }
      else if (t.closest('[data-x]')) m.close();
      else if (t.closest('[data-save]')) {
        const lists = $$('.hx-edit', m.el).map(x => ({ stage: x.dataset.stage, steps: $$('.hx-er', x).map(r => ({ t: $('input', r).value.trim(), rule: $('select', r).value })).filter(r => r.t) }));
        const b = t.closest('[data-save]');
        try { A.busy(b, true, 'Saving…'); await A.apiPost('stepsSave', { board, lists }); A.toast('Steps saved'); m.close(); onChange && onChange(true); } catch (err) { A.busy(b, false); A.toast(err.message, true); }
      }
    });
  }

  /* ---------- vendor prices ---------- */
  const isOpen = q => q.status === 'Waiting' || q.status === 'Reply in';
  const reqsOf = (S, name) => (S.vendorReqs || []).filter(q => norm(q.project) === norm(name));
  const WHAT = ['Glass', 'Frames', 'Glass and frames', 'Hardware', 'Doors', 'Other'];
  function vendorChip(S, name) {
    const o = reqsOf(S, name).filter(isOpen); if (!o.length) return '';
    const late = o.some(q => q.status === 'Waiting' && q.days >= (S.vendorWaitDays || 3)), reply = o.filter(q => q.status === 'Reply in').length;
    return `<span class="chip ${late ? 'chip-warn' : ''}" title="${esc(o.map(q => q.vendor + (q.what ? ' (' + q.what + ')' : '') + ': ' + (q.status === 'Reply in' ? 'answered, check it' : 'asked ' + age(q.total || 0) + (q.total > 0 ? ' ago' : ''))).join('\n'))}">${reply === o.length ? 'Vendor answered' : 'Waiting on ' + (o.length === 1 ? esc(o[0].vendor) : o.length + ' prices')}</span>`;
  }
  const statusText = (q, max) => q.status === 'Reply in' ? '<span class="chip chip-teal">Answered, check the email</span>' : q.status === 'Received' ? `<span class="chip hx-chip-ok">✓ Price in${q.received ? ' ' + esc(A.prettyDate(q.received)) : ''}</span>`
    : q.status === 'Cancelled' ? '<span class="chip">Not needed</span>' : `<span class="chip ${q.days >= max ? 'chip-warn' : ''}">Waiting ${age(q.total || 0)}</span>`;
  const sub = q => [q.what, 'asked ' + (q.asked ? A.prettyDate(q.asked) : '') + (q.by ? ' by ' + q.by : ''), q.chased ? 'asked again ' + A.prettyDate(q.chased) : '', q.note].filter(Boolean).map(esc).join(' · ');
  const acts = q => isOpen(q) ? `<button type="button" class="btn-sm btn-primary" data-do="received">Price received</button><button type="button" class="btn-sm" data-do="chased" title="You asked the vendor again. The wait counts from today.">Asked again</button><button type="button" class="link-btn" data-do="cancel">Not needed</button>`
    : '<button type="button" class="link-btn" data-do="waiting">Still waiting</button>';
  async function setReq(btn, id, what) {
    try { await A.ensureMe(); A.busy(btn, true, '…'); return (await A.apiPost('vendorReqSet', { id, do: what })).requests; } catch (err) { A.busy(btn, false); A.toast(err.message, true); return null; }
  }
  function mountVendors(el, { board, S, name, onChange }) {
    if (!S.vendorReqs) return hidePart(el);
    const max = S.vendorWaitDays || 3;
    const take = list => { S.vendorReqs = (S.vendorReqs || []).filter(q => norm(q.project) !== norm(name)).concat(list.filter(q => q.board === board)); draw(); onChange && onChange(); };
    const draw = () => {
      const list = reqsOf(S, name).slice().sort((a, b) => isOpen(b) - isOpen(a) || (a.asked < b.asked ? -1 : 1)), dl = 'hxv' + Math.random().toString(36).slice(2, 7);
      el.innerHTML = (list.length ? list.map(q => `<div class="hx-row" data-id="${esc(q.id)}"><div class="hx-main"><b>${esc(q.vendor)}</b> ${statusText(q, max)}<div class="muted small">${sub(q)}</div></div><div class="hx-acts">${q.what ? '' : `<select data-what aria-label="What for">${A.options(WHAT, '', 'What for?')}</select>`}${acts(q)}</div></div>`).join('')
        : '<div class="hx-empty">Add each vendor you asked, so everyone sees which prices are still missing. This only keeps track; it sends nothing to the vendor.</div>')
        + `<form class="hx-add"><input name="vendor" list="${dl}" placeholder="Vendor asked" aria-label="Vendor asked" maxlength="80" autocomplete="off" /><datalist id="${dl}">${(S.vendors || []).map(v => `<option value="${esc(String(v).trim())}">`).join('')}</datalist>
          <select name="what" aria-label="What for">${A.options(WHAT, 'Glass')}</select><input type="date" name="asked" aria-label="Asked on" value="${A.todayIso()}" max="${A.todayIso()}" /><button class="btn-sm">+ Add</button></form>`;
      $$('[data-do]', el).forEach(b => b.addEventListener('click', async () => { const r = await setReq(b, b.closest('[data-id]').dataset.id, b.dataset.do); if (r) take(r); }));
      $$('[data-what]', el).forEach(b => b.addEventListener('change', async () => { try { await A.ensureMe(); b.disabled = true; take((await A.apiPost('vendorReqSet', { id: b.closest('[data-id]').dataset.id, do: 'what', what: b.value })).requests); } catch (err) { b.disabled = false; A.toast(err.message, true); } }));
      $('form', el).addEventListener('submit', async e => {
        e.preventDefault(); const f = e.target, b = $('button', f), v = f.vendor.value.trim();
        if (!v) { f.vendor.focus(); return A.toast('Type the vendor first', true); }
        try { await A.ensureMe(); A.busy(b, true, '…'); take((await A.apiPost('vendorReqAdd', { board, project: name, vendors: [v], what: f.what.value, asked: f.asked.value })).requests); } catch (err) { A.busy(b, false); A.toast(err.message, true); }
      });
    };
    draw();
  }
  /** Hub main page: every price we wait for, oldest first. */
  function renderVendorWait(el, S, onChange) {
    const all = S.vendorWait || [], me = norm(A.me()), mine = all.filter(q => norm(q.owner) === me), max = S.vendorWaitDays || 3;
    el.classList.toggle('hidden', !all.length); if (!all.length) { el.innerHTML = ''; return; }
    const st = el._st || (el._st = { scope: mine.length ? 'me' : 'all', more: false }), list = st.scope === 'me' ? mine : all, show = st.more ? list : list.slice(0, 8);
    el.innerHTML = `<div class="nx-head"><h2>Waiting on vendor prices</h2><div class="seg" style="margin:0"><button type="button" data-s="me" class="${st.scope === 'me' ? 'on' : ''}">Mine ${mine.length ? `(${mine.length})` : ''}</button><button type="button" data-s="all" class="${st.scope === 'all' ? 'on' : ''}">Everyone (${all.length})</button></div></div>
      ${show.map(q => `<div class="hx-row" data-id="${esc(q.id)}"><div class="hx-main"><b>${esc(q.vendor)}</b> ${statusText(q, max)}<div class="muted small">${A.projectLink(q.project, q.board)} · ${sub(q)}</div></div><div class="hx-acts">${acts(q)}</div></div>`).join('') || '<div class="muted pad">Nothing waiting on your bids. 👍</div>'}
      ${list.length > show.length ? `<button type="button" class="link-btn" data-more>See all ${list.length}</button>` : ''}`;
    $$('[data-s]', el).forEach(b => b.addEventListener('click', () => { st.scope = b.dataset.s; renderVendorWait(el, S, onChange); }));
    const more = $('[data-more]', el); if (more) more.addEventListener('click', () => { st.more = true; renderVendorWait(el, S, onChange); });
    $$('[data-do]', el).forEach(b => b.addEventListener('click', async () => {
      const id = b.closest('[data-id]').dataset.id, r = await setReq(b, id, b.dataset.do); if (!r) return;
      const q = r.find(x => x.id === id), old = all.find(x => x.id === id);
      S.vendorWait = all.map(x => x.id === id && q ? { ...old, ...q } : x).filter(isOpen); renderVendorWait(el, S, onChange); onChange && onChange();
    }));
  }

  /* ---------- new bid invitations ---------- */
  function renderInvites(el, S, { onAdd }) {
    const all = S.invites || [], fresh = all.filter(i => !i.match && !i.past), rest = all.filter(i => i.match || i.past), st = el._st || (el._st = { open: false });
    const row = i => `<div class="hx-row" data-id="${esc(i.id)}"><div class="hx-main"><b>${esc(i.name)}</b>
        <div class="muted small">${[i.gc, i.customer, i.dueIso ? 'due ' + A.prettyDate(i.dueIso) + (i.past ? ' (past)' : '') : 'no due date found', 'came ' + A.stamp(i.received)].filter(Boolean).map(esc).join(' · ')}${i.link ? ` · <a href="${esc(i.link)}" target="_blank" rel="noopener">Open the invitation ↗</a>` : ''}</div>
        ${i.also ? `<div class="muted small">Also invited by ${esc(i.also)}</div>` : ''}
        ${i.match ? `<div class="small">Looks like ${/^(Completed|Not doing)$/.test(i.match.where) ? esc(i.match.name) : A.projectLink(i.match.name, i.match.where === 'Project Management' ? 'PM' : 'Estimation')} <span class="muted">(${esc(i.match.where)})</span></div>` : ''}</div>
      <div class="hx-acts"><button type="button" class="btn-sm ${i.match ? '' : 'btn-primary'}" data-add>Add to board</button><button type="button" class="btn-sm" data-skip>${i.match ? 'Already have it' : 'Not for us'}</button></div></div>`;
    el.innerHTML = `<div class="hx-inv ${fresh.length ? '' : 'quiet'}"><div class="hx-inv-head"><b>${fresh.length ? `📨 ${fresh.length} bid invitation${fresh.length > 1 ? 's' : ''} in email, not on the board yet` : '<span class="muted" style="font-weight:400">No new bid invitations in email</span>'}</b>
        <button type="button" class="btn-sm" data-now>Check email now</button>${all.length ? `<button type="button" class="btn-sm" data-open aria-expanded="${st.open}">${st.open ? 'Hide' : 'Show'}</button>` : ''}</div>
      ${st.open ? fresh.map(row).join('') + (rest.length ? `<details style="margin-top:.4rem"><summary class="muted small">${rest.length} more that look${rest.length === 1 ? 's' : ''} known or past due</summary>${rest.map(row).join('')}</details>` : '') : ''}</div>`;
    const again = () => renderInvites(el, S, { onAdd });
    const op = $('[data-open]', el); if (op) op.addEventListener('click', () => { st.open = !st.open; again(); });
    $('[data-now]', el).addEventListener('click', async e => {
      const b = e.currentTarget;
      try { A.busy(b, true, 'Checking…'); const r = await A.apiPost('inviteNow', {}); S.invites = r.invites; if (r.found) st.open = true; A.toast(r.soon ? 'Email was checked less than a minute ago' : r.found ? `${r.found} new invitation${r.found > 1 ? 's' : ''} found` : 'No new invitations'); again(); }
      catch (err) { A.busy(b, false); A.toast(err.message, true); }
    });
    $$('[data-add]', el).forEach(b => b.addEventListener('click', () => onAdd(all.find(i => i.id === b.closest('[data-id]').dataset.id))));
    $$('[data-skip]', el).forEach(b => b.addEventListener('click', async () => {
      const id = b.closest('[data-id]').dataset.id;
      try { await A.ensureMe(); A.busy(b, true, '…'); S.invites = (await A.apiPost('inviteSet', { id, do: 'skip' })).invites; again(); A.toast('Set aside'); } catch (err) { A.busy(b, false); A.toast(err.message, true); }
    }));
  }

  /* ---------- one search box ---------- */
  const KIND = { bid: 'Bids', job: 'Jobs', task: 'Open tasks', file: 'Files', email: 'Emails', chat: 'Chat', old: 'Finished, completed and not doing' };
  const page = (board, project) => (board === 'PM' ? 'pm.html' : 'estimation.html') + '?open=' + encodeURIComponent(project);
  const hrefOf = (k, x) => k === 'file' && x.url ? x.url : k === 'chat' ? 'chat.html?c=' + encodeURIComponent(x.channel) + '&m=' + encodeURIComponent(x.id) : k === 'old' && x.board === 'PM' ? 'tracking.html?project=' + encodeURIComponent(x.project) : x.project ? page(x.board, x.project) : 'index.html';
  let openBox = null;
  function openFind() {
    if (openBox) return;
    const m = A.modal('Search the Hub', `<div class="hx-find"><input type="text" placeholder="Project, customer, task, file, email or chat message" aria-label="Search the Hub" autocomplete="off" /><div class="hx-res" aria-live="polite"></div></div>`, { onClose: () => { openBox = null; } });
    openBox = m;
    const inp = $('input', m.el), res = $('.hx-res', m.el); let seq = 0, on = -1;
    const hint = '<div class="hx-empty">Type at least 2 letters. Use the arrow keys and Enter to open a result.</div>'; res.innerHTML = hint;
    const go = A.debounce(async () => {
      const q = inp.value.trim(), n = ++seq; on = -1;
      if (q.length < 2) { res.innerHTML = hint; return; }
      if (!$('.hx-hit', res)) res.innerHTML = '<div class="hx-empty">Searching…</div>';
      try {
        const r = await A.apiGet('findall', { q }); if (n !== seq) return;
        res.innerHTML = r.groups.map(g => `<div class="hx-g">${KIND[g.kind]} ${g.total > g.items.length ? `<span style="font-weight:400">(first ${g.items.length} of ${g.total})</span>` : ''}</div>` + g.items.map(x => `<a class="hx-hit" href="${esc(hrefOf(g.kind, x))}" ${g.kind === 'file' && x.url ? 'target="_blank" rel="noopener"' : ''} data-board="${esc(x.board || '')}" data-project="${esc(['chat', 'file'].includes(g.kind) ? '' : x.project || '')}">
          <b>${esc(x.t)}</b><span>${esc([x.s, x.when ? A.stamp(x.when) : ''].filter(Boolean).join(' · '))}</span></a>`).join('')).join('') || `<div class="hx-empty">Nothing found for "${esc(q)}".</div>`;
      } catch (err) { if (n === seq) res.innerHTML = `<div class="error-box">${esc(/unknown action/i.test(err.message) ? 'Search starts working when the update is fully installed.' : err.message)}</div>`; }
    }, 280);
    inp.addEventListener('input', go);
    inp.addEventListener('keydown', e => {
      const hits = $$('.hx-hit', res); if (!hits.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length; hits.forEach((h, i) => h.classList.toggle('on', i === on)); hits[on].scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter') { e.preventDefault(); hits[Math.max(on, 0)].click(); }
    });
    res.addEventListener('click', e => { if (e.target.closest('.hx-hit')) setTimeout(() => m.close(), 0); });
    setTimeout(() => inp.focus(), 30);
  }
  function mountFind() {
    const bar = $('.topbar-actions'); if (!bar || $('.hx-find-btn')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'hx-find-btn'; b.title = 'Search the whole Hub (Ctrl K)'; b.setAttribute('aria-label', 'Search the whole Hub');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><span>Search</span><kbd>Ctrl K</kbd>';
    b.addEventListener('click', openFind); bar.insertBefore(b, bar.firstChild);
    document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); openFind(); } });
  }
  window.HX = { openLine, stepChip, mountSteps, vendorChip, mountVendors, renderVendorWait, renderInvites, openFind };
  if (A.session && A.session()) mountFind();
})();
