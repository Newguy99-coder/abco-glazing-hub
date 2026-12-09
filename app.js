// ABCO Glazing — shared code for all pages (API, password, "who are you", modals,
// reminders, alerts, automation settings, files & emails).
window.ABCO = (() => {
  const cfg = window.ABCO_CONFIG;
  const THEME = 'abco_theme';

  /* ---------- tiny helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const clean = v => String(v ?? '').trim();
  const norm = v => clean(v).toLowerCase().replace(/\s+/g, ' ');
  const store = {
    get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
    del: k => { try { localStorage.removeItem(k); } catch (e) { /* private mode */ } },
  };

  function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function addDays(iso, n) {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + Number(n || 0));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function daysUntil(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return null;
    return Math.round((new Date(iso + 'T00:00:00') - new Date(todayIso() + 'T00:00:00')) / 86400000);
  }
  function prettyDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return iso || '';
    return new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  const money = n => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n || 0);
  const options = (list, selected, blank) =>
    (blank !== undefined ? `<option value="">${esc(blank)}</option>` : '') +
    list.map(v => `<option value="${esc(v)}" ${clean(v) === clean(selected) ? 'selected' : ''}>${esc(clean(v))}</option>`).join('');

  /** High Priority rule (decided Dec 8): due within 3 days OR sent by Joe/Eli/Efraim OR box ticked. */
  function highPriorityReasons(d) {
    const why = [];
    if (d.highPriority) why.push('Marked high priority');
    const sender = cfg.HIGH_PRIORITY_SENDERS.find(n => norm(d.receivedVia) === norm(n) || norm(d.source) === norm(n));
    if (sender) why.push('Sent by ' + sender);
    const diff = daysUntil(d.dueIso);
    if (diff !== null && diff >= 0 && diff <= cfg.HIGH_PRIORITY_DAYS) why.push(diff === 0 ? 'Due today' : `Due in ${diff} day${diff === 1 ? '' : 's'}`);
    return why;
  }

  const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const icons = {
    user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
    gc: svg('<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M10 21v-4h4v4"/>'),
    mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
    cal: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  };

  /** Google links (Drive, Sheets, Docs, Calendar) open with the signed-in work account, not a personal one. */
  function gLink(url) {
    const s = (typeof session === 'function' && session()) || null;
    if (!url || !s || !/^https:\/\/([a-z]+\.)?google\.com\//i.test(url) || /[?&]authuser=/.test(url)) return url || '';
    return url + (url.includes('?') ? '&' : '?') + 'authuser=' + encodeURIComponent(s.email);
  }

  /* ---------- toast ---------- */
  function toast(msg, isError = false) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
    el.textContent = msg;
    el.className = isError ? 'show error' : 'show';
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.className = ''; }, isError ? 6000 : 3500);
  }

  /* ---------- modals ---------- */
  function modal(title, bodyHtml, { wide = false, onClose } = {}) {
    const back = document.createElement('div');
    back.className = 'modal-backdrop open';
    back.innerHTML = `<div class="modal ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true">
      <div class="modal-head"><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
      <div class="modal-body">${bodyHtml}</div></div>`;
    document.body.appendChild(back);
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('mousedown', e => { if (e.target === back) close(); });
    $$('[data-close]', back).forEach(b => b.addEventListener('click', close));
    return { el: back, close };
  }
  function ask(title, { label = '', placeholder = '', type = 'text', required = true, okText = 'OK', textarea = false } = {}) {
    return new Promise(resolve => {
      let done = false;
      const m = modal(title, `<form class="stack">
          ${label ? `<label class="lbl">${esc(label)}</label>` : ''}
          ${textarea ? `<textarea name="v" rows="4" placeholder="${esc(placeholder)}"></textarea>`
                     : `<input name="v" type="${type}" placeholder="${esc(placeholder)}" autocomplete="off" />`}
          <div class="modal-actions"><button type="button" data-close>Cancel</button><button class="btn-primary">${esc(okText)}</button></div>
        </form>`, { onClose: () => { if (!done) resolve(null); } });
      const f = $('form', m.el);
      setTimeout(() => f.v.focus(), 30);
      f.addEventListener('submit', e => {
        e.preventDefault();
        const v = f.v.value.trim();
        if (required && !v) return;
        done = true; m.close(); resolve(v);
      });
    });
  }
  function confirmBox(text, okText = 'Yes') {
    return new Promise(resolve => {
      let done = false;
      const m = modal('Please confirm', `<p>${esc(text)}</p>
        <div class="modal-actions"><button type="button" data-close>Cancel</button><button class="btn-primary" data-ok>${esc(okText)}</button></div>`,
      { onClose: () => { if (!done) resolve(false); } });
      $('[data-ok]', m.el).addEventListener('click', () => { done = true; m.close(); resolve(true); });
    });
  }

  /* ---------- sign-in session + API ---------- */
  const SESSION = 'abco_session';
  const session = () => { try { return JSON.parse(store.get(SESSION) || 'null'); } catch (e) { return null; } };
  const setSession = s => store.set(SESSION, JSON.stringify(s));
  const isLoginPage = () => /login\.html$/.test(location.pathname);
  function goLogin() {
    store.del(SESSION);
    if (!isLoginPage()) location.href = 'login.html?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.hash);
  }
  function checkUrl() {
    if (!cfg.API_URL || cfg.API_URL.includes('PASTE_YOUR')) throw new Error('Website not connected yet: paste the Web App URL into config.js');
  }
  async function send(doFetch) {
    checkUrl();
    let json;
    try { json = await (await doFetch()).json(); }
    catch (e) { throw new Error('Could not reach the ABCO server. Check your internet, then press Refresh.'); }
    if (json.ok) return json.data;
    if (/^(Not signed in|Session expired)/.test(json.error || '')) { goLogin(); throw new Error('Please sign in again'); }
    throw new Error(json.error || 'Request failed');
  }
  function apiGet(action, params = {}) {
    return send(() => {
      const u = new URL(cfg.API_URL);
      u.searchParams.set('action', action);
      const s = session();
      if (s) u.searchParams.set('token', s.token);
      Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
      return fetch(u.toString());
    });
  }
  function apiPost(action, payload = {}) {
    const s = session();
    return send(() => fetch(cfg.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // avoids the CORS pre-check Apps Script can't answer
      body: JSON.stringify({ ...payload, action, token: s ? s.token : '' }),
    }));
  }

  /* ---------- who is signed in ---------- */
  let teamCache = [];
  const me = () => (session() || {}).name || '';
  const isAdmin = () => (session() || {}).role === 'Admin';
  async function ensureMe() { if (!me()) { goLogin(); throw new Error('Please sign in'); } return me(); }
  function renderMeChip() {
    const el = $('#meChip');
    if (el) el.innerHTML = `<span class="me-ico">${icons.user}</span>${esc(me() || 'Sign in')}`;
    $$('.admin-only').forEach(x => x.classList.toggle('hidden', !isAdmin()));
  }
  function setTeam(team) { teamCache = team || []; renderMeChip(); }
  async function signOut() {
    try { await apiPost('signOut'); } catch (e) { /* signing out anyway */ }
    store.del(SESSION);
    location.href = 'login.html';
  }
  function accountMenu() {
    const s = session() || {};
    const m = modal('Your account', `<div class="stack">
        <div><div class="set-name">${esc(s.name)}</div><div class="muted">${esc(s.email)} · ${esc(s.role)}</div></div>
        <p class="muted small" style="margin:0">Everything you change on the website is saved under your name.</p>
        <div class="modal-actions">
          ${s.role === 'Admin' ? '<a class="btn" href="users.html">Team access</a>' : ''}
          <button type="button" class="btn-danger" data-out>Sign out</button>
        </div></div>`);
    $('[data-out]', m.el).addEventListener('click', signOut);
  }

  /* ---------- page chrome ---------- */
  function initPage() {
    const saved = store.get(THEME) || 'light';
    document.documentElement.setAttribute('data-theme', saved);
    const t = $('#themeToggle');
    if (t) {
      t.textContent = saved === 'dark' ? '☀︎' : '☾';
      t.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        store.set(THEME, next);
        t.textContent = next === 'dark' ? '☀︎' : '☾';
      });
    }
    const RAIL = 'abco_rail';
    if (store.get(RAIL) === 'collapsed') document.body.classList.add('rail-collapsed');
    const rt = $('#railToggle');
    if (rt) rt.addEventListener('click', () => {
      const c = document.body.classList.toggle('rail-collapsed');
      store.set(RAIL, c ? 'collapsed' : 'open');
    });
    const chip = $('#meChip');
    if (chip) chip.addEventListener('click', accountMenu);
    const out = $('#logoutBtn');
    if (out) out.addEventListener('click', async () => {
      if (await confirmBox('Sign out on this computer?', 'Sign out')) signOut();
    });
    if (!isLoginPage() && !session()) { goLogin(); return false; }
    renderMeChip();
    mountBell();
    return true;
  }

  /* ---------- notifications bell: tasks given to you, and tasks you gave that are done ---------- */
  function mountBell() {
    const chip = $('#meChip');
    if (!chip || $('#bellBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'bellBtn'; btn.type = 'button'; btn.className = 'bell-btn'; btn.title = 'Notifications';
    btn.innerHTML = svg('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>') + '<span class="bell-count hidden"></span>';
    chip.parentNode.insertBefore(btn, chip);
    let data = { items: [], unread: 0 };
    const paint = () => { const c = $('.bell-count', btn); c.textContent = data.unread > 9 ? '9+' : data.unread; c.classList.toggle('hidden', !data.unread); };
    const refresh = async () => { try { data = await apiGet('notifications'); paint(); } catch (e) { /* offline or signed out */ } };
    btn.addEventListener('click', async e => {
      e.stopPropagation();
      const old = $('.bell-panel'); if (old) { old.remove(); return; }
      const p = document.createElement('div');
      p.className = 'bell-panel';
      const draw = () => {
        p.innerHTML = `<div class="bell-head"><b>Notifications</b>${data.unread ? '<button type="button" class="link-btn" data-all>Mark all read</button>' : ''}</div>
          <div class="bell-list">${data.items.length ? data.items.map(n => `<div class="bell-item ${n.read ? '' : 'unread'}" data-id="${esc(n.id)}">
            <div class="bell-ico">${n.type === 'task_done' ? '✅' : '📌'}</div><div class="bell-main">
            <div><b>${esc(n.from)}</b> ${n.type === 'task_done' ? 'finished a task you gave them' : 'assigned you a task'}${n.project ? ' · ' + projectLink(n.project) : ''}</div>
            <div class="bell-msg">${esc(n.message)}</div><div class="muted small">${esc(n.time.slice(0, 16))}</div>
            ${n.type === 'task_assigned' && n.taskId ? `<div class="bell-act"><button type="button" class="btn-sm" data-done="${esc(n.taskId)}">✓ Mark done</button></div>` : ''}</div></div>`).join('')
            : '<div class="muted pad">No notifications yet.</div>'}</div>`;
        const all = $('[data-all]', p);
        if (all) all.addEventListener('click', async () => { await apiPost('markRead', { all: true }); data.items.forEach(n => { n.read = true; }); data.unread = 0; paint(); draw(); });
        $$('[data-done]', p).forEach(b => b.addEventListener('click', async ev => {
          ev.stopPropagation();
          if (await completeTask(b.dataset.done)) { b.closest('.bell-act').innerHTML = '<span class="small" style="color:var(--ok)">Done ✓ — they\'ve been told</span>'; }
        }));
        $$('.bell-item.unread', p).forEach(it => it.addEventListener('click', async () => {
          const n = data.items.find(x => x.id === it.dataset.id); if (!n || n.read) return;
          n.read = true; data.unread = Math.max(0, data.unread - 1); it.classList.remove('unread'); paint();
          try { await apiPost('markRead', { ids: [n.id] }); } catch (x) { /* ignore */ }
        }));
      };
      draw();
      document.body.appendChild(p);
      const r = btn.getBoundingClientRect();
      p.style.top = (r.bottom + 6) + 'px'; p.style.right = Math.max(8, window.innerWidth - r.right) + 'px';
      const close = ev => { if (!p.contains(ev.target) && ev.target !== btn && !ev.target.closest('.modal-backdrop')) { p.remove(); document.removeEventListener('mousedown', close); } };
      setTimeout(() => document.addEventListener('mousedown', close), 0);
    });
    refresh();
    setInterval(refresh, 120000);
  }

  /** Mark a task done, with an optional note. Whoever assigned it is notified. */
  function completeTask(id, { text = '', assignedBy = '' } = {}) {
    return new Promise(resolve => {
      let done = false;
      const m = modal('Mark task done', `<form class="stack">
          ${text ? `<div><b>${esc(text)}</b></div>` : ''}
          <label class="lbl">Anything to add? <span class="muted">(optional — e.g. "Sent to GC, waiting on reply")</span></label>
          <textarea name="note" rows="3"></textarea>
          <p class="muted small" style="margin:0">${assignedBy && assignedBy !== me() ? esc(assignedBy) + ' will get a notification and an email that it\'s done.' : 'Whoever assigned it gets a notification and an email.'}</p>
          <div class="modal-actions"><button type="button" data-close>Cancel</button><button class="btn-primary">✓ Done</button></div></form>`, { onClose: () => { if (!done) resolve(false); } });
      setTimeout(() => $('textarea', m.el).focus(), 30);
      $('form', m.el).addEventListener('submit', async e => {
        e.preventDefault();
        const btn = $('.btn-primary', m.el);
        try {
          busy(btn, true, 'Saving…');
          await ensureMe();
          await apiPost('updateReminder', { id, changes: { status: 'Done' }, note: e.target.note.value.trim() });
          toast('Done ✓' + (assignedBy && assignedBy !== me() ? ' — ' + assignedBy + ' has been told' : ''));
          done = true; m.close(); resolve(true);
        } catch (err) { busy(btn, false); toast(err.message, true); }
      });
    });
  }
  function wireTabs(root = document, onChange) {
    $$('.tab-btn', root).forEach(btn => btn.addEventListener('click', () => {
      $$('.tab-btn', root).forEach(b => b.classList.toggle('active', b === btn));
      $$('.tab-panel', root).forEach(p => p.classList.toggle('hidden', p.id !== btn.dataset.tab));
      onChange && onChange(btn.dataset.tab);
    }));
  }
  function busy(btn, on, text) {
    if (!btn) return;
    if (on) { btn._t = btn.textContent; btn.disabled = true; if (text) btn.textContent = text; }
    else { btn.disabled = false; if (btn._t) btn.textContent = btn._t; }
  }

  /* ---------- reminders ---------- */
  function reminderForm({ team = teamCache, project = '', projects = [], preset = {}, onSaved }) {
    const m = modal('Assign a task', `<form class="form-grid">
        <div class="form-group form-full"><label>Task *</label><input name="text" required value="${esc(preset.text || '')}" placeholder="e.g. Send revised proposal to GC" /></div>
        <div class="form-group"><label>Assign to</label><select name="assignedTo">${options(team.map(t => t.name), preset.assignedTo || me())}</select></div>
        <div class="form-group"><label>Priority</label><select name="priority">${options(cfg.REMINDER_PRIORITIES, preset.priority || 'Normal')}</select></div>
        <div class="form-group"><label>Due date</label><input type="date" name="due" value="${esc(preset.due || addDays(todayIso(), 1))}" /></div>
        <div class="form-group"><label>Due by (time)</label><input type="time" name="time" value="${esc(preset.time || '17:00')}" /></div>
        <div class="form-group form-full"><label>Project</label>
          <input name="project" list="remProjects" value="${esc(project || preset.project || '')}" placeholder="Optional" />
          <datalist id="remProjects">${projects.map(p => `<option value="${esc(p)}">`).join('')}</datalist></div>
        <div class="form-group"><label>Repeat</label><select name="repeat">${options(cfg.REPEAT_OPTIONS, 'None')}</select></div>
        <div class="form-group" style="justify-content:flex-end;gap:.35rem">
          <label class="check"><input type="checkbox" name="notify" checked /> Notify them (on the site + email)</label>
          <label class="check"><input type="checkbox" name="invite" /> Also send a calendar invite</label></div>
        <div class="modal-actions form-full"><button type="button" data-close>Cancel</button><button class="btn-primary">Assign task</button></div>
      </form>`);
    $('form', m.el).addEventListener('submit', async e => {
      e.preventDefault();
      const btn = $('.btn-primary', m.el);
      try {
        await ensureMe();
        busy(btn, true, 'Saving…');
        const reminder = Object.fromEntries(new FormData(e.target).entries());
        reminder.invite = !!reminder.invite;
        reminder.notify = reminder.notify ? true : 'app';
        const r = await apiPost('addReminder', { reminder });
        const to = reminder.assignedTo && reminder.assignedTo !== me() ? reminder.assignedTo : '';
        toast(to ? `Task assigned to ${to}${reminder.notify === true ? ' · they\'ve been notified' : ''}${r.invited ? ' · calendar invite sent' : ''}` : 'Task saved');
        m.close();
        onSaved && onSaved();
      } catch (err) { busy(btn, false); toast(err.message, true); }
    });
  }

  /** "2026-12-10 15:00" → { date, time, when (Date), label, cls } */
  function dueInfo(due, open = true) {
    const date = String(due || '').slice(0, 10), time = String(due || '').slice(11, 16);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { label: due || 'No date', cls: '' };
    const when = new Date(date + 'T' + (time || '23:59') + ':00');
    const d = daysUntil(date);
    const t12 = time ? new Date(date + 'T' + time + ':00').toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
    const day = d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const mins = Math.round((when - Date.now()) / 60000);
    let rel = '';
    if (open && time && mins < 0) rel = 'overdue';
    else if (open && time && mins < 60 * 24) rel = mins < 60 ? `in ${Math.max(mins, 1)} min` : `in ${Math.round(mins / 60)} h`;
    const over = open && (time ? mins < 0 : d < 0);
    return { date, time, when, label: day + (t12 ? ' · ' + t12 : ''), rel, cls: over ? 'due-over' : open && d !== null && d <= 1 ? 'due-soon' : '' };
  }

  function reminderRow(r) {
    const di = dueInfo(r.due, r.status === 'Open');
    const dueCls = di.cls;
    const dueTxt = di.label + (di.rel ? ' (' + di.rel + ')' : '');
    return `<div class="rem-item ${r.status === 'Done' ? 'done' : ''}" data-id="${esc(r.id)}">
      <input type="checkbox" class="rem-done" ${r.status === 'Done' ? 'checked' : ''} title="Mark done" />
      <div class="rem-main">
        <div class="rem-text">${esc(r.text)} ${r.priority === 'High' ? '<span class="pill pill-high">High</span>' : ''}
          ${r.repeat && r.repeat !== 'None' ? `<span class="chip">↻ ${esc(r.repeat)}</span>` : ''}
          ${/^Auto/.test(r.source) ? '<span class="chip chip-teal">Auto</span>' : ''}</div>
        <div class="rem-meta">${r.project ? `<b>${projectLink(r.project)}</b> · ` : ''}${esc(r.assignedTo || 'Unassigned')}${r.createdBy && r.createdBy !== r.assignedTo ? ` <span class="muted">(from ${esc(r.createdBy)})</span>` : ''}
          · <span class="${dueCls}">${esc(dueTxt)}</span>${r.status === 'Done' && r.completedBy ? ` · done by ${esc(r.completedBy)}` : ''}</div>
        ${r.status === 'Done' && r.doneNote ? `<div class="small" style="color:var(--ok)">“${esc(r.doneNote)}”</div>` : ''}
      </div>
      ${r.status === 'Open' && (r.assignedTo === me() || !me()) ? '<button type="button" class="btn-sm rem-complete" title="Mark done and tell whoever assigned it">✓ Complete</button>' : ''}
      ${r.status === 'Open' ? '<button type="button" class="icon-btn rem-snooze" title="Move to tomorrow">⏭</button>' : ''}
    </div>`;
  }

  /** Renders a reminder list with "mine / everyone" and "show done" switches. */
  function renderReminders(container, { reminders, filter = () => true, onChange, emptyText = 'No open tasks.' }) {
    const st = container._st || (container._st = { mine: true, done: false });
    const draw = () => {
      let list = reminders.filter(filter);
      if (st.mine && me()) list = list.filter(r => r.assignedTo === me() || r.createdBy === me());
      list = list.filter(r => st.done ? r.status === 'Done' : r.status === 'Open');
      list.sort((a, b) => (a.due || '9999') < (b.due || '9999') ? -1 : 1);
      if (st.done) list.reverse();
      container.innerHTML = `<div class="seg">
          <button type="button" data-m="1" class="${st.mine ? 'on' : ''}">Mine</button>
          <button type="button" data-m="0" class="${!st.mine ? 'on' : ''}">Everyone</button>
          <span class="seg-gap"></span>
          <button type="button" data-d="0" class="${!st.done ? 'on' : ''}">Open</button>
          <button type="button" data-d="1" class="${st.done ? 'on' : ''}">Done</button></div>
        <div class="rem-list">${list.length ? list.slice(0, 200).map(reminderRow).join('') : `<div class="muted pad">${esc(emptyText)}</div>`}</div>`;
      $$('[data-m]', container).forEach(b => b.addEventListener('click', () => { st.mine = b.dataset.m === '1'; draw(); }));
      $$('[data-d]', container).forEach(b => b.addEventListener('click', () => { st.done = b.dataset.d === '1'; draw(); }));
      $$('.rem-item', container).forEach(row => {
        const id = row.dataset.id;
        const cur = () => reminders.find(x => x.id === id) || {};
        const finish = async box => {
          if (await completeTask(id, { text: cur().text, assignedBy: cur().createdBy })) onChange && onChange();
          else if (box) box.checked = false;
        };
        $('.rem-done', row).addEventListener('change', async e => {
          if (e.target.checked) { finish(e.target); return; }
          try { await ensureMe(); await apiPost('updateReminder', { id, changes: { status: 'Open' } }); toast('Reopened'); onChange && onChange(); }
          catch (err) { e.target.checked = true; toast(err.message, true); }
        });
        const cb = $('.rem-complete', row);
        if (cb) cb.addEventListener('click', () => finish(null));
        const sn = $('.rem-snooze', row);
        if (sn) sn.addEventListener('click', async () => {
          const cur = reminders.find(x => x.id === id) || {};
          const t = String(cur.due || '').slice(11, 16);
          try { await apiPost('updateReminder', { id, changes: { due: addDays(todayIso(), 1) + (t ? ' ' + t : '') } }); toast('Moved to tomorrow'); onChange && onChange(); }
          catch (err) { toast(err.message, true); }
        });
      });
    };
    draw();
  }

  /* ---------- alerts ---------- */
  const ALERT_ORDER = ['Overdue', 'Due soon', 'Unassigned', 'Stale'];
  function renderAlerts(container, alerts, { onOpen, board } = {}) {
    const list = alerts.filter(a => !board || a.board === board);
    if (!list.length) { container.innerHTML = '<div class="muted pad">Nothing needs attention right now.</div>'; return; }
    const groups = ALERT_ORDER.map(t => [t, list.filter(a => a.type === t)]).filter(([, l]) => l.length);
    container.innerHTML = groups.map(([type, l], i) => `
      <details class="alert-group" ${i < 2 ? 'open' : ''}>
        <summary><span class="dot dot-${esc(l[0].level)}"></span>${esc(type)} <span class="badge-count">${l.length}</span></summary>
        ${l.sort((a, b) => Math.abs(a.days ?? 0) - Math.abs(b.days ?? 0)).map(a => `<div class="alert-item" data-board="${esc(a.board)}" data-row="${esc(a.row)}" data-project="${esc(a.project)}">
          <div><b>${projectLink(a.project, a.board)}</b> <span class="muted">· ${esc(a.who || 'Unassigned')}${board ? '' : ' · ' + esc(a.board)}</span></div>
          <div class="muted small">${esc(a.text)}</div></div>`).join('')}
      </details>`).join('');
    if (onOpen) $$('.alert-item', container).forEach(el => el.addEventListener('click', () => onOpen(el.dataset)));
  }

  /* ---------- automation settings ---------- */
  function renderSettings(container, settings, onSaved) {
    const hidden = ['DRIVE_ROOT_FOLDER_ID'];
    container.innerHTML = `<div class="settings">${settings.filter(s => !hidden.includes(s.key)).map(s0 => { let s = s0;
      const isBool = /^(TRUE|FALSE)$/i.test(s.value);
      const isNum = /^\d+$/.test(s.value);
      const label = s.key.replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase());
      s = { ...s0, help: s.help.replace(/\s*\([^)]*(col\b|column|tab|priority list|sheet)[^)]*\)/gi, '').replace(/Priority List|spreadsheet/gi, 'board') };
      return `<div class="set-row" data-key="${esc(s.key)}">
        <div><div class="set-name">${esc(label)}</div><div class="muted small">${esc(s.help)}</div></div>
        ${isBool ? `<label class="switch"><input type="checkbox" ${/^true$/i.test(s.value) ? 'checked' : ''}/><span></span></label>`
          : `<input class="set-input ${isNum ? 'num' : ''}" type="${isNum ? 'number' : 'text'}" value="${esc(s.value)}" />`}
      </div>`;
    }).join('')}</div>`;
    $$('.set-row', container).forEach(row => {
      const key = row.dataset.key;
      const save = async value => {
        try { await ensureMe(); await apiPost('saveSetting', { key, value }); toast('Setting saved'); onSaved && onSaved(); }
        catch (err) { toast(err.message, true); }
      };
      const cb = $('input[type=checkbox]', row);
      if (cb) cb.addEventListener('change', () => save(cb.checked));
      const inp = $('.set-input', row);
      if (inp) inp.addEventListener('change', () => save(inp.value.trim()));
    });
  }

  /* ---------- files & emails for one deal / project ---------- */
  async function mountExtras(container, { board, project, allProjects = [] }) {
    container.innerHTML = '<div class="muted">Loading files & emails…</div>';
    let data;
    try { data = await apiGet('extras', { board, project }); }
    catch (err) { container.innerHTML = `<div class="muted">${esc(err.message)}</div>`; return; }
    const mine = data.emails.filter(e => !e.unmatched);
    const unmatched = data.emails.filter(e => e.unmatched);
    container.innerHTML = `
      <div class="extras">
        <div class="extras-col">
          <h4>Files <span class="badge-count">${data.files.length}</span></h4>
          ${data.files.map(f => `<div class="x-item"><a href="${esc(gLink(f.url))}" target="_blank" rel="noopener">${esc(f.name)}</a>
            <span class="muted small">${esc(f.by)} · ${esc(f.added.slice(0, 10))}${f.sizeKb ? ' · ' + esc(f.sizeKb) + ' KB' : ''}</span>
            ${f.note ? `<div class="small">${esc(f.note)}</div>` : ''}
            <button type="button" class="link-btn x-del" data-kind="file" data-id="${esc(f.id)}">remove</button></div>`).join('') || '<div class="muted small">No files yet.</div>'}
          <div class="x-drive">
            <div class="x-path" title="Files are saved in the company Drive: ABCO GLAZING HUB › folder › project">📁 ${esc((data.drivePath || ['ABCO GLAZING HUB'])[0])} <span class="muted">›</span>
              <select class="x-sub" title="Which folder">${(data.subfolders || []).map(n => `<option>${esc(n)}</option>`).join('')}</select>
              <span class="muted">›</span> ${esc((data.drivePath || [])[1] || project)}</div>
            <div class="x-actions">
              <label class="btn btn-sm btn-primary">⬆ Upload files here<input type="file" class="hidden x-upload" multiple /></label>
              <button type="button" class="btn-sm x-folder">Open this folder ↗</button>
              <button type="button" class="btn-sm x-link">+ Add a link</button>
            </div>
          </div>
        </div>
        <div class="extras-col">
          <h4>Emails <span class="badge-count">${mine.length}</span></h4>
          ${mine.map(e => `<div class="x-item"><b>${esc(e.subject)}</b>
            <span class="muted small">${esc(e.from)} · ${esc(e.date || e.linked.slice(0, 10))}</span>
            ${e.note ? `<div class="small clamp">${linkify(e.note)}</div>` : ''}
            <button type="button" class="link-btn x-del" data-kind="email" data-id="${esc(e.id)}">remove</button></div>`).join('') || '<div class="muted small">No emails yet.</div>'}
          <div class="x-actions"><button type="button" class="btn-sm x-email">+ Log an email</button></div>
          ${unmatched.length ? `<details class="x-unmatched"><summary>${unmatched.length} tracked email(s) not matched to any deal</summary>
            ${unmatched.slice(0, 20).map(e => `<div class="x-item"><b>${esc(e.subject)}</b><span class="muted small">${esc(e.from)} · ${esc(e.date)}</span>
              <button type="button" class="btn-sm x-assign" data-id="${esc(e.id)}">Attach to this ${board === 'PM' ? 'project' : 'deal'}</button></div>`).join('')}
          </details>` : ''}
        </div>
      </div>`;
    const reload = () => mountExtras(container, { board, project, allProjects });

    $('.x-upload', container).addEventListener('change', async e => {
      const files = [...e.target.files];
      if (!files.length) return;
      try {
        await ensureMe();
        for (const f of files) {
          if (f.size > cfg.MAX_UPLOAD_MB * 1024 * 1024) { toast(`${f.name} is over ${cfg.MAX_UPLOAD_MB} MB — add it as a link instead`, true); continue; }
          toast(`Uploading ${f.name}…`);
          const base64 = await new Promise((res, rej) => {
            const r = new FileReader();
            r.onload = () => res(String(r.result).split(',')[1]);
            r.onerror = rej;
            r.readAsDataURL(f);
          });
          await apiPost('uploadFile', { board, project, sub: ($('.x-sub', container) || {}).value || '', fileName: f.name, mimeType: f.type, base64 });
        }
        toast(`Saved to ${$('.x-sub', container).value} › ${(data.drivePath || [])[1] || project}`);
        reload();
      } catch (err) { toast(err.message, true); }
    });
    $('.x-folder', container).addEventListener('click', async e => {
      const btn = e.currentTarget;
      try {
        busy(btn, true, 'Opening…');
        const r = await apiPost('dealFolder', { board, project, sub: $('.x-sub', container).value });
        const url = gLink(r.url);
        busy(btn, false);
        try { window.open(url, '_blank', 'noopener'); } catch (x) { /* the link is there to click */ }
      } catch (err) { busy(btn, false); toast(err.message, true); }
    });
    $('.x-link', container).addEventListener('click', async () => {
      const url = await ask('Add a link', { label: 'Paste a Google Drive / Dropbox / website link', placeholder: 'https://…' });
      if (!url) return;
      const fileName = await ask('Name for this link', { label: 'e.g. "Kawneer quote rev 2"', required: false }) || url;
      try { await ensureMe(); await apiPost('linkFile', { board, project, url, fileName }); toast('Link added'); reload(); }
      catch (err) { toast(err.message, true); }
    });
    $('.x-email', container).addEventListener('click', () => {
      const m = modal('Log an email', `<form class="form-grid">
          <div class="form-group form-full"><label>Subject *</label><input name="subject" required /></div>
          <div class="form-group"><label>From</label><input name="from" /></div>
          <div class="form-group"><label>To</label><input name="to" /></div>
          <div class="form-group"><label>Date</label><input type="date" name="date" value="${todayIso()}" /></div>
          <div class="form-group form-full"><label>Summary / link to the email</label><textarea name="note" rows="3"></textarea></div>
          <div class="modal-actions form-full"><button type="button" data-close>Cancel</button><button class="btn-primary">Save</button></div>
        </form>`);
      $('form', m.el).addEventListener('submit', async ev => {
        ev.preventDefault();
        try {
          await ensureMe();
          await apiPost('linkEmail', { board, project, email: Object.fromEntries(new FormData(ev.target).entries()) });
          toast('Email logged'); m.close(); reload();
        } catch (err) { toast(err.message, true); }
      });
    });
    $$('.x-assign', container).forEach(b => b.addEventListener('click', async () => {
      try { await apiPost('assignEmail', { id: b.dataset.id, board, project }); toast('Attached'); reload(); }
      catch (err) { toast(err.message, true); }
    }));
    $$('.x-del', container).forEach(b => b.addEventListener('click', async () => {
      if (!await confirmBox('Remove this from the list? (A file stays in Google Drive.)', 'Remove')) return;
      try { await apiPost('removeExtra', { kind: b.dataset.kind, id: b.dataset.id }); toast('Removed'); reload(); }
      catch (err) { toast(err.message, true); }
    }));
  }

  /* ---------- email & notes parser (used on Estimation and Project Management) ---------- */
  function mountParser(root, ctx) {
    const { board, pmNames = [], dealNames = [], pmStages = [], estStages = [], settings = [], parserEmails = [], onChange } = ctx;
    const setting = k => (settings.find(x => x.key === k) || {}).value || '';
    const label = setting('EMAIL_PARSER_LABEL') || 'ABCO-Projects';
    const groups = board === 'PM' ? [['PM', 'Project Management', pmNames], ['Estimation', 'Estimation deals', dealNames]]
                                  : [['Estimation', 'Estimation deals', dealNames], ['PM', 'Project Management', pmNames]];
    const projectOptions = sel => groups.map(([b, l, names]) => `<optgroup label="${l}">${names.map(n => `<option value="${b}|${esc(n)}" ${sel === b + '|' + n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('');
    const example = board === 'PM'
      ? 'Edgewater: cylinders arrived, crew back Monday.\nNext: confirm panic bar heights with Weber\nHorsham Clinic – Bldg 5 glass delivered to shop. Stage: Install'
      : 'Spark Car Wash: takeoff done, sent to Gamco for pricing. Stage: Pricing\nNext: chase Gamco quote Friday\nBAPS Temple – still missing elevations from GC';
    root.innerHTML = `<div class="two-col">
      <div class="panel">
        <h2>Paste notes</h2>
        <p class="muted small" style="margin-top:-.4rem">Paste notes or an email. Start each project's part with its name, e.g. <b>${esc(example.split(':')[0])}:</b> … Lines starting with "Next", "Need to", "Please" or "Pending" become next actions; "Stage: …" moves the card.</p>
        <textarea class="px-text" rows="9" placeholder="${esc(example)}"></textarea>
        <div class="modal-actions" style="margin-top:.6rem"><button type="button" class="px-clear">Clear</button><button type="button" class="btn-primary px-read">Read notes</button></div>
        <div class="px-preview"></div>
      </div>
      <div class="panel">
        <h2>Email parser <label class="check small"><span class="switch"><input type="checkbox" class="px-on" ${/^true$/i.test(setting('EMAIL_PARSER_ON')) ? 'checked' : ''} /><span></span></span> On</label></h2>
        <p class="muted small" style="margin-top:-.4rem">Every hour it reads new Gmail emails with the label <b>${esc(label)}</b>, finds the project or deal (name, job number or order number) and applies the update. Use a sub-label like <b>${esc(label)}/Edgewater</b> to point an email at one project.</p>
        <div class="toolbar" style="margin-bottom:.4rem"><button type="button" class="btn-primary btn-sm px-run">Check emails now</button><span class="muted small px-result"></span></div>
        <h4 style="margin:.8rem 0 .3rem">Needs a project <span class="badge-count px-count">0</span></h4>
        <div class="px-unmatched"></div>
        <h4 style="margin:1rem 0 .3rem">Recently applied</h4>
        <div class="px-recent"></div>
      </div></div>`;
    const q = sel => $(sel, root);
    const un = parserEmails.filter(e => e.unmatched);
    q('.px-count').textContent = un.length;
    q('.px-unmatched').innerHTML = un.length ? un.map(e => `<div class="x-item" data-id="${esc(e.id)}">
        <b>${esc(e.subject)}</b><span class="muted small">${esc(e.from)} · ${esc(e.date)}</span>
        ${e.note ? `<div class="small clamp">${esc(e.note)}</div>` : ''}
        <div class="filters" style="margin-top:.35rem"><select class="un-proj"><option value="">Pick a project…</option>${projectOptions('')}</select>
        <button type="button" class="btn-sm btn-primary un-link">Link &amp; apply</button></div></div>`).join('')
      : '<div class="muted small">Every email was matched to a project.</div>';
    const recent = parserEmails.filter(e => !e.unmatched && (!board || e.board === board || !e.board)).slice(0, 15);
    q('.px-recent').innerHTML = recent.length ? recent.map(e => `<div class="x-item"><span><span class="chip chip-teal">${projectLink(e.project, board)}</span> <b>${esc(e.subject)}</b></span>
        <span class="muted small">${esc(e.from)} · ${esc(e.date)}</span>${e.note ? `<div class="small clamp">${esc(e.note)}</div>` : ''}</div>`).join('')
      : '<div class="muted small">No emails applied here yet.</div>';
    $$('.un-link', root).forEach(b => b.addEventListener('click', async () => {
      const row = b.closest('[data-id]');
      const v = $('.un-proj', row).value;
      if (!v) return toast('Pick a project first', true);
      const [bd, ...rest] = v.split('|');
      try { busy(b, true, 'Linking…'); await apiPost('linkParsedEmail', { id: row.dataset.id, board: bd, project: rest.join('|') }); toast('Linked and applied'); onChange && onChange(); }
      catch (err) { busy(b, false); toast(err.message, true); }
    }));

    let preview = [];
    const drawPreview = () => {
      const box = q('.px-preview');
      if (!preview.length) { box.innerHTML = ''; return; }
      box.innerHTML = `<div class="section-title">Found ${preview.length} update${preview.length === 1 ? '' : 's'} — check, then apply</div>
        ${preview.map((it, i) => {
          const stages = it.board === 'PM' ? pmStages : estStages;
          return `<div class="panel" style="padding:.75rem;margin-bottom:.6rem" data-i="${i}">
          <div class="filters" style="justify-content:space-between">
            <label class="check"><input type="checkbox" class="pv-on" ${it.on ? 'checked' : ''}/> Apply</label>
            <select class="pv-proj" style="flex:1;min-width:0">${projectOptions(it.board + '|' + it.project)}</select>
            <select class="pv-stage" style="min-width:150px">${options(stages, it.stage, 'No stage change')}</select>
          </div>
          <div class="form-group" style="margin-top:.45rem"><label>Update</label><textarea class="pv-upd" rows="2">${esc(it.update)}</textarea></div>
          <div class="form-group" style="margin-top:.35rem"><label>${it.board === 'PM' ? 'Next actions (replaces the card\'s next actions)' : 'Next actions (added to the note)'}</label><textarea class="pv-next" rows="2">${esc(it.next)}</textarea></div>
        </div>`; }).join('')}
        <div class="modal-actions"><button type="button" class="btn-primary pv-apply">Apply checked updates</button></div>`;
      $$('[data-i]', box).forEach(el => {
        const it = preview[+el.dataset.i];
        $('.pv-on', el).addEventListener('change', e => { it.on = e.target.checked; });
        $('.pv-proj', el).addEventListener('change', e => { const [b, ...r] = e.target.value.split('|'); if (b !== it.board) it.stage = ''; it.board = b; it.project = r.join('|'); drawPreview(); });
        $('.pv-stage', el).addEventListener('change', e => { it.stage = e.target.value; });
        $('.pv-upd', el).addEventListener('input', e => { it.update = e.target.value; });
        $('.pv-next', el).addEventListener('input', e => { it.next = e.target.value; });
      });
      $('.pv-apply', box).addEventListener('click', async e => {
        const items = preview.filter(x => x.on);
        if (!items.length) return toast('Nothing checked', true);
        try {
          busy(e.target, true, 'Applying…');
          const r = await apiPost('applyParsed', { items });
          toast(`Applied ${r.applied} update${r.applied === 1 ? '' : 's'}`);
          preview = []; q('.px-text').value = ''; drawPreview(); onChange && onChange();
        } catch (err) { busy(e.target, false); toast(err.message, true); }
      });
    };
    q('.px-read').addEventListener('click', async e => {
      const text = q('.px-text').value.trim();
      if (!text) return toast('Paste some notes first', true);
      try {
        busy(e.target, true, 'Reading…');
        const r = await apiPost('parseNotes', { text });
        preview = r.items.map(x => ({ ...x, on: true }));
        if (!preview.length) toast('No project found — start each part with the project name, e.g. "Edgewater: …"', true);
        drawPreview();
      } catch (err) { toast(err.message, true); } finally { busy(e.target, false); }
    });
    q('.px-clear').addEventListener('click', () => { q('.px-text').value = ''; preview = []; drawPreview(); });
    q('.px-run').addEventListener('click', async e => {
      try {
        busy(e.target, true, 'Checking Gmail…');
        const r = await apiPost('runEmailParser', {});
        q('.px-result').textContent = `${r.applied} applied · ${r.unmatched} need a project`;
        toast(`Emails checked: ${r.applied} applied, ${r.unmatched} need a project`);
        onChange && onChange();
      } catch (err) { toast(err.message, true); } finally { busy(e.target, false); }
    });
    q('.px-on').addEventListener('change', async e => {
      try { await apiPost('saveSetting', { key: 'EMAIL_PARSER_ON', value: e.target.checked }); toast(e.target.checked ? 'Email parser on' : 'Email parser off'); }
      catch (err) { e.target.checked = !e.target.checked; toast(err.message, true); }
    });
    return un.length;
  }

  async function uploadFiles(files, { board, project, sub }) {
    let n = 0;
    for (const f of files) {
      if (f.size > cfg.MAX_UPLOAD_MB * 1024 * 1024) { toast(`${f.name} is over ${cfg.MAX_UPLOAD_MB} MB — add it as a link instead`, true); continue; }
      toast(`Uploading ${f.name}…`);
      const base64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f); });
      await apiPost('uploadFile', { board, project, sub, fileName: f.name, mimeType: f.type, base64 });
      n++;
    }
    return n;
  }

  /* ---------- what to do next ---------- */
  function mountNextUp(container, { board = '', onOpen, title = 'What to do next', limit = 12 } = {}) {
    const st = container._nx || (container._nx = { scope: 'me', all: false });
    const draw = async () => {
      container.innerHTML = `<div class="nx-head"><h2>${esc(title)}</h2>
          <div class="seg" style="margin:0"><button type="button" data-s="me" class="${st.scope === 'me' ? 'on' : ''}">Mine</button><button type="button" data-s="team" class="${st.scope === 'team' ? 'on' : ''}">Whole team</button></div></div>
        <div class="nx-list"><div class="muted small">Working out what's next…</div></div>`;
      $$('[data-s]', container).forEach(b => b.addEventListener('click', () => { st.scope = b.dataset.s; st.all = false; draw(); }));
      let items = [];
      try { items = (await apiGet('nextup', { scope: st.scope, board })).items; }
      catch (err) { $('.nx-list', container).innerHTML = `<div class="muted small">${esc(err.message)}</div>`; return; }
      if (!items.length && st.scope === 'me' && !st.tried) { st.tried = true; st.scope = 'team'; return draw(); }
      st.tried = true;
      const shown = st.all ? items : items.slice(0, limit);
      const tag = b => b === 'PM' ? 'Project' : b === 'Task' ? 'Task' : 'Bid';
      $('.nx-list', container).innerHTML = items.length ? shown.map((it, i) => `<div class="nx-item ${it.score >= 85 ? 'nx-hot' : it.score >= 65 ? 'nx-warm' : ''}" data-i="${i}">
          <span class="nx-rank">${i + 1}</span>
          <div class="nx-main"><div class="nx-title">${esc(it.title)}</div>
            <div class="nx-meta"><span class="chip ${it.board === 'PM' ? 'chip-purple' : it.board === 'Task' ? '' : 'chip-teal'}">${tag(it.board)}</span>
            ${it.project ? `<b>${projectLink(it.project, it.board === 'Task' ? '' : it.board)}</b> · ` : ''}${esc(it.why)}${st.scope === 'team' ? ' · ' + esc(it.who) : ''}</div></div>
          ${onOpen && it.board !== 'Task' ? '<button type="button" class="btn-sm nx-open">Open</button>' : ''}</div>`).join('')
          + (items.length > limit && !st.all ? `<button type="button" class="link-btn nx-more">Show all ${items.length}</button>` : '')
        : `<div class="muted">Nothing urgent${st.scope === 'me' ? ' for you' : ''} right now. 👍</div>`;
      $$('.nx-open', container).forEach(b => b.addEventListener('click', () => onOpen(shown[+b.closest('[data-i]').dataset.i])));
      const more = $('.nx-more', container); if (more) more.addEventListener('click', () => { st.all = true; draw(); });
    };
    container._redraw = draw;
    draw();
  }


  /* ---------- project links: every project name opens its card on the board ---------- */
  function projectLink(name, board = '', cls = '') {
    if (!clean(name) || /^general|unlinked|\(unmatched\)/i.test(clean(name))) return esc(name || '');
    const page = board === 'PM' ? 'pm.html' : 'estimation.html';
    return `<a class="proj-link ${cls}" href="${page}?open=${encodeURIComponent(clean(name))}" data-board="${board === 'PM' ? 'PM' : board ? 'Estimation' : ''}" data-project="${esc(clean(name))}" title="Open ${esc(clean(name))}">${esc(clean(name))}</a>`;
  }
  let opener = null;
  /** A board page registers how to open one of its own projects by name (returns true when it did). */
  function setOpener(board, open) { opener = { board, open }; }
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a.proj-link');
    if (!a || !opener || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (a.dataset.board && a.dataset.board !== opener.board) return;
    if (opener.open(a.dataset.project)) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  /** Find an item by project name: exact match first, then a close one. */
  function findByName(list, name, key = 'name') {
    const n = norm(name);
    if (!n) return null;
    return list.find(x => norm(x[key]) === n) || (n.length > 5 ? list.find(x => norm(x[key]).startsWith(n) || n.startsWith(norm(x[key])) && norm(x[key]).length > 5) : null) || null;
  }
  /** After a board loads: handle ?open=Name. Falls through to the other board once. */
  function handleOpenParam(board, tryOpen) {
    const P = new URLSearchParams(location.search);
    const name = P.get('open');
    if (!name) return;
    const tried = P.get('tried');
    history.replaceState(null, '', location.pathname);
    if (tryOpen(name)) return;
    if (!tried) { location.replace((board === 'PM' ? 'estimation.html' : 'pm.html') + '?open=' + encodeURIComponent(name) + '&tried=1'); return; }
    toast(`"${name}" isn't on the Estimation or Project Management board (it may be completed or not doing)`, true);
  }

  /* ---------- sortable table (table view of the boards) ---------- */
  function dataTable(container, { cols, rows, onRow, empty = 'Nothing matches these filters.', key = 'tbl' }) {
    const st = container._sort || (container._sort = (() => { try { return JSON.parse(localStorage.getItem('abco_sort_' + key)) || {}; } catch (e) { return {}; } })());
    let list = rows.slice();
    const c = cols.find(x => x.key === st.k);
    if (c) {
      const v = r => { const x = c.sort ? c.sort(r) : c.get(r); return x == null ? '' : x; };
      list.sort((a, b) => { const x = v(a), y = v(b); const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
        return st.d === 'desc' ? -r : r; });
    }
    container.innerHTML = list.length ? `<table class="data-table"><thead><tr>${cols.map(x => `<th class="${x.num ? 'num' : ''} ${st.k === x.key ? 'sorted ' + st.d : ''}" data-k="${x.key}">${esc(x.label)}<span class="sort-ind">${st.k === x.key ? (st.d === 'desc' ? '▼' : '▲') : ''}</span></th>`).join('')}</tr></thead>
      <tbody>${list.map((r, i) => `<tr data-i="${i}">${cols.map(x => `<td class="${x.num ? 'num' : ''} ${x.cls || ''}">${x.html ? x.html(r) : esc(x.get(r) ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`
      : `<div class="muted" style="padding:1rem">${esc(empty)}</div>`;
    $$('th[data-k]', container).forEach(th => th.addEventListener('click', () => {
      st.d = st.k === th.dataset.k && st.d === 'asc' ? 'desc' : 'asc'; st.k = th.dataset.k;
      try { localStorage.setItem('abco_sort_' + key, JSON.stringify(st)); } catch (e) { /* ignore */ }
      dataTable(container, { cols, rows, onRow, empty, key });
    }));
    if (onRow) $$('tbody tr', container).forEach(tr => tr.addEventListener('click', e => { if (e.target.closest('a, button, input, select')) return; onRow(list[+tr.dataset.i]); }));
    return list;
  }
  function downloadCsv(fileName, cols, rows) {
    const q = v => { const t = String(v ?? '').replace(/\r?\n/g, ' '); return /[",]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const csv = [cols.map(c => q(c.label)).join(','), ...rows.map(r => cols.map(c => q(c.csv ? c.csv(r) : c.get(r))).join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
  }
  /** Board / Table switch, remembered per page. */
  function viewSwitch(el, key, onChange) {
    let v = 'board'; try { v = localStorage.getItem('abco_view_' + key) || 'board'; } catch (e) { /* ignore */ }
    const set = x => { v = x; try { localStorage.setItem('abco_view_' + key, x); } catch (e) { /* ignore */ } $$('button', el).forEach(b => b.classList.toggle('on', b.dataset.v === x)); onChange(x); };
    el.innerHTML = '<button type="button" data-v="board">▦ Board</button><button type="button" data-v="table">☰ Table</button>';
    $$('button', el).forEach(b => b.addEventListener('click', () => set(b.dataset.v)));
    set(v);
    return () => v;
  }

  function linkify(text) {
    return esc(text).replace(/(https?:\/\/[^\s|]+)/g, '<a href="$1" target="_blank" rel="noopener">open</a>');
  }

  return {
    cfg, icons, gLink, dueInfo, $, $$, esc, clean, norm, todayIso, addDays, daysUntil, prettyDate, money, options, highPriorityReasons,
    toast, modal, ask, confirmBox, busy, apiGet, apiPost, me, isAdmin, session, setSession, ensureMe, setTeam, initPage, wireTabs, signOut,
    reminderForm, renderReminders, renderAlerts, renderSettings, mountExtras, mountParser, mountNextUp, uploadFiles, completeTask, linkify, projectLink, setOpener, findByName, handleOpenParam, dataTable, downloadCsv, viewSwitch,
  };
})();
