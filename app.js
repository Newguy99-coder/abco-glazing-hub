// ABCO Glazing — shared code for all pages (API, password, "who are you", modals,
// reminders, alerts, automation settings, files & emails).
window.ABCO = (() => {
  const cfg = window.ABCO_CONFIG;
  const THEME = 'abco_theme';
  const THEMES = ['light', 'dark'];   // a third theme needs its colours in styles.css first
  const THEME_NAMES = { light: 'Light', dark: 'Dark', blueprint: 'Blueprint' };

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

  /* ---------- time zones: the company clock is Eastern (US). Pakistan is shown alongside for whoever picks it. ---------- */
  const ET = 'America/New_York', PK = 'Asia/Karachi';
  const tzPref = () => store.get('abco_tz') || (((Intl.DateTimeFormat().resolvedOptions() || {}).timeZone) === PK ? 'PK' : 'ET');
  /** A moment → its wall-clock date and time in a zone: { date: 'yyyy-mm-dd', time: 'HH:mm' } */
  const FMT = {};
  function wall(d, tz) {
    const p = {};
    (FMT[tz] = FMT[tz] || new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }))
      .formatToParts(d).forEach(x => { p[x.type] = x.value; });
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` };
  }
  /** A wall-clock date and time in a zone → the real moment (handles daylight saving). */
  function fromWall(date, time, tz) {
    const guess = new Date(`${date}T${time || '00:00'}:00Z`);
    const w = wall(guess, tz);
    const off = new Date(`${w.date}T${w.time}:00Z`) - guess;
    const t = new Date(guess.getTime() - off);
    const w2 = wall(t, tz);   // second pass for the hour around a clock change
    return new Date(t.getTime() - (new Date(`${w2.date}T${w2.time}:00Z`) - new Date(`${date}T${time || '00:00'}:00Z`)));
  }
  const t12 = time => { const [h, m] = time.split(':').map(Number); return `${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
  function todayIso() { return wall(new Date(), ET).date; }   // the company's "today" (Eastern)
  /**
   * When something HAPPENED (a note, a message, an email): '2026-12-09 10:13' (Eastern) →
   * "Today · 10:13 AM", shown in Pakistan time for whoever picked Pakistan. Due times use dueInfo (both clocks).
   */
  /** The viewer's calendar day for an Eastern timestamp (Pakistan day if they picked Pakistan). */
  function dayOf(t) {
    const m = String(t || '').match(/^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})/);
    if (!m || tzPref() !== 'PK') return String(t || '').slice(0, 10);
    return wall(fromWall(m[1], m[2].padStart(2, '0') + ':' + m[3], ET), PK).date;
  }
  function stamp(t, opts = {}) {
    const m = String(t || '').match(/^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})/);
    if (!m) return /^\d{4}-\d{2}-\d{2}$/.test(String(t || '')) ? prettyDate(t) : String(t || '');
    let date = m[1], time = m[2].padStart(2, '0') + ':' + m[3];
    const pk = tzPref() === 'PK';
    if (pk) { const w = wall(fromWall(date, time, ET), PK); date = w.date; time = w.time; }
    if (opts.timeOnly) return t12(time);
    const today = pk ? wall(new Date(), PK).date : todayIso();
    const day = date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday'
      : new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' });
    return day + ' · ' + t12(time);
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
  function safeUrl(url) {
    try {
      const parsed = new URL(String(url || '').trim());
      if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) return '';
      return parsed.href;
    } catch (e) { return ''; }
  }
  function gLink(url) {
    const href = safeUrl(url);
    if (!href) return '';
    const parsed = new URL(href);
    const s = (typeof session === 'function' && session()) || null;
    if (s && /(^|\.)google\.com$/i.test(parsed.hostname) && !parsed.searchParams.has('authuser')) {
      parsed.searchParams.set('authuser', s.email || '');
    }
    return parsed.href;
  }
  function safeLink(url, label, className = '') {
    const href = gLink(url);
    if (!href) return esc(label);
    const cls = className ? ` class="${esc(className)}"` : '';
    return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer"${cls}>${esc(label)}</a>`;
  }
  function setTheme(theme) {
    const selected = THEMES.includes(theme) ? theme : 'light';
    const next = THEMES[(THEMES.indexOf(selected) + 1) % THEMES.length];
    document.documentElement.setAttribute('data-theme', selected);
    store.set(THEME, selected);
    const button = $('#themeToggle');
    if (button) {
      button.textContent = selected === 'dark' ? '☀︎' : '☾';
      button.title = `${THEME_NAMES[selected]} theme · click for ${THEME_NAMES[next]}`;
      button.setAttribute('aria-label', `Color theme: ${THEME_NAMES[selected]}. Switch to ${THEME_NAMES[next]}.`);
    }
    const value = $('#mThemeVal');
    if (value) value.textContent = THEME_NAMES[selected];
    return selected;
  }
  function cycleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    return setTheme(THEMES[(THEMES.indexOf(current) + 1) % THEMES.length]);
  }
  function debounce(fn, wait = 140) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), wait);
    };
  }

  /* ---------- toast ---------- */
  function toast(msg, isError = false, ms = 0) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
    el.textContent = msg;
    el.setAttribute('role', isError ? 'alert' : 'status');
    el.setAttribute('aria-live', isError ? 'assertive' : 'polite');
    el.className = isError ? 'show error' : 'show success';
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.className = ''; }, ms || (isError ? 6000 : 3500));
  }

  /* ---------- modals ---------- */
  function modal(title, bodyHtml, { wide = false, onClose } = {}) {
    const back = document.createElement('div');
    back.className = 'modal-backdrop open';
    const titleId = 'modal-title-' + Math.random().toString(36).slice(2);
    back.innerHTML = `<div class="modal ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="${titleId}">
      <div class="modal-head"><h3 id="${titleId}">${esc(title)}</h3><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
      <div class="modal-body">${bodyHtml}</div></div>`;
    document.body.appendChild(back);
    setTimeout(() => {   // long pop-ups get a "jump to" bar: Details · History & chat · Files
      const secs = $$('.section-title', back);
      if (!wide || secs.length < 2) return;
      const bar = document.createElement('div');
      bar.className = 'modal-jump';
      bar.innerHTML = '<button type="button" data-j="-1">Details</button>' + secs.map((h, i) => `<button type="button" data-j="${i}">${esc(h.childNodes[0] ? h.childNodes[0].textContent.trim() : h.textContent)}</button>`).join('');
      $('.modal-head', back).appendChild(bar);
      $$('button', bar).forEach(b => b.addEventListener('click', () => {
        const i = +b.dataset.j;
        const target = i < 0 ? $('.modal-body', back) : secs[i];
        const top = target.getBoundingClientRect().top - back.getBoundingClientRect().top + back.scrollTop - (i < 0 ? 200 : 110);
        back.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      }));
    }, 0);
    const close = () => { back.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('mousedown', e => { if (e.target === back) close(); });
    $$('[data-close]', back).forEach(b => b.addEventListener('click', close));
    return { el: back, close };
  }
  function ask(title, { label = '', placeholder = '', type = 'text', required = true, okText = 'OK', textarea = false, value = '', note = '', check } = {}) {
    return new Promise(resolve => {
      let done = false;
      const m = modal(title, `<form class="stack">
          ${label ? `<label class="lbl">${esc(label)}</label>` : ''}
          ${textarea ? `<textarea name="v" rows="4" placeholder="${esc(placeholder)}"></textarea>`
                     : `<input name="v" type="${type}" placeholder="${esc(placeholder)}" value="${esc(value)}" autocomplete="off" />`}
          ${note ? `<div class="muted small">${esc(note)}</div>` : ''}<div class="ask-err danger-text small" hidden></div>
          <div class="modal-actions"><button type="button" data-close>Cancel</button><button class="btn-primary">${esc(okText)}</button></div>
        </form>`, { onClose: () => { if (!done) resolve(null); } });
      const f = $('form', m.el);
      setTimeout(() => { if (!m.el.contains(document.activeElement) || !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) f.v.focus(); }, 30);
      f.addEventListener('submit', e => {
        e.preventDefault();
        const v = f.v.value.trim();
        if (required && !v && !check) return;
        const bad = check ? check(v) : '';
        if (bad) { const er = $('.ask-err', m.el); er.textContent = bad; er.hidden = false; f.v.focus(); return; }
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
    try { Object.keys(localStorage).filter(k => k.indexOf('abco_fast_') === 0).forEach(k => localStorage.removeItem(k)); } catch (e) { /* fine */ }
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
    if (action === 'config') {
      return send(() => {
        const u = new URL(cfg.API_URL);
        u.searchParams.set('action', action);
        return fetch(u.toString());
      });
    }
    return apiPost(action, params);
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
  let A_bellRefresh = () => {};
  const me = () => (session() || {}).name || '';
  const isAdmin = () => (session() || {}).role === 'Admin';
  async function ensureMe() { if (!me()) { goLogin(); throw new Error('Please sign in'); } return me(); }
  function renderMeChip() {
    const el = $('#meChip');
    if (el) el.innerHTML = `<span class="me-ico">${icons.user}</span>${esc(me() || 'Sign in')}`;
    $$('.admin-only').forEach(x => x.classList.toggle('hidden', !isAdmin()));
  }
  function setTeam(team) { teamCache = team || []; const mine = teamCache.find(t => norm(t.name) === norm(me())); if (mine) store.set('abco_my_team', [mine.dept, mine.team, mine.role].filter(Boolean).join(' ')); renderMeChip(); }
  async function signOut() {
    try { await apiPost('signOut'); } catch (e) { /* signing out anyway */ }
    store.del(SESSION);
    try { Object.keys(localStorage).filter(k => k.indexOf('abco_fast_') === 0).forEach(k => localStorage.removeItem(k)); } catch (e) { /* fine */ }
    location.href = 'login.html';
  }
  function accountMenu() {
    const s = session() || {};
    const m = modal('Your account', `<div class="stack">
        <div><div class="set-name">${esc(s.name)}</div><div class="muted">${esc(s.email)} · ${esc(s.role)}</div></div>
        <p class="muted small" style="margin:0">Everything you change on the website is saved under your name.</p>
        <div class="modal-actions">
          <a class="btn" href="lite.html">📱 Lite app</a>
          <button type="button" class="btn" data-app>Add to home screen</button>
          <button type="button" class="btn" data-notif>${notifOn() ? '🔕 Notifications off' : '🔔 Notifications on'}</button>
          <button type="button" class="btn" data-ncheck>🩺 Check pop-ups</button>
          ${notifOn() ? `<button type="button" class="btn" data-chatpop>${chatPopMode() === 'all' ? 'Chat pop-ups: all messages' : 'Chat pop-ups: only @mentions & DMs'}</button>` : ''}
          <button type="button" class="btn" data-tz>🕒 Times: ${tzPref() === 'PK' ? 'Pakistan' : 'Eastern (US)'}</button>
          ${s.role === 'Admin' ? '<a class="btn" href="users.html">Team access</a>' : ''}
          <button type="button" class="btn-danger" data-out>Sign out</button>
        </div></div>`);
    $('[data-out]', m.el).addEventListener('click', signOut);
    $('[data-app]', m.el).addEventListener('click', () => { m.close(); installApp(); });
    const cp = $('[data-chatpop]', m.el);
    if (cp) cp.addEventListener('click', () => { store.set('abco_pop_chat', chatPopMode() === 'all' ? 'mentions' : 'all'); toast(chatPopMode() === 'all' ? 'Pop-ups for every chat message' : 'Chat pop-ups only for @mentions and direct messages'); m.close(); });
    $('[data-tz]', m.el).addEventListener('click', () => { setTz(tzPref() === 'PK' ? 'ET' : 'PK'); m.close(); });
    $('[data-notif]', m.el).addEventListener('click', async () => { m.close(); if (notifOn()) disableNotifications(); else await enableNotifications(); });
    $('[data-ncheck]', m.el).addEventListener('click', () => { m.close(); notifCheck(); });
  }

  /** "Why don't I get pop-ups?" — checks this browser and sends a test, with the fix for Mac / Windows / phones. */
  async function notifCheck() {
    const ua = navigator.userAgent, mac = /Macintosh|Mac OS X/.test(ua) && !/iPhone|iPad/.test(ua), win = /Windows/.test(ua), ios = /iPhone|iPad|iPod/.test(ua);
    const browser = /Edg\//.test(ua) ? 'Microsoft Edge' : /Chrome\//.test(ua) ? 'Google Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : 'your browser';
    const sup = notifSupported(), perm = sup ? Notification.permission : 'unsupported';
    const off = store.get('abco_notif_off') === '1';
    const row = (ok, text) => `<div style="display:flex;gap:.5rem;align-items:flex-start"><span>${ok === true ? '✅' : ok === false ? '❌' : '⚠️'}</span><div>${text}</div></div>`;
    const osFix = mac ? `<b>Mac:</b> Apple menu  → System Settings → Notifications → <b>${esc(browser)}</b> → turn on <b>Allow notifications</b> and pick <b>Alerts</b>. Also check the Focus / Do Not Disturb moon in the top-right menu bar is off.`
      : win ? `<b>Windows:</b> Start → Settings → System → Notifications → turn on notifications and make sure <b>${esc(browser)}</b> is on. Turn off Focus assist / Do not disturb.`
      : ios ? '<b>iPhone:</b> add the site to your Home Screen (Share → Add to Home Screen), open it from there, then turn notifications on in the app.'
      : '<b>Phone:</b> Settings → Apps → your browser → Notifications → allow.';
    const m = modal('Pop-up check', `<div class="stack">
        ${row(sup, sup ? esc(browser) + ' can show pop-ups' : esc(browser) + ' can\'t show pop-ups here')}
        ${row(perm === 'granted' ? true : perm === 'denied' ? false : null, perm === 'granted' ? 'This site is allowed to show pop-ups' : perm === 'denied' ? 'This site is <b>blocked</b> — click the icon left of the web address → Notifications → Allow, then reload' : 'Not switched on yet — press “Turn on” below')}
        ${row(!off, off ? 'You switched pop-ups off on this device' : 'Pop-ups are on for this device')}
        ${row(null, 'Pop-ups only come while the site is open in a tab (it can be in the background). Keep one tab open, or install it: Account → Add to home screen.')}
        <div class="muted small">${osFix}</div>
        <div class="modal-actions" style="justify-content:flex-start">
          ${perm !== 'granted' || off ? '<button type="button" class="btn-primary" data-on>Turn on</button>' : ''}
          <button type="button" class="btn" data-test ${perm === 'granted' ? '' : 'disabled'}>Send a test pop-up</button>
        </div>
        <div class="muted small" data-res></div></div>`);
    const on = $('[data-on]', m.el);
    if (on) on.addEventListener('click', async () => { m.close(); if (await enableNotifications()) notifCheck(); });
    $('[data-test]', m.el).addEventListener('click', async () => {
      await showNote('Test pop-up ✔', 'If you can see this, pop-ups work on this device.', 'index.html', 'abco-test-' + Date.now());
      $('[data-res]', m.el).innerHTML = 'Sent. <b>Didn\'t see it?</b> The browser allowed it, so your computer is hiding it — follow the steps above.';
    });
  }

  function setTz(v) {
    store.set('abco_tz', v);
    toast(v === 'PK' ? 'Times now shown in Pakistan time (due times show both)' : 'Times shown in Eastern (US) time');
    setTimeout(() => location.reload(), 700);
  }

  /* ---------- page chrome ---------- */
  /* ---------- install as an app (phone home screen / desktop) ---------- */
  let installEvt = null;
  try {
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
  } catch (e) { /* not supported */ }
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  async function installApp() {
    if (isStandalone()) { toast('You are already using the app'); return; }
    if (installEvt) { installEvt.prompt(); const r = await installEvt.userChoice; installEvt = null; if (r.outcome === 'accepted') toast('ABCO app installed'); return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    modal('Get the ABCO app', `<div class="stack">
      ${ios ? `<p><b>iPhone / iPad (Safari):</b></p><ol><li>Tap the <b>Share</b> button <span class="muted">(square with an arrow)</span>.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>`
            : `<p><b>Android (Chrome):</b> tap the <b>⋮</b> menu → <b>Install app</b> (or <b>Add to Home screen</b>).</p>
               <p><b>Computer (Chrome / Edge):</b> click the install icon <b>⊕</b> at the right of the address bar → <b>Install</b>.</p>`}
      <p class="muted small">The app is this same site: same sign-in, same data, always up to date. It opens full-screen from your home screen, and shows a number on its icon for new chat messages and tasks while it's open.</p>
      <div class="modal-actions"><button type="button" class="btn-primary" data-close>Got it</button></div></div>`);
  }

  /** Vendors in the side menu of every page, after Estimation. Pricing and Purchasing left the menu on Dec 28; their pages and data are still there. */
  function addBeamerLink() {
    const more = [
      ['vendors.html', 'Pricing & Proposals', '<path d="M4 10v10h16V10"/><path d="M3 10l2-6h14l2 6z"/><path d="M10 20v-5h4v5"/>'],
    ];
    const here = location.pathname.split('/').pop();
    let after = $('.rail-link[href="estimation.html"]'); if (!after) return;
    more.forEach(([href, label, icon]) => {
      const there = $(`.rail-link[href="${href}"]`); if (there) { after = there; return; }
      after.insertAdjacentHTML('afterend', `<a class="rail-link${href === here ? ' active' : ''}" href="${href}"${href === here ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon}</svg><span>${label}</span></a>`);
      after = after.nextElementSibling;
    });
    // Help sits last, under Files
    const files = $('.rail-link[href="files.html"]'), help = 'ai-help.html';
    if (files && !$(`.rail-link[href="${help}"]`)) files.insertAdjacentHTML('afterend', `<a class="rail-link${help === here ? ' active' : ''}" href="${help}"${help === here ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.3 9.3a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.3-2.7 4"/><path d="M12 17.2h.01"/></svg><span>AI Help</span></a>`);
  }
  function initPage() {
    const saved = store.get(THEME) || 'light';
    setTheme(saved);
    const t = $('#themeToggle');
    if (t) t.addEventListener('click', cycleTheme);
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
    addBeamerLink();
    renderMeChip();
    mountBell();
    if (!window.HX && !document.querySelector('script[src^="hub-extras.js"]')) {   // the search box, on every page
      document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="hub-extras.css?v=1" />');
      const x = document.createElement('script'); x.src = 'hub-extras.js?v=1'; document.head.appendChild(x);
    }
    setTimeout(foldFilters, 0);
    welcome();
    return true;
  }

  /* ---------- "Hi AMIR — Let's lock in." once each time the site or app is opened (Dec 16) ---------- */
  /* Welcome screen: greeting by time of day, the person's name, and a line that fits their team and the day.
     The line is picked from the date + name, so it changes day to day and differs between people. */
  function welcomeText(name, team, now) {
    const h = now.getHours(), d = now.getDay();
    const greet = h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Working late';
    const t = String(team || '').toLowerCase();
    const pool = /estim/.test(t) ? ['Let\'s get those bids priced.', 'Sharp numbers win jobs.', 'Every takeoff counts.', 'Let\'s send some proposals out.', 'Let\'s lock in.']
      : /project|pm\b/.test(t) ? ['Keep the jobs moving.', 'Let\'s keep every site on track.', 'Clear updates, smooth jobs.', 'Let\'s get the submittals out.', 'Let\'s lock in.']
      : ['Let\'s see where things stand.', 'Here\'s where the team stands.', 'Big things today.', 'Let\'s keep everyone moving.', 'Let\'s lock in.'];
    const day = { 1: 'New week, clean slate. Let\'s lock in.', 4: 'Report day. Let\'s finish the week strong.', 5: 'Strong finish to the week.', 6: 'Weekend shift. Respect.', 0: 'Weekend shift. Respect.' }[d];
    const seed = [...(now.toDateString() + name)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const line = day && seed % 2 ? day : pool[seed % pool.length];
    const date = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    return { greet, line, date };
  }
  // Dec 18: the greeting waits until the page and its first data have loaded, so it never competes with loading.
  function welcome() {
    try { if (sessionStorage.getItem('abco_hi') || isLoginPage()) return; sessionStorage.setItem('abco_hi', '1'); } catch (e) { return; }
    let shown = false;
    const go = () => { if (shown) return; shown = true; showWelcome(); };
    const afterLoad = () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 1500 }) : go()), 700);
    if (document.readyState === 'complete') afterLoad(); else window.addEventListener('load', afterLoad, { once: true });
    setTimeout(go, 6000);   // a very slow connection still gets its hello
  }
  function showWelcome() {
    const name = me() || '', first = name.split(' ')[0];
    if (!first) return;
    const t = welcomeText(name, store.get('abco_my_team') || '', new Date());
    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = document.createElement('div');
    el.className = 'hi-splash' + (calm ? ' calm' : '');
    el.setAttribute('role', 'status');
    el.innerHTML = `<div class="hi-inner"><img src="logo-light.webp" alt="ABCO Glazing" class="hi-logo" />
      <div class="hi-line"></div><div class="hi-greet">${esc(t.greet)},</div><div class="hi-name">${esc(first.toUpperCase())}</div>
      <div class="hi-sub">${esc(t.line)}</div><div class="hi-date">${esc(t.date)}</div></div>`;
    document.body.appendChild(el);
    const bye = () => { if (el.classList.contains('out')) return; el.classList.add('out'); setTimeout(() => el.remove(), 450); };
    el.addEventListener('click', bye);
    document.addEventListener('keydown', bye, { once: true });
    setTimeout(bye, calm ? 1200 : 2400);
  }

  /* ---------- phones: the filter row folds behind one "Filters" button ---------- */
  function foldFilters() {
    const row = $('main .toolbar .filters');
    if (!row || row._folded) return;
    const extra = [...row.children].filter(el => !(el.matches('input[type="text"], input[type="search"]')) && !el.classList.contains('seg'));
    if (extra.length < 2) return;
    row._folded = true;
    row.classList.add('mf');
    extra.forEach(el => el.classList.add('mf-hide'));
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'mf-btn';
    const count = () => extra.filter(el => (el.matches('select') && el.selectedIndex > 0) || (el.matches('label') && el.querySelector('input:checked'))).length;
    const paint = () => { const n = count(); btn.textContent = (row.classList.contains('mf-open') ? 'Hide filters ▴' : 'Filters ▾') + (n ? ` (${n})` : ''); };
    btn.addEventListener('click', () => { row.classList.toggle('mf-open'); paint(); });
    row.addEventListener('input', paint);
    row.prepend(btn);
    paint();
  }


  /* ---------- phone / computer notifications (while the site or app is open or in the background) ---------- */
  const NOTIF_SEEN = 'abco_notif_seen';
  const notifSupported = () => 'Notification' in window;
  const notifOn = () => notifSupported() && Notification.permission === 'granted' && store.get('abco_notif_off') !== '1';
  async function enableNotifications() {
    if (!notifSupported()) {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      toast(ios ? 'On iPhone, add the app to your home screen first (Share → Add to Home Screen), then turn notifications on from the app.' : 'This browser can\'t show notifications.', true, 7000);
      return false;
    }
    if (Notification.permission === 'denied') { toast('Notifications are blocked for this site. Allow them in the browser\'s site settings (the icon left of the address).', true, 8000); return false; }
    const r = await Notification.requestPermission();
    if (r !== 'granted') return false;
    store.del('abco_notif_off');
    showNote('Notifications are on', 'You\'ll get a pop-up for tasks, chat messages and updates on your projects.', 'index.html', 'abco-test');
    return true;
  }
  function disableNotifications() { store.set('abco_notif_off', '1'); toast('Notifications off on this device'); }
  async function showNote(title, body, url, tag) {
    const opts = { body, icon: 'icon-192.png', badge: 'icon-192.png', tag: tag || undefined, data: { url: url || 'index.html' } };
    try {
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) { await reg.showNotification(title, opts); return; }
    } catch (e) { /* fall back below */ }
    try { const n = new Notification(title, opts); n.onclick = () => { window.focus(); location.href = opts.data.url; n.close(); }; } catch (e) { /* Android needs the service worker */ }
  }
  /** Chat and project pop-ups: everything (default) or only @mentions and DMs — per device. */
  const chatPopMode = () => store.get('abco_pop_chat') || 'all';
  function notifyFeed(feed) {
    let seen = [];
    try { seen = JSON.parse(store.get('abco_feed_seen') || '[]'); } catch (e) { seen = []; }
    const first = !store.get('abco_feed_seen');
    const fresh = feed.filter(f => seen.indexOf(f.id) === -1);
    store.set('abco_feed_seen', JSON.stringify([...new Set([...feed.map(f => f.id), ...seen])].slice(0, 400)));
    if (!notifOn()) return;
    const here = location.pathname.endsWith('chat.html') && !document.hidden ? decodeURIComponent((location.search.match(/[?&]c=([^&]+)/) || [])[1] || 'general') : '';
    // @mentions and DMs pop up through the bell (notifyNew), so they're skipped here: one pop-up per thing
    // on a device's first visit only due reminders pop (not old chat); after that, anything new
    const due = ['due', 'overdue', 'gave_overdue', 'bid'];
    fresh.filter(f => due.indexOf(f.kind) !== -1 || (!first && (f.kind === 'project' || (f.kind === 'chat' && chatPopMode() === 'all' && f.channel !== here))))
      .slice(0, 5).forEach(f => {
        const title = f.kind === 'due' ? '⏰ Task due soon' : f.kind === 'overdue' ? '⚠️ Task overdue' : f.kind === 'gave_overdue' ? `⚠️ ${f.from}'s task is overdue`
          : f.kind === 'bid' ? (f.when === 'overdue' ? '⚠️ Bid date passed' : f.mine ? `📅 Your bid is due ${f.when}` : `📅 Bid due ${f.when}`)
          : f.kind === 'project' ? `${f.from} on ${f.project}` : `${f.from} in ${f.where}`;
        const body = f.kind === 'due' || f.kind === 'overdue' || f.kind === 'gave_overdue' ? `${f.text}${f.project ? ' — ' + f.project : ''} (${dueInfo(f.time).label})`
          : f.kind === 'bid' ? `${f.project}${f.text ? ' · ' + f.text : ''}${f.mine ? '' : ' · ' + (f.estimator || 'Unassigned')}` : f.text;
        const url = f.kind === 'bid' ? 'estimation.html?open=' + encodeURIComponent(f.project)
          : f.kind === 'due' || f.kind === 'overdue' || f.kind === 'gave_overdue' ? 'index.html'
          : f.kind === 'project' ? 'tracking.html?project=' + encodeURIComponent(f.project) : 'chat.html?c=' + encodeURIComponent(f.channel);
        showNote(title, body, url, f.id);
      });
  }

  /** Pop up anything new on the bell since the last check (never the old ones from before). */
  function notifyNew(items) {
    let seen = [];
    try { seen = JSON.parse(store.get(NOTIF_SEEN) || '[]'); } catch (e) { seen = []; }
    const first = !seen.length && !store.get(NOTIF_SEEN);
    const fresh = items.filter(n => !n.read && seen.indexOf(n.id) === -1);
    store.set(NOTIF_SEEN, JSON.stringify([...new Set([...items.map(n => n.id), ...seen])].slice(0, 300)));
    if (first || !notifOn()) return;
    fresh.slice(0, 4).forEach(n => {
      const title = n.type === 'vendor_wait' ? 'Vendor price still missing' : n.type === 'robo' ? '🤖 Robo Amir' : n.type === 'assistant_q' ? `🤖 ${n.from} asked Amir something he couldn't answer` : n.type === 'handoff' ? `🤝 ${n.from} handed you a project` : n.type === 'task_done' ? `✓ ${n.from} finished your task` : n.type === 'mention' ? `${n.from} mentioned you` : n.type === 'dm' ? `Message from ${n.from}` : `New task from ${n.from}`;
      const url = n.type === 'robo' ? 'index.html#assistant' : n.type === 'mention' || n.type === 'dm' ? 'chat.html' + (n.type === 'dm' ? '?dm=' + encodeURIComponent(n.from) : '') : 'index.html';
      showNote(title, (n.project ? n.project + ' — ' : '') + n.message, url, n.id);
    });
  }

  /** The bell's "Today" block: bids due today/tomorrow for everyone, my tasks due today or late, tasks I gave that are late. */
  /* "Mark all read" also clears the Today list for the rest of the day (anything new still shows up) */
  const TODAY_CLEAR = 'abco_today_clear';
  const todayKeys = t => {
    if (!t) return [];
    return (t.bids || []).map(b => 'b|' + b.project + '|' + b.when).concat((t.tasks || []).map(r => 't|' + (r.id || r.text + '|' + r.due)), (t.gaveLate || []).map(r => 'g|' + (r.id || r.text + '|' + r.due + '|' + r.to)));
  };
  const todayCleared = () => { try { const c = JSON.parse(store.get(TODAY_CLEAR) || '{}'); return c.day === todayIso() ? new Set(c.keys || []) : new Set(); } catch (e) { return new Set(); } };
  const clearToday = t => { const keys = [...todayCleared(), ...todayKeys(t)]; store.set(TODAY_CLEAR, JSON.stringify({ day: todayIso(), keys: keys.slice(-400) })); };
  const todayVisible = t => { if (!t) return 0; const c = todayCleared(); return todayKeys(t).filter(k => !c.has(k)).length; };
  function todayBlock(t0) {
    if (!t0) return '';
    const c = todayCleared();
    const t = {
      bids: (t0.bids || []).filter(b => !c.has('b|' + b.project + '|' + b.when)),
      tasks: (t0.tasks || []).filter(r => !c.has('t|' + (r.id || r.text + '|' + r.due))),
      gaveLate: (t0.gaveLate || []).filter(r => !c.has('g|' + (r.id || r.text + '|' + r.due + '|' + r.to))),
    };
    const bids = t.bids, tasks = t.tasks, gave = t.gaveLate;
    const hidden = todayKeys(t0).length - bids.length - tasks.length - gave.length;
    if (!bids.length && !tasks.length && !gave.length) return '<div class="bell-today"><div class="bell-today-h">Today</div><div class="muted small">' + (hidden ? 'All caught up ✓ <button type="button" class="link-btn" data-today-show>Show the ' + hidden + ' cleared</button>' : 'Nothing due today. 👍') + '</div></div>';
    const row = (ico, main, sub, cls) => `<div class="bell-today-row ${cls || ''}"><span>${ico}</span><div><div>${main}</div><div class="muted small">${sub}</div></div></div>`;
    return `<div class="bell-today"><div class="bell-today-h">Today</div>
      ${bids.map(b => row('📅', `<b>Bid due ${b.when}${b.time ? ' ' + esc(b.time) : ''}</b> · ${projectLink(b.project, 'Estimation')}`,
        esc((b.mine ? 'Yours' : b.estimator) + (b.gc ? ' · ' + b.gc : '')), b.when === 'today' ? 'today' : '')).join('')}
      ${tasks.map(r => row(r.late ? '⚠️' : '⏰', `<b>${r.late ? 'Overdue' : 'Due today'}:</b> ${esc(r.text)}`,
        esc(dueInfo(r.due).label + ' · from ' + (r.from || '—')) + (r.project ? ' · ' + projectLink(r.project) : ''), r.late ? 'late' : 'today')).join('')}
      ${gave.map(r => row('⚠️', `<b>${esc(r.to)}</b>'s task is overdue: ${esc(r.text)}`,
        esc(dueInfo(r.due).label) + (r.project ? ' · ' + projectLink(r.project) : ''), 'late')).join('')}</div>`;
  }

  /* ---------- notifications bell: tasks given to you, and tasks you gave that are done ---------- */
  /* ---------- pages refresh themselves: when anyone saves something, open pages reload their data quietly ---------- */
  const dataWatchers = [];
  let seenRev = '', changePending = false;
  function onDataChange(fn) { dataWatchers.push(fn); }
  function dataChanged() {
    if (document.hidden || document.querySelector('.modal-backdrop') || document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { changePending = true; return; }
    changePending = false;
    dataWatchers.forEach(fn => { try { fn(); } catch (e) { /* page handles its own errors */ } });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && changePending) setTimeout(dataChanged, 300); });
  setInterval(() => { if (changePending) dataChanged(); }, 15000);

  function mountBell() {
    const chip = $('#meChip');
    if (!chip || $('#bellBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'bellBtn'; btn.type = 'button'; btn.className = 'bell-btn'; btn.title = 'Notifications';
    btn.innerHTML = svg('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>') + '<span class="bell-count hidden"></span>';
    chip.parentNode.insertBefore(btn, chip);
    let data = { items: [], unread: 0, chatUnread: 0 };
    const paint = () => {
      const c = $('.bell-count', btn); c.textContent = data.unread > 9 ? '9+' : data.unread; c.classList.toggle('hidden', !data.unread);
      const t = data.today || {};
      btn.classList.toggle('bell-has-today', !data.unread && store.get('abco_today_seen') !== todayIso() && !!((t.bids || []).some(b => b.when === 'today') || (t.tasks || []).length || (t.gaveLate || []).length));
      const chat = $('.rail-link[href="chat.html"]');
      if (chat) {
        let b = $('.rail-badge', chat);
        if (!b) { b = document.createElement('span'); b.className = 'rail-badge'; chat.appendChild(b); }
        const n = location.pathname.endsWith('chat.html') ? 0 : (data.chatUnread || 0);
        b.textContent = n > 9 ? '9+' : n; b.classList.toggle('hidden', !n);
      }
      try { if (navigator.setAppBadge) { const n = (data.unread || 0) + (data.chatUnread || 0); n ? navigator.setAppBadge(n) : navigator.clearAppBadge(); } } catch (e) { /* not supported */ }
    };
    A_bellRefresh = () => refresh();
    const refresh = async () => {
      try {
        data = await apiGet('notifications'); paint(); notifyNew(data.items || []); notifyFeed(data.feed || []);
        if (data.rev) { if (seenRev && data.rev !== seenRev) dataChanged(); seenRev = data.rev; }
      } catch (e) { /* offline or signed out */ }
    };
    btn.addEventListener('click', async e => {
      e.stopPropagation();
      const old = $('.bell-panel'); if (old) { old.remove(); return; }
      store.set('abco_today_seen', todayIso()); btn.classList.remove('bell-has-today');
      const p = document.createElement('div');
      p.className = 'bell-panel';
      let view = 'mine', everyone = null;
      const draw = () => {
        const team = view === 'all';
        const list = team ? (everyone || []) : data.items;
        p.innerHTML = `<div class="bell-head"><b>Notifications</b>
            <div class="seg" style="margin:0"><button type="button" data-v="mine" class="${!team ? 'on' : ''}">Mine</button><button type="button" data-v="all" class="${team ? 'on' : ''}">Team</button></div>
            ${!team ? `<button type="button" class="link-btn" data-all ${data.unread || data.chatUnread || todayVisible(data.today) ? '' : 'disabled'}>✓ Mark all read</button>` : ''}</div>
          ${!notifOn() ? '<button type="button" class="bell-enable" data-enable>🔔 Turn on pop-up notifications for this device</button>' : ''}
          <div class="bell-list">${!team ? todayBlock(data.today) : ''}${team && !everyone ? '<div class="muted pad">Loading…</div>' : list.length ? list.map(n => `<div class="bell-item ${n.read || team ? '' : 'unread'}" data-id="${esc(n.id)}">
            <div class="bell-ico">${n.type === 'vendor_wait' ? '💲' : n.type === 'robo' || n.type === 'assistant_q' ? '🤖' : n.type === 'handoff' ? '🤝' : n.type === 'task_done' ? '✅' : n.type === 'mention' || n.type === 'dm' ? '💬' : '📌'}</div><div class="bell-main">
            <div>${team
              ? `<b>${esc(n.from)}</b> ${n.type === 'vendor_wait' ? 'reminded about a vendor price:' : n.type === 'robo' ? 'sent a note to' : n.type === 'assistant_q' ? 'asked the assistant, referred to' : n.type === 'handoff' ? 'handed a project to' : n.type === 'task_done' ? 'finished a task for' : n.type === 'mention' ? 'mentioned' : n.type === 'dm' ? 'messaged' : 'gave a task to'} <b>${esc(n.to)}</b>${n.read ? '' : ' <span class="chip">not seen yet</span>'}`
              : `<b>${esc(n.from)}</b> ${n.type === 'vendor_wait' ? 'still waits for a vendor price' : n.type === 'robo' ? 'has a note for you' : n.type === 'assistant_q' ? 'asked the assistant something he couldn\'t answer' : n.type === 'handoff' ? 'handed you a project' : n.type === 'task_done' ? 'finished a task you gave them' : n.type === 'mention' ? 'mentioned you' : n.type === 'dm' ? 'sent you a message' : 'assigned you a task'}`}${n.project ? ' · ' + projectLink(n.project) : ''}</div>
            <div class="bell-msg">${esc(n.message)}</div><div class="muted small">${esc(stamp(n.time))}</div>
            ${!team && n.type === 'task_assigned' && n.taskId ? `<div class="bell-act"><button type="button" class="btn-sm" data-done="${esc(n.taskId)}">✓ Mark task done</button></div>` : ''}</div>
            ${!team && !n.read ? '<button type="button" class="bell-read" data-read title="Mark as read">✓</button>' : ''}</div>`).join('')
            : '<div class="muted pad">No notifications yet.</div>'}</div>`;
        $$('[data-v]', p).forEach(b => b.addEventListener('click', async ev => {
          ev.stopPropagation(); view = b.dataset.v; draw();
          if (view === 'all' && !everyone) { try { everyone = (await apiGet('notifications', { scope: 'all' })).everyone || []; } catch (x) { everyone = []; } draw(); }
        }));
        const en = $('[data-enable]', p);
        if (en) en.addEventListener('click', async ev => { ev.stopPropagation(); if (await enableNotifications()) draw(); });
        const all = $('[data-all]', p);
        if (all) all.addEventListener('click', async ev => {
          ev.stopPropagation();
          const had = data.unread || data.chatUnread;
          clearToday(data.today);
          data.items.forEach(n => { n.read = true; }); data.unread = 0; data.chatUnread = 0; paint(); draw();
          if (had) { try { await apiPost('markRead', { all: true, chats: true }); } catch (x) { toast(x.message, true); } }
        });
        const show = $('[data-today-show]', p);
        if (show) show.addEventListener('click', ev => { ev.stopPropagation(); store.set(TODAY_CLEAR, '{}'); draw(); });
        $$('[data-read]', p).forEach(b => b.addEventListener('click', async ev => {
          ev.stopPropagation();
          const it = b.closest('.bell-item'), n = data.items.find(x => x.id === it.dataset.id);
          if (!n || n.read) return;
          n.read = true; data.unread = Math.max(0, data.unread - 1); it.classList.remove('unread'); b.remove(); paint();
          try { await apiPost('markRead', { ids: [n.id] }); } catch (x) { /* ignore */ }
        }));
        $$('[data-done]', p).forEach(b => b.addEventListener('click', async ev => {
          ev.stopPropagation();
          if (await completeTask(b.dataset.done)) { b.closest('.bell-act').innerHTML = '<span class="small" style="color:var(--ok)">Done ✓ — they\'ve been told</span>'; }
        }));
        $$('.bell-item', p).forEach(it => it.addEventListener('click', async e => {
          const n = (view === 'all' ? everyone || [] : data.items).find(x => x.id === it.dataset.id);
          if (n && n.type === 'robo' && !e.target.closest('a, button') && window.ABCO_BOT) setTimeout(() => window.ABCO_BOT.open(), 150);
          if (n && (n.type === 'mention' || n.type === 'dm') && !e.target.closest('a, button')) setTimeout(() => { location.href = 'chat.html' + (n.type === 'dm' ? '?dm=' + encodeURIComponent(n.from) : ''); }, 150);
          if (view === 'all' || !n || n.read) return;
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
    setTimeout(refresh, 1200);   // after the page's own data, so they don't queue behind each other
    setInterval(() => { if (!document.hidden) refresh(); }, 45000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  }

  /**
   * The tasks box in a project's pop-up: open tasks with ✓ Done right there, plus the last few finished ones.
   * Call again after anything changes; onChange runs after a task is completed.
   */
  function mountProjectTasks(el, { project, reminders = [], onChange } = {}) {
    if (!el) return;
    let list = reminders.filter(r => norm(r.project) === norm(project));
    const paint = () => {
      const open = list.filter(r => r.status === 'Open').sort((a, b) => timeKeyC(a.due).localeCompare(timeKeyC(b.due)));
      const done = list.filter(r => r.status === 'Done').sort((a, b) => timeKeyC(b.completedAt).localeCompare(timeKeyC(a.completedAt))).slice(0, 3);
      if (!open.length && !done.length) { el.innerHTML = ''; return; }
      el.innerHTML = `<div class="ptasks">
        <div class="ptasks-h">Tasks <span class="muted">${open.length} open${done.length ? ' · recently done below' : ''}</span></div>
        ${open.map(r => { const d = r.due ? dueInfo(r.due) : null; return `<div class="ptask" data-id="${esc(r.id)}">
          <span class="ptask-ico">📌</span><div class="ptask-main"><div class="ptask-text">${esc(r.text)}</div>
          <div class="muted small">${esc(r.assignedTo || 'Unassigned')}${r.createdBy && norm(r.createdBy) !== norm(r.assignedTo) ? ' · from ' + esc(r.createdBy) : ''}${d ? ` · <span class="${d.rel === 'over' || d.when < new Date() ? 'due-over' : ''}">${esc(d.label)}</span>` : ''}</div></div>
          <button type="button" class="btn-sm ptask-done" title="Finished: mark it done">✓ Done</button>${canRemoveTask(r) ? '<button type="button" class="link-btn ptask-remove" title="Not needed any more: take it off the list">Remove</button>' : ''}</div>`; }).join('')}
        ${done.map(r => `<div class="ptask is-done"><span class="ptask-ico">✅</span><div class="ptask-main"><div class="ptask-text">${esc(r.text)}</div>
          <div class="muted small">Done by ${esc(r.completedBy || r.assignedTo || '—')}${r.completedAt ? ' · ' + esc(stamp(r.completedAt)) : ''}${r.doneNote ? ' — “' + esc(r.doneNote) + '”' : ''}</div></div></div>`).join('')}
      </div>`;
      $$('.ptask-remove', el).forEach(b => b.addEventListener('click', async () => {
        const r = list.find(x => x.id === b.closest('[data-id]').dataset.id);
        if (r && await removeTask(r.id, { text: r.text, repeat: r.repeat })) { r.status = 'Removed'; paint(); onChange && onChange(); }
      }));
      $$('.ptask-done', el).forEach(b => b.addEventListener('click', async () => {
        const r = list.find(x => x.id === b.closest('[data-id]').dataset.id);
        if (!r) return;
        if (await completeTask(r.id, { text: r.text, assignedBy: r.createdBy, repeat: r.repeat })) {
          r.status = 'Done'; r.completedBy = me(); r.completedAt = wall(new Date(), ET).date + ' ' + wall(new Date(), ET).time; paint();
          onChange && onChange();
        }
      }));
    };
    paint();
  }
  const timeKeyC = t => { const m = String(t || '').match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}))?/); return m ? m[1] + ' ' + (m[2] ? m[2].padStart(2, '0') + ':' + m[3] : '23:59') : '9999'; };

  /** Mark a task done, with an optional note. Whoever assigned it is notified. */
  function completeTask(id, { text = '', assignedBy = '', repeat = '' } = {}) {
    return new Promise(resolve => {
      let done = false;
      const m = modal('Mark task done', `<form class="stack">
          ${text ? `<div><b>${esc(text)}</b></div>` : ''}
          <label class="lbl">Anything to add? <span class="muted">(optional — e.g. "Sent to GC, waiting on reply")</span></label>
          <textarea name="note" rows="3"></textarea>
          <p class="muted small" style="margin:0">${assignedBy && norm(assignedBy) !== norm(me()) ? esc(assignedBy) + ' will get a notification and an email that it\'s done.' : 'This is your own task, so nobody else is notified.'}${repeat && repeat !== 'None' ? ` It repeats ${esc(String(repeat).toLowerCase())}, so the next one is added automatically. To stop it, use <b>Remove</b> instead.` : ''}</p>
          <div class="modal-actions"><button type="button" data-close>Cancel</button><button class="btn-primary">✓ Done</button></div></form>`, { onClose: () => { if (!done) resolve(false); } });
      setTimeout(() => $('textarea', m.el).focus(), 30);
      $('form', m.el).addEventListener('submit', async e => {
        e.preventDefault();
        const btn = $('.btn-primary', m.el);
        try {
          busy(btn, true, 'Saving…');
          await ensureMe();
          const res = await apiPost('updateReminder', { id, changes: { status: 'Done' }, note: e.target.note.value.trim() });
          toast('Done ✓' + (assignedBy && assignedBy !== me() ? ' — ' + assignedBy + ' has been told' : '') +
            (res && res.nextDue ? ` · it repeats ${String(res.repeat).toLowerCase()}, so the next one is on ${prettyDate(res.nextDue)}` : ''), false, 6000);
          done = true; m.close(); resolve(true);
        } catch (err) { busy(btn, false); toast(err.message, true); }
      });
    });
  }
  /** Who may remove a task: whoever it's for, whoever made it, or an admin. */
  function canRemoveTask(r) { const m = norm(me()); return !!m && (norm(r.assignedTo || r.who) === m || norm(r.createdBy || r.from) === m || isAdmin()); }
  /** Remove a task that isn't needed any more (it does not count as done, nobody is emailed, a repeat stops). Resolves true when removed. */
  function removeTask(id, { text = '', repeat = '' } = {}) {
    return new Promise(resolve => {
      let done = false;
      const m = modal('Remove task', `<form class="stack">
          ${text ? `<div><b>${esc(text)}</b></div>` : ''}
          <p style="margin:0">Use this when the task isn't needed any more. It won't count as done and nobody is notified.${repeat && repeat !== 'None' ? ` It repeats ${esc(String(repeat).toLowerCase())}: removing it stops the repeat too.` : ''}</p>
          <p class="muted small" style="margin:0">Finished it instead? Cancel and press ✓ Done.</p>
          <div class="modal-actions"><button type="button" data-close>Cancel</button><button class="btn-primary task-remove-go" style="background:var(--danger);border-color:var(--danger)">Remove task</button></div></form>`, { onClose: () => { if (!done) resolve(false); } });
      $('form', m.el).addEventListener('submit', async e => {
        e.preventDefault();
        const btn = $('.task-remove-go', m.el);
        try {
          busy(btn, true, 'Removing…');
          await ensureMe();
          try { await apiPost('assistant', { op: 'do', act: { type: 'taskRemove', id } }); }
          catch (x) { if (/unknown|not sure|can't do/i.test(x.message)) await apiPost('updateReminder', { id, changes: { status: 'Removed' } }); else throw x; }
          toast('Task removed');
          done = true; m.close(); resolve(true);
        } catch (err) { busy(btn, false); toast(err.message, true); }
      });
    });
  }
  /** Edit a task: words, person, due date and time, priority, project, repeat. Resolves the changed task, or false. */
  function editTask(t) {
    return new Promise(resolve => {
      let done = false;
      const due = String(t.due || ''), d0 = due.slice(0, 10), t0 = due.length > 10 ? due.slice(11, 16) : '';
      const who = t.assignedTo || t.who || me();
      const names = [...new Set((teamCache.length ? teamCache.map(x => x.name) : []).concat([who, me()]).filter(Boolean))];
      const m = modal('Edit task', `<form class="form-grid">
          <div class="form-group form-full"><label>Task *</label><input name="text" required value="${esc(t.text || '')}" /></div>
          <div class="form-group"><label>For</label><select name="assignedTo">${options(names, who)}</select></div>
          <div class="form-group"><label>Priority</label><select name="priority">${options(cfg.REMINDER_PRIORITIES, t.priority || 'Normal')}</select></div>
          <div class="form-group"><label>Due date</label><input type="date" name="due" value="${esc(d0)}" /></div>
          <div class="form-group"><label>Due by (time, Eastern)</label><input type="time" name="time" value="${esc(t0)}" /></div>
          <div class="form-group form-full"><label>Project</label><input name="project" value="${esc(t.project || '')}" placeholder="Optional" /></div>
          <div class="form-group"><label>Repeat</label><select name="repeat">${options(cfg.REPEAT_OPTIONS, t.repeat || 'None')}</select></div>
          <div class="modal-actions form-full"><button type="button" data-close>Cancel</button><button class="btn-primary">Save changes</button></div></form>`, { onClose: () => { if (!done) resolve(false); } });
      $('form', m.el).addEventListener('submit', async e => {
        e.preventDefault();
        const btn = $('.btn-primary', m.el), f = e.target;
        const changes = { text: f.text.value.trim(), assignedTo: f.assignedTo.value, priority: f.priority.value, due: f.due.value, time: f.due.value ? f.time.value : '', project: f.project.value.trim(), repeat: f.repeat.value };
        try {
          busy(btn, true, 'Saving…');
          await ensureMe();
          const res = await apiPost('assistant', { op: 'do', act: { type: 'taskEdit', id: t.id, changes } });
          toast(norm(changes.assignedTo) !== norm(who) ? 'Saved ✓ — ' + changes.assignedTo + ' has been told' : 'Saved ✓');
          done = true; m.close(); resolve((res && res.task) || Object.assign({}, t, changes));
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
    if (on) { if (!btn._busy) btn._t = btn.textContent; btn._busy = (btn._busy || 0) + 1; btn.disabled = true; btn.classList.add('is-loading'); btn.setAttribute('aria-busy', 'true'); if (text) btn.textContent = text; }
    else { btn._busy = Math.max(0, (btn._busy || 1) - 1); if (btn._busy) return; btn.disabled = false; btn.classList.remove('is-loading'); btn.removeAttribute('aria-busy'); if (btn._t) btn.textContent = btn._t; }
  }


  /* ---------- fast loading: show the last data at once, then the fresh data ----------
   * The page's own render runs twice: first with what this browser saw last time (instant),
   * then with the fresh copy from the back end (a second or two later). */
  const FAST = 'abco_fast_';
  async function getFast(action, params, apply) {
    const key = FAST + action + (params && Object.keys(params).length ? '_' + JSON.stringify(params) : '');
    if (!getFast._done) getFast._done = {};
    if (!getFast._seq) getFast._seq = {};
    const request = getFast._seq[key] = (getFast._seq[key] || 0) + 1;
    if (!getFast._done[key]) {
      getFast._done[key] = true;
      try {
        const raw = localStorage.getItem(key);
        if (raw) { const c = JSON.parse(raw); if (c.who === (session() || {}).email && Date.now() - c.t < 3 * 86400000) apply(c.data, true); }
      } catch (e) { /* no saved copy, or it no longer fits the page: wait for the fresh one */ }
    }
    const fresh = await apiGet(action, params);
    if (request !== getFast._seq[key]) return fresh;
    const save = () => localStorage.setItem(key, JSON.stringify({ who: (session() || {}).email, t: Date.now(), data: fresh }));
    try { save(); } catch (e) {   // browser storage full: drop the oldest saved pages and try once more
      try { Object.keys(localStorage).filter(k => k.indexOf(FAST) === 0 && k !== key).forEach(k => localStorage.removeItem(k)); save(); } catch (x) { /* fine */ }
    }
    apply(fresh, false);
    return fresh;
  }

  /* ---------- reminders ---------- */
  function reminderForm({ team = teamCache, project = '', projects = [], preset = {}, onSaved, chatChannel = '' }) {
    const m = modal('Assign a task', `<form class="form-grid">
        <div class="form-group form-full"><label>Task *</label><input name="text" required value="${esc(preset.text || '')}" placeholder="e.g. Send revised proposal to GC" /></div>
        <div class="form-group"><label>Assign to</label><select name="assignedTo">${options(team.map(t => t.name), preset.assignedTo || me())}</select></div>
        <div class="form-group"><label>Priority</label><select name="priority">${options(cfg.REMINDER_PRIORITIES, preset.priority || 'Normal')}</select></div>
        <div class="form-group"><label>Due date</label><input type="date" name="due" value="${esc(preset.due || addDays(todayIso(), 1))}" /></div>
        <div class="form-group"><label>Due by (time)</label><div class="tz-row"><input type="time" name="time" value="${esc(preset.time || '17:00')}" />
          <select name="tz" title="Which clock is this time on?"><option value="ET"${(store.get('abco_tz_form') || tzPref()) === 'ET' ? ' selected' : ''}>Eastern (US)</option><option value="PK"${(store.get('abco_tz_form') || tzPref()) === 'PK' ? ' selected' : ''}>Pakistan</option></select></div>
          <div class="muted small" data-tzhint></div></div>
        <div class="form-group form-full"><label>Project</label>
          <input name="project" list="remProjects" value="${esc(project || preset.project || '')}" placeholder="Optional" />
          <datalist id="remProjects">${projects.map(p => `<option value="${esc(p)}">`).join('')}</datalist></div>
        <div class="form-group"><label>Repeat</label><select name="repeat">${options(cfg.REPEAT_OPTIONS, 'None')}</select></div>
        <div class="form-group" style="justify-content:flex-end;gap:.35rem">
          <label class="check"><input type="checkbox" name="notify" checked /> Notify them (on the site + email)</label>
          <label class="check"><input type="checkbox" name="invite" checked /> Also put it in their Google Calendar (invite)</label></div>
        <div class="modal-actions form-full"><button type="button" data-close>Cancel</button><button class="btn-primary">Assign task</button></div>
      </form>`);
    const f = $('form', m.el);
    const hint = () => {
      const due = f.due.value, time = f.time.value, h = $('[data-tzhint]', m.el);
      if (!due || !time) { h.textContent = ''; return; }
      const from = f.tz.value === 'PK' ? PK : ET, to = from === PK ? ET : PK;
      const o = wall(fromWall(due, time, from), to);
      h.textContent = `= ${o.date !== due ? new Date(o.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ', ' : ''}${t12(o.time)} ${to === PK ? 'Pakistan' : 'Eastern'} time`;
    };
    ['due', 'time', 'tz'].forEach(n => f[n].addEventListener('input', hint)); f.tz.addEventListener('change', () => { store.set('abco_tz_form', f.tz.value); hint(); });
    hint();
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = $('.btn-primary', m.el);
      try {
        await ensureMe();
        busy(btn, true, 'Saving…');
        const reminder = Object.fromEntries(new FormData(e.target).entries());
        // the site keeps every time on the Eastern clock: a Pakistan time is converted before saving
        if (reminder.tz === 'PK' && reminder.due && reminder.time) { const o = wall(fromWall(reminder.due, reminder.time, PK), ET); reminder.due = o.date; reminder.time = o.time; }
        delete reminder.tz;
        reminder.invite = !!reminder.invite;
        reminder.notify = reminder.notify ? true : 'app';
        if (chatChannel) reminder.chatChannel = chatChannel;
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
    const when = fromWall(date, time || '23:59', ET);   // due times are Eastern
    const d = daysUntil(date);
    let tt = time ? t12(time) : '';
    if (tt && tzPref() === 'PK') {
      const pk = wall(when, PK);
      tt += ` ET (${pk.date !== date ? new Date(pk.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' }) + ' ' : ''}${t12(pk.time)} PKT)`;
    }
    const day = d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : new Date(date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const mins = Math.round((when - Date.now()) / 60000);
    let rel = '';
    if (open && time && mins < 0) rel = 'overdue';
    else if (open && time && mins < 60 * 24) rel = mins < 60 ? `in ${Math.max(mins, 1)} min` : `in ${Math.round(mins / 60)} h`;
    const over = open && (time ? mins < 0 : d < 0);
    return { date, time, when, label: day + (tt ? ' · ' + tt : ''), rel, cls: over ? 'due-over' : open && d !== null && d <= 1 ? 'due-soon' : '' };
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
      ${r.status === 'Open' && (norm(r.assignedTo) === norm(me()) || !me()) ? '<button type="button" class="btn-sm rem-complete" title="Finished: mark it done">✓ Done</button>' : ''}
      ${r.status === 'Open' ? '<button type="button" class="icon-btn rem-snooze" title="Move to tomorrow">⏭</button>' : ''}
      ${r.status === 'Open' && canRemoveTask(r) ? '<button type="button" class="link-btn rem-edit" title="Change the task, person, date or priority">Edit</button><button type="button" class="link-btn rem-remove" title="Not needed any more: take it off the list">Remove</button>' : ''}
    </div>`;
  }

  /** Renders a reminder list with "mine / everyone" and "show done" switches. */
  function renderReminders(container, { reminders, filter = () => true, onChange, emptyText = 'No open tasks.' }) {
    const st = container._st || (container._st = { mine: false, done: false });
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
          if (await completeTask(id, { text: cur().text, assignedBy: cur().createdBy, repeat: cur().repeat })) onChange && onChange();
          else if (box) box.checked = false;
        };
        $('.rem-done', row).addEventListener('change', async e => {
          if (e.target.checked) { finish(e.target); return; }
          try { await ensureMe(); await apiPost('updateReminder', { id, changes: { status: 'Open' } }); toast('Reopened'); onChange && onChange(); }
          catch (err) { e.target.checked = true; toast(err.message, true); }
        });
        const cb = $('.rem-complete', row);
        if (cb) cb.addEventListener('click', () => finish(null));
        const ed = $('.rem-edit', row);
        if (ed) ed.addEventListener('click', async () => { const up = await editTask(cur()); if (up) { Object.assign(cur(), up); if (onChange) onChange(); else draw(); } });
        const rm = $('.rem-remove', row);
        if (rm) rm.addEventListener('click', async () => { if (await removeTask(id, { text: cur().text, repeat: cur().repeat })) { cur().status = 'Removed'; if (onChange) onChange(); else draw(); } });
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


  /* ---------- tasks per person: done, open, due today, overdue ---------- */
  function renderTaskSummary(container, reminders, { team = teamCache } = {}) {
    const today = todayIso();
    const ws = (() => { const d = new Date(today + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); })();
    const admin = true;   // everyone sees the whole team's tasks
    const people = admin ? [...new Set([...team.map(t => t.name), ...reminders.map(r => r.assignedTo)].filter(Boolean))] : [me()].filter(Boolean);
    const day = r => String(r.due || '').slice(0, 10);
    const rows = people.map(p => {
      const mine = reminders.filter(r => r.assignedTo === p);
      const open = mine.filter(r => r.status === 'Open');
      const done = mine.filter(r => r.status === 'Done');
      return { p, open, total: open.length,
        overdue: open.filter(r => day(r) && day(r) < today), dueToday: open.filter(r => day(r) === today),
        upcoming: open.filter(r => day(r) > today), noDate: open.filter(r => !day(r)),
        doneWeek: done.filter(r => String(r.completedAt).slice(0, 10) >= ws).length, done: done.length,
        gave: reminders.filter(r => r.createdBy === p && r.assignedTo !== p && r.status === 'Open').length };
    })   // the whole team, busiest first; people with nothing on their plate at the bottom
      .sort((a, b) => b.overdue.length - a.overdue.length || b.total - a.total || b.doneWeek - a.doneWeek || (b.done + b.gave) - (a.done + a.gave) || a.p.localeCompare(b.p));
    const st = container._ts || (container._ts = { open: '' });
    const cell = (n, cls) => n ? `<span class="${cls || ''}">${n}</span>` : '<span class="muted">0</span>';
    container.innerHTML = `<div class="panel-head"><h2>${admin ? 'Team tasks' : 'My tasks'} <span class="muted small">— click a person to see their list</span></h2></div>
      <div class="table-wrap"><table class="data-table ts-table"><thead><tr><th>Person</th><th class="num" title="Tasks still open">Open</th><th class="num" title="Open and past the due date">Overdue</th><th class="num">Due today</th><th class="num" title="Due after today">Upcoming</th><th class="num">No due date</th><th class="num">Done this week</th><th class="num">Done in total</th>${admin ? '<th class="num" title="Open tasks this person gave to someone else">Gave others (open)</th>' : ''}</tr></thead>
      <tbody>${rows.map(x => `<tr data-p="${esc(x.p)}" class="${st.open === x.p ? 'on' : ''} ${!x.total && !x.done && !x.gave ? 'ts-quiet' : ''}"><td><b>${esc(x.p)}</b></td><td class="num">${cell(x.total)}</td><td class="num">${cell(x.overdue.length, 'due-over')}</td><td class="num">${cell(x.dueToday.length, 'due-soon')}</td>
        <td class="num">${cell(x.upcoming.length)}</td><td class="num">${cell(x.noDate.length)}</td><td class="num">${cell(x.doneWeek, 'ok-text')}</td><td class="num">${cell(x.done)}</td>${admin ? `<td class="num">${cell(x.gave)}</td>` : ''}</tr>
        ${st.open === x.p ? `<tr class="ts-detail"><td colspan="${admin ? 9 : 8}">${x.open.length ? x.open.sort((a, b) => (day(a) || '9999').localeCompare(day(b) || '9999')).map(r => { const di = dueInfo(r.due);
          return `<div class="ts-task">📌 ${esc(r.text)}${r.project ? ' · ' + projectLink(r.project) : ''} <span class="${di.cls}">${esc(di.label)}</span> <span class="muted">from ${esc(r.createdBy || '—')}</span></div>`; }).join('') : '<span class="muted">Nothing open. 👍</span>'}</td></tr>` : ''}`).join('')
        || `<tr><td colspan="9" class="muted">No tasks yet.</td></tr>`}</tbody></table></div>`;
    $$('tbody tr[data-p]', container).forEach(tr => tr.addEventListener('click', e => {
      if (e.target.closest('a')) return;
      st.open = st.open === tr.dataset.p ? '' : tr.dataset.p; renderTaskSummary(container, reminders, { team });
    }));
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
  /** Search the mailbox (last 6 months, incl. archived and sent) for one project; tick the ones to link. */
  function findProjectEmails({ board, project, onDone }) {
    const m = modal(`Emails for ${project}`, `<div class="stack">
        <div class="find-bar"><input type="text" class="find-q" placeholder="Search words — leave empty to search by the project's name" />
          <button type="button" class="btn-primary btn-sm find-go">Search</button></div>
        <div class="muted small find-info">Searching the last 6 months…</div>
        <div class="find-list"><div class="muted pad">Searching…</div></div>
        <div class="modal-actions"><button type="button" data-close>Close</button><button type="button" class="btn-primary find-link" disabled>Link selected</button></div>
      </div>`, { wide: true });
    let items = [];
    const paint = () => {
      const fresh = items.filter(x => !x.linked);
      $('.find-list', m.el).innerHTML = items.length ? items.map((x, i) => `<label class="find-item ${x.linked ? 'is-linked' : ''}">
          <input type="checkbox" data-i="${i}" ${x.linked ? 'disabled checked' : x.sure ? 'checked' : ''} />
          <div class="find-main"><b>${esc(x.subject)}</b><span class="muted small">${esc(x.from)} · ${esc(stamp(x.date))}</span>
            <span class="muted small clamp">${esc(x.snippet)}</span>
            ${x.linked ? '<span class="chip chip-teal">Already linked</span>' : x.other ? `<span class="chip chip-warn">Looks like it's about ${esc(x.other)}</span>` : x.sure ? '<span class="chip">Matches this project</span>' : '<span class="chip">Mentions it — tick to link</span>'}</div></label>`).join('')
        : '<div class="muted pad">No emails found. Try other words — for example the GC, the address or a job number.</div>';
      $('.find-info', m.el).textContent = items.length ? `${items.length} email(s) found · ${fresh.length} not linked yet` : '';
      const upd = () => { $('.find-link', m.el).disabled = !$$('.find-list input:checked:not(:disabled)', m.el).length; };
      $$('.find-list input', m.el).forEach(c => c.addEventListener('change', upd)); upd();
    };
    const go = async () => {
      const btn = $('.find-go', m.el);
      try { busy(btn, true, 'Searching…'); const r = await apiPost('findProjectMail', { board, project, q: $('.find-q', m.el).value.trim() }); items = r.items || []; paint(); }
      catch (err) { $('.find-list', m.el).innerHTML = `<div class="muted pad">${esc(err.message)}</div>`; }
      finally { busy(btn, false); }
    };
    $('.find-go', m.el).addEventListener('click', go);
    $('.find-q', m.el).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    $('.find-link', m.el).addEventListener('click', async e => {
      const ids = $$('.find-list input:checked:not(:disabled)', m.el).map(c => items[+c.dataset.i].id);
      try { busy(e.target, true, 'Linking…'); await ensureMe(); const r = await apiPost('linkMail', { board, project, ids }); toast(`${r.linked} email(s) linked to ${project}`); m.close(); onDone && onDone(); }
      catch (err) { toast(err.message, true); busy(e.target, false); }
    });
    go();
  }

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
          ${data.files.map(f => `<div class="x-item">${safeLink(f.url, f.name)}
            <span class="muted small">${esc(f.by)} · ${esc(f.added.slice(0, 10))}${f.sizeKb ? ' · ' + esc(f.sizeKb) + ' KB' : ''}</span>
            ${f.note ? `<div class="small">${esc(f.note)}</div>` : ''}
            <button type="button" class="link-btn x-del" data-kind="file" data-id="${esc(f.id)}">remove</button></div>`).join('') || '<div class="muted small">No files yet.</div>'}
          <div class="x-drive">
            <div class="x-path" title="Where this project's files are saved in the company Drive">📁 ${esc((data.drivePath || ['ABCO GLAZING HUB'])[0])} <span class="muted">›</span>
              ${board === 'PM' ? `${esc((data.drivePath || [])[1] || project)} <span class="muted">›</span>
              <select class="x-sub" title="Which folder">${(data.subfolders || []).map(n => `<option>${esc(n)}</option>`).join('')}</select>`
              : `<select class="x-sub" title="Which folder">${(data.subfolders || []).map(n => `<option>${esc(n)}</option>`).join('')}</select>
              <span class="muted">›</span> ${esc((data.drivePath || [])[1] || project)}`}</div>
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
          <div class="x-actions"><button type="button" class="btn-sm btn-primary x-find">🔍 Find this project's emails</button><button type="button" class="btn-sm x-email">+ Log an email</button></div>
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
        if (!uploadOk(files, { board, project })) { e.target.value = ''; return; }
        for (const f of files) {
          toast(`Uploading ${f.name}…`);
          const base64 = await new Promise((res, rej) => {
            const r = new FileReader();
            r.onload = () => res(String(r.result).split(',')[1]);
            r.onerror = rej;
            r.readAsDataURL(f);
          });
          await apiPost('uploadFile', { board, project, sub: ($('.x-sub', container) || {}).value || '', fileName: f.name, mimeType: f.type, base64 });
        }
        toast(board === 'PM' ? `Saved to ${(data.drivePath || [])[1] || project} › ${$('.x-sub', container).value}` : `Saved to ${$('.x-sub', container).value} › ${(data.drivePath || [])[1] || project}`);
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
        if (!url) { toast('The server returned a link that is not a secure HTTPS URL.', true); return; }
        try { window.open(url, '_blank', 'noopener,noreferrer'); } catch (x) { /* the link is there to click */ }
      } catch (err) { busy(btn, false); toast(err.message, true); }
    });
    $('.x-link', container).addEventListener('click', async () => {
      const url = await ask('Add a link', { label: 'Paste a Google Drive / Dropbox / website link', placeholder: 'https://…' });
      if (!url) return;
      if (!gLink(url)) { toast('Use a full secure HTTPS link.', true); return; }
      const fileName = await ask('Name for this link', { label: 'e.g. "Kawneer quote rev 2"', required: false }) || url;
      try { await ensureMe(); await apiPost('linkFile', { board, project, url, fileName }); toast('Link added'); reload(); }
      catch (err) { toast(err.message, true); }
    });
    $('.x-find', container).addEventListener('click', () => findProjectEmails({ board, project, onDone: reload }));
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
        <p class="muted small" style="margin-top:-.4rem">Paste notes or an email. Start each project's part with its name — the first few words are enough, e.g. <b>${esc(example.split(':')[0])}:</b> … Lines starting with "Next", "Need to", "Please" or "Pending" become next actions; "Stage: …" moves the card.</p>
        <textarea class="px-text" rows="9" placeholder="${esc(example)}"></textarea>
        <div class="modal-actions" style="margin-top:.6rem"><button type="button" class="px-clear">Clear</button><button type="button" class="btn-primary px-read">Read notes</button></div>
        <div class="px-preview"></div>
      </div>
      <div class="panel">
        <h2>Email parser <label class="check small"><span class="switch"><input type="checkbox" class="px-on" ${/^true$/i.test(setting('EMAIL_PARSER_ON')) ? 'checked' : ''} /><span></span></span> On</label></h2>
        <p class="muted small" style="margin-top:-.4rem">Every hour it reads the new emails in the <b>${esc(ctx.parserAccount || 'company')}</b> inbox. An email is used only when it's clearly about one of our projects — the project's name (even a short form like "Mount Sinai Surgical"), its job number, or the bid's customer email is in it — and the update is added to that project. Other emails are left alone. No labels needed. Anyone else on the team can get an email in by forwarding it or CC'ing ${esc(ctx.parserAccount || 'that inbox')}.</p>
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
        toast(`Inbox checked (${r.account || 'company inbox'}): ${r.applied} email${r.applied === 1 ? '' : 's'} applied to projects`);
        onChange && onChange();
      } catch (err) { toast(err.message, true); } finally { busy(e.target, false); }
    });
    q('.px-on').addEventListener('change', async e => {
      try { await apiPost('saveSetting', { key: 'EMAIL_PARSER_ON', value: e.target.checked }); toast(e.target.checked ? 'Email parser on' : 'Email parser off'); }
      catch (err) { e.target.checked = !e.target.checked; toast(err.message, true); }
    });
    return un.length;
  }

  /** Upload limits: 35 MB a file, 50 MB per upload. Bigger → straight into the project's Drive folder. */
  const MAX_FILE_MB = 35, MAX_BATCH_MB = 50;
  function uploadOk(files, { board, project }) {
    const mb = b => b / 1048576;
    const big = files.filter(f => mb(f.size) > MAX_FILE_MB), total = files.reduce((t, f) => t + f.size, 0);
    if (!big.length && mb(total) <= MAX_BATCH_MB) return true;
    const m = modal('Too big for the site', `<div class="stack">
        <p style="margin:0">${big.length ? big.map(f => `<b>${esc(f.name)}</b> is ${mb(f.size).toFixed(0)} MB`).join('<br>') + `<br>The site takes files up to <b>${MAX_FILE_MB} MB</b>.`
          : `These files add up to <b>${mb(total).toFixed(0)} MB</b>. Upload up to <b>${MAX_BATCH_MB} MB</b> at a time.`}</p>
        <p class="muted small" style="margin:0">Big drawings and videos go straight into the project's Drive folder — they're still part of the project.</p>
        <div class="modal-actions" style="justify-content:flex-start">${project ? '<button type="button" class="btn-primary" data-drive>Open the project\'s Drive folder ↗</button>' : ''}<button type="button" data-close>OK</button></div></div>`);
    const d = $('[data-drive]', m.el);
    if (d) d.addEventListener('click', async () => {
      const w = window.open('', '_blank');
      if (w) w.opener = null;
      try {
        const r = await apiPost('dealFolder', { board, project, sub: '*' }), url = gLink(r.url);
        if (!url) { if (w) w.close(); toast('The server returned a link that is not a secure HTTPS URL.', true); return; }
        if (w) w.location = url; else location.href = url;
        m.close();
      }
      catch (err) { if (w) w.close(); toast(err.message, true); }
    });
    return false;
  }

  /** Hand a project to someone (for review / the proposal …): they become the owner and get told. The stage does not move. */
  function handOff({ board, project, row, current, team, onDone }) {
    const people = (team || []).filter(n => n && n !== current);
    const m = modal('Hand off — ' + project, `<form class="stack">
        <div class="muted small">Now: <b>${esc(current || 'Unassigned')}</b>. The new person becomes the owner and gets a notification + email. The stage stays the same.</div>
        <div class="form-group"><label>Hand to *</label><select name="to" required>${options(people, '', 'Pick a person')}</select></div>
        <div class="form-group"><label>For</label><select name="reason">${options(board === 'PM' ? ['Taking over the job', 'Site visit', 'Ordering', 'Invoicing', 'Other'] : ['Review', 'Proposal', 'Pricing', 'Takeoff', 'Other'], board === 'PM' ? 'Taking over the job' : 'Review')}</select></div>
        <div class="form-group"><label>Note (optional)</label><textarea name="note" rows="2" placeholder="What they need to know"></textarea></div>
        <div class="modal-actions"><button type="button" data-close>Cancel</button><button class="btn-primary">Hand off</button></div></form>`);
    $('form', m.el).addEventListener('submit', async e => {
      e.preventDefault();
      const f = e.target, btn = $('.btn-primary', f);
      if (!f.to.value) return toast('Pick who it goes to', true);
      try {
        busy(btn, true, 'Handing off…'); await ensureMe();
        const r = await apiPost('handOff', { board, row, name: project, to: f.to.value, reason: f.reason.value, note: f.note.value });
        toast(r.same ? 'They already own it' : `Handed to ${r.to} — they've been told`); m.close(); if (onDone) onDone();
      } catch (err) { busy(btn, false); toast(err.message, true); }
    });
  }

  /** Export (everyone) and Import with a preview (admins) for a board. */
  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    text = String(text || '').replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',' || c === ';' && !text.slice(0, 2000).includes(',')) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim()));
  }
  const IMPORT_FIELDS = {
    name: ['project', 'project name', 'name', 'title', 'deal title', 'deal - title', 'job'],
    gc: ['gc', 'gc / client', 'organization', 'deal - organization', 'organization name', 'company', 'client', 'customer company'],
    customer: ['customer name', 'contact', 'contact person', 'deal - contact person', 'person', 'person name'],
    email: ['customer email', 'email', 'person - email', 'contact email'],
    amount: ['amount', 'value', 'deal - value', 'proposal amount', 'price'],
    due: ['bid due', 'bid due date', 'due', 'due date', 'proposal due date', 'deal - proposal due date', 'expected close date'],
    stage: ['stage', 'deal - stage', 'pipeline stage'],
    status: ['status', 'deal - status', 'outcome', 'where'],
    owner: ['owner', 'estimator', 'pm', 'deal - owner', 'person working on it', 'assigned to'],
    location: ['location', 'address', 'jobsite address', 'deal - jobsite address', 'project address'],
    link: ['link', 'spreadsheet link', 'pricing sheet', 'google sheet link'],
    notes: ['notes', 'remarks', 'note', 'next actions', 'lost reason', 'deal - lost reason'],
    created: ['created', 'added', 'deal - deal created', 'deal created', 'started'],
    pdId: ['pipedrive id', 'deal - id', 'id'],
  };
  function mapImport(table) {
    const head = table[0].map(h => String(h).trim().toLowerCase());
    const col = {};
    Object.keys(IMPORT_FIELDS).forEach(k => { const i = head.findIndex(h => IMPORT_FIELDS[k].includes(h)); if (i !== -1) col[k] = i; });
    return { col, head, rows: table.slice(1).map(r => { const o = {}; Object.keys(col).forEach(k => { o[k] = String(r[col[k]] ?? '').trim(); }); return o; }).filter(o => o.name) };
  }
  function mountExportImport(el, { board, onDone }) {
    el.innerHTML = `<button type="button" class="btn" data-exp title="Download everything on this board (incl. ${board === 'PM' ? 'Finished' : 'Not doing & Completed'}) as a spreadsheet">⬇ Export</button>
      ${isAdmin() ? '<button type="button" class="btn" data-imp title="Add projects from a CSV (Pipedrive export, Excel “Save as CSV”, or our own export)">⬆ Import</button>' : ''}`;
    $('[data-exp]', el).addEventListener('click', async e => {
      const btn = e.currentTarget;
      try {
        busy(btn, true, 'Exporting…');
        const r = await apiGet('export', { board });
        const cols = Object.keys(r.rows[0] || { Project: '' }).map(k => ({ label: k, get: x => x[k] }));
        downloadCsv(`ABCO ${board === 'PM' ? 'Project Management' : 'Estimation'} — all ${todayIso()}.csv`, cols, r.rows);
        toast(`${r.rows.length} rows exported`);
      } catch (err) { toast(err.message, true); } finally { busy(btn, false); }
    });
    const imp = $('[data-imp]', el);
    if (imp) imp.addEventListener('click', () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.csv,text/csv';
      inp.addEventListener('change', async () => {
        const file = inp.files[0]; if (!file) return;
        const map = mapImport(parseCsv(await file.text()));
        if (!map.rows.length || map.col.name === undefined) return toast('No project-name column found. The first row needs headers like “Project” or “Title”.', true, 7000);
        if (map.rows.length > 500) toast('Only the first 500 rows are imported at a time', true);
        const rows = map.rows.slice(0, 500);
        let prev;
        try { prev = await apiPost('importPreview', { board, rows }); } catch (err) { return toast(err.message, true); }
        const count = a => prev.rows.filter(x => x.action === a).length;
        const used = Object.keys(map.col).map(k => `${k} ← “${map.head[map.col[k]]}”`).join(' · ');
        const m = modal(`Import into ${board === 'PM' ? 'Project Management' : 'Estimation'} — check first`, `<div class="stack">
            <div><span class="chip chip-teal">${count('Add')} new</span> <span class="chip">${count('Fill in')} fill in empty fields</span> <span class="chip chip-warn">${count('Skip')} skip</span></div>
            <div class="muted small">Columns used: ${esc(used)}. Nothing changes until you press Import. Lost → Not doing, won → Completed${board === 'PM' ? '/Finished' : ''}. Owner left blank → you.</div>
            <div class="table-wrap" style="max-height:50vh;overflow:auto"><table class="data-table"><thead><tr><th>Do</th><th>Project</th><th>GC</th><th>Stage / status</th><th>Why</th></tr></thead><tbody>
              ${rows.map((r, i) => `<tr><td><select style="min-width:6.8rem" data-i="${i}" ${prev.rows[i].action === 'Skip' ? 'disabled' : ''}>${options(prev.rows[i].action === 'Skip' ? ['Skip'] : [prev.rows[i].action, 'Skip'], prev.rows[i].action)}</select></td>
                <td>${esc(r.name)}</td><td>${esc(r.gc || '')}</td><td>${esc([r.stage, r.status].filter(Boolean).join(' · '))}</td><td class="muted small">${esc(prev.rows[i].why)}</td></tr>`).join('')}
            </tbody></table></div>
            <div class="modal-actions"><button type="button" data-close>Cancel</button><button type="button" class="btn-primary" data-go>Import</button></div></div>`, { wide: true });
        $('[data-go]', m.el).addEventListener('click', async e => {
          const choices = rows.map((r, i) => { const s = $(`[data-i="${i}"]`, m.el); return s ? s.value : 'Skip'; });
          const btn = e.currentTarget;
          try {
            busy(btn, true, 'Importing…');
            const r = await apiPost('importApply', { board, rows, choices });
            toast(`Imported: ${r.added} new, ${r.filled} fields filled, ${r.skipped} skipped`); m.close(); if (onDone) onDone();
          } catch (err) { busy(btn, false); toast(err.message, true); }
        });
      });
      inp.click();
    });
  }

  async function uploadFiles(files, { board, project, sub }) {
    let n = 0;
    if (!uploadOk(files, { board, project })) return 0;
    for (const f of files) {
      toast(`Uploading ${f.name}…`);
      const base64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f); });
      await apiPost('uploadFile', { board, project, sub, fileName: f.name, mimeType: f.type, base64 });
      n++;
    }
    return n;
  }

  /* ---------- what to do next ---------- */
  /**
   * "What to do next" — MANUAL. Only tasks people assign (or add for themselves); nothing is made up.
   * Your own list: drag (or ↑ ↓) to put it in your order, ✓ to complete. "Whole team" shows everyone's lists.
   */
  function mountNextUp(container, { board = '', title = 'What to do next', limit = 12 } = {}) {
    const st = container._nx || (container._nx = { scope: 'me', all: false });
    let items = [];
    const saveOrder = () => apiPost('nextOrder', { ids: items.map(it => it.id) }).catch(err => toast(err.message, true));
    const row = (it, i, mine) => {
      const d = it.due ? dueInfo(it.due) : null;
      const cls = it.late ? 'nx-hot' : it.today ? 'nx-warm' : '';
      return `<div class="nx-item ${cls}" data-i="${i}" ${mine ? 'draggable="true"' : ''}>
        ${mine ? '<span class="nx-grip" title="Drag to reorder">⋮⋮</span>' : ''}<span class="nx-rank">${i + 1}</span>
        <div class="nx-main"><div class="nx-title">${esc(it.text)}</div>
          <div class="nx-meta">${d ? `<span class="${it.late ? 'due-over' : it.today ? 'due-soon' : ''}">${esc(it.late ? 'Overdue · ' + d.label : d.label)}</span>` : '<span>No due date</span>'}
            ${it.project ? ` · <b>${projectLink(it.project, it.board)}</b>` : ''}${it.from && norm(it.from) !== norm(it.who) ? ' · from ' + esc(it.from) : ''}
            ${it.priority && it.priority !== 'Normal' ? `<span class="chip chip-warn">${esc(it.priority)}</span>` : ''}${it.repeat ? `<span class="chip">↻ ${esc(it.repeat)}</span>` : ''}</div>
          ${canRemoveTask(it) ? '<div class="nx-links" style="display:flex;gap:.8rem;margin-top:.25rem;font-size:.8rem"><button type="button" class="link-btn nx-edit" title="Change the task, person, date or priority">✏️ Edit</button><button type="button" class="link-btn nx-remove" title="Not needed any more: take it off the list">🗑️ Remove</button></div>' : ''}</div>
        ${mine ? `<div class="nx-acts"><button type="button" class="btn-icon nx-up" title="Move up" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" class="btn-icon nx-down" title="Move down" ${i === items.length - 1 ? 'disabled' : ''}>↓</button>` : '<div class="nx-acts">'}
        ${mine || norm(it.who) === norm(me()) ? '<button type="button" class="btn-sm nx-done" title="Finished: mark it done">✓ Done</button>' : ''}
</div></div>`;
    };
    const paint = () => {
      const mine = st.scope === 'me', list = $('.nx-list', container);
      if (!items.length) {
        list.innerHTML = `<div class="muted">${mine ? 'Nothing on your list. Add a task, or someone can assign you one.' : 'No open tasks on the team.'}</div>`;
        return;
      }
      const shown = st.all ? items : items.slice(0, limit);
      if (mine) list.innerHTML = shown.map((it, i) => row(it, i, true)).join('');
      else {
        let who = '';
        list.innerHTML = shown.map((it, i) => (it.who !== who ? `<div class="nx-person">${avatar((who = it.who))} ${esc(it.who)}</div>` : '') + row(it, i, false)).join('');
      }
      if (items.length > limit && !st.all) list.insertAdjacentHTML('beforeend', `<button type="button" class="link-btn nx-more">Show all ${items.length}</button>`);
      const more = $('.nx-more', container); if (more) more.addEventListener('click', () => { st.all = true; paint(); });
      $$('.nx-done', list).forEach(b => b.addEventListener('click', async () => {
        const it = shown[+b.closest('[data-i]').dataset.i];
        if (await completeTask(it.id, { text: it.text, assignedBy: it.from, repeat: it.repeat })) { items = items.filter(x => x !== it); paint(); container.dispatchEvent(new CustomEvent('tasks-changed', { detail: { id: it.id } })); }
      }));
      $$('.nx-edit', list).forEach(b => b.addEventListener('click', async () => {
        const it = shown[+b.closest('[data-i]').dataset.i];
        if (await editTask(it)) { draw(); container.dispatchEvent(new CustomEvent('tasks-changed', { detail: { id: it.id } })); }
      }));
      $$('.nx-remove', list).forEach(b => b.addEventListener('click', async () => {
        const it = shown[+b.closest('[data-i]').dataset.i];
        if (await removeTask(it.id, { text: it.text, repeat: it.repeat })) { items = items.filter(x => x !== it); paint(); container.dispatchEvent(new CustomEvent('tasks-changed', { detail: { id: it.id } })); }
      }));
      if (!mine) return;
      const move = (from, to) => { if (to < 0 || to >= items.length || from === to) return; const [it] = items.splice(from, 1); items.splice(to, 0, it); paint(); saveOrder(); };
      $$('.nx-up', list).forEach(b => b.addEventListener('click', () => { const i = +b.closest('[data-i]').dataset.i; move(i, i - 1); }));
      $$('.nx-down', list).forEach(b => b.addEventListener('click', () => { const i = +b.closest('[data-i]').dataset.i; move(i, i + 1); }));
      let dragFrom = -1;
      $$('.nx-item', list).forEach(el => {
        el.addEventListener('dragstart', e => { dragFrom = +el.dataset.i; el.classList.add('nx-dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', el.dataset.i); } catch (x) { /* ok */ } });
        el.addEventListener('dragend', () => { el.classList.remove('nx-dragging'); $$('.nx-over', list).forEach(x => x.classList.remove('nx-over')); });
        el.addEventListener('dragover', e => { e.preventDefault(); $$('.nx-over', list).forEach(x => x.classList.remove('nx-over')); el.classList.add('nx-over'); });
        el.addEventListener('drop', e => { e.preventDefault(); const to = +el.dataset.i; if (dragFrom > -1) move(dragFrom, to); dragFrom = -1; });
      });
    };
    const draw = async () => {
      container.innerHTML = `<div class="nx-head"><h2>${esc(title)}</h2>
          <div class="nx-tools"><div class="seg" style="margin:0"><button type="button" data-s="me" class="${st.scope === 'me' ? 'on' : ''}">Mine</button><button type="button" data-s="team" class="${st.scope === 'team' ? 'on' : ''}">Whole team</button></div>
          <button type="button" class="btn-sm nx-add">+ Add</button></div></div>
        <div class="muted small nx-hint">${st.scope === 'me' ? 'Your tasks, in your order. Drag or use ↑ ↓ to reorder. ✓ Done when it\'s finished, Edit to change it, Remove if it\'s not needed.' : 'Everyone\'s open tasks.'}</div>
        <div class="nx-list"><div class="muted small">Loading…</div></div>`;
      $$('[data-s]', container).forEach(b => b.addEventListener('click', () => { st.scope = b.dataset.s; st.all = false; draw(); }));
      $('.nx-add', container).addEventListener('click', () => reminderForm({
        team: teamCache.length ? teamCache : [{ name: me() }], preset: { assignedTo: me() }, onSaved: () => draw(),
      }));
      try { items = (await apiGet('nextup', { scope: st.scope, board })).items || []; }
      catch (err) { $('.nx-list', container).innerHTML = `<div class="muted small">${esc(err.message)}</div>`; return; }
      paint();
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
      <tbody>${list.map((r, i) => `<tr data-i="${i}">${cols.map(x => `<td data-label="${esc(x.label)}" class="${x.num ? 'num' : ''} ${x.cls || ''}">${x.html ? x.html(r) : esc(x.get(r) ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`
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
    const q = v => {
      let t = String(v ?? '').replace(/[\r\n]/g, ' ');
      if (/^\s*[=+\-@]/.test(t)) t = "'" + t;
      return /[",]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    };
    const csv = [cols.map(c => q(c.label)).join(','), ...rows.map(r => cols.map(c => q(c.csv ? c.csv(r) : c.get(r))).join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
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


  /* =====================================================================
   * TEAM CHAT — shared pieces (chat page, and the chat in every project pop-up)
   * Tokens in a message: @Name, #[Project name], [task:R123]
   * ===================================================================== */
  function chatHtml(text, { team = teamCache.map(t => t.name), tasks = {} } = {}) {
    let h = esc(text);
    h = h.replace(/\[task:([A-Za-z0-9]+)\]/g, (m, id) => {
      const t = tasks[id];
      if (!t) return '';
      const di = dueInfo(t.due, t.status === 'Open');
      return `<span class="chat-task ${t.status === 'Done' ? 'done' : ''}" data-task="${esc(id)}">📌 <b>${esc(t.text)}</b> → ${esc(t.assignedTo)}
        ${t.status === 'Done' ? `<span class="ok-text">✓ done${t.completedBy ? ' by ' + esc(t.completedBy) : ''}</span>${t.doneNote ? ` “${esc(t.doneNote)}”` : ''}` : `<span class="${di.cls}">${esc(di.label)}</span>`}
        ${t.status === 'Open' && t.assignedTo === me() ? `<button type="button" class="btn-sm chat-done" data-task="${esc(id)}">✓ Complete</button>` : ''}</span>`;
    });
    h = h.replace(/#\[([^\]]+)\]/g, (m, p) => `<span class="chat-proj">#${projectLink(p.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"'))}</span>`);
    const names = [...team, 'everyone', 'team', 'all'].filter(Boolean).sort((a, b) => b.length - a.length);
    if (names.length) {
      const re = new RegExp('@(' + names.map(n => esc(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')(?![A-Za-z])', 'gi');
      h = h.replace(re, (m, n) => `<span class="chat-at ${n.toLowerCase() === String(me()).toLowerCase() ? 'me' : ''}">@${n}</span>`);
    }
    h = h.replace(/(https?:\/\/[^\s<]+)/g, u => `<a href="${u}" target="_blank" rel="noopener">${u.length > 60 ? u.slice(0, 57) + '…' : u}</a>`);
    return h.replace(/\n/g, '<br>');
  }
  function wireChatTasks(root, onChange) {
    $$('.chat-done', root).forEach(b => b.addEventListener('click', async e => {
      e.stopPropagation();
      if (await completeTask(b.dataset.task, {})) onChange && onChange();
    }));
  }
  const initials = n => String(n || '?').split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase();
  const avatarHue = n => [...String(n || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  function avatar(n) { return `<span class="avatar" style="--h:${avatarHue(n)}" title="${esc(n)}">${esc(initials(n))}</span>`; }

  /** A message box with @person and #project pickers and a 📌 task button. */

  /* The report as a clean document (screen and print): sections, a card per person, real tables only where they help. */
  const siteUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '');
  const REP_SECTIONS = ['SUMMARY', 'AT A GLANCE', 'BIDS & JOBS THIS WEEK', 'BY PERSON', 'PROJECT MANAGEMENT', 'EMAIL REPLIES', 'NEEDS ATTENTION'];
  function reportDoc(data) {
    const rows = data.map(r => r.map(c => clean(c)));
    const filledOf = r => r.filter(Boolean).length;
    const isHead = r => filledOf(r) === 1 && r[0] && r[0] === r[0].toUpperCase() && /[A-Z]{2}/.test(r[0]);
    // 1. read the report into its parts
    const weekRow = rows.find(r => r[0] === 'Week:') || [];
    const week = (weekRow[1] || '').replace(/→/g, '–'), made = weekRow.slice(2).filter(Boolean).join(' ');
    const R = { summary: [], glance: [], byPerson: [], persons: [], pm: { stats: [], list: [] }, bids: { stats: [], list: [] }, email: { stats: [], list: [] }, attention: { stats: [], list: [] } };
    let sec = '', cur = null, lastKey = '';
    rows.forEach(r => {
      if (!filledOf(r) || r[0] === 'Week:' || /TEAM WEEKLY REPORT/.test(r[0])) return;
      if (isHead(r)) {
        sec = REP_SECTIONS.includes(r[0]) ? r[0] : 'PERSON';
        if (sec === 'PERSON') { const [nm, team] = r[0].split(' — '); cur = { name: (nm || '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()), team: team ? team.charAt(0) + team.slice(1).toLowerCase() : '', worked: [], more: '', lists: [], idle: false }; R.persons.push(cur); }
        return;
      }
      if (sec === 'SUMMARY') R.summary.push(r[0]);
      else if (sec === 'AT A GLANCE') { if (r[0]) R.glance.push(r.slice(0, 4)); }
      else if (sec === 'BY PERSON') { if (r[0] !== 'Person') R.byPerson.push(r); }
      else if (sec === 'PERSON') {
        if (r[0] === 'Worked on:') { const m = r[1].match(/\s*… \+(\d+) more$/); cur.more = m ? m[1] : ''; cur.worked = r[1].replace(/\s*… \+\d+ more$/, '').split(' · ').filter(x => x && x !== '—'); }
        else if (/:$/.test(r[0])) { lastKey = r[0].slice(0, -1); cur.lists.push({ title: lastKey, count: r[1], items: [] }); }
        else if (/No activity/.test(r[0])) cur.idle = true;
        else if (cur.lists.length) cur.lists[cur.lists.length - 1].items.push([r[0], r.slice(1).filter(Boolean).join(' ')]);
      } else {
        const box = sec === 'BIDS & JOBS THIS WEEK' ? R.bids : sec === 'PROJECT MANAGEMENT' ? R.pm : sec === 'EMAIL REPLIES' ? R.email : R.attention;
        if (r[0]) { for (let k = 0; k < r.length; k += 2) if (r[k]) box.stats.push([r[k], r[k + 1] || '0']); }
        else box.list.push(r.slice(1).filter(Boolean));
      }
    });
    const g = label => R.glance.find(x => x[0] === label) || [label, '0', '0', ''];
    const chg = c => { const up = /↑/.test(c), down = /↓/.test(c); return `<span class="rep-chg ${up ? 'up' : down ? 'down' : ''}">${esc(c === '=' ? 'same' : c.replace('↑', '▲').replace('↓', '▼'))}</span>`; };
    const initials = n => n.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
    const hue = n => { let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
    const per = {}; R.byPerson.forEach(r => { per[norm(r[0])] = r; });
    const maxAct = Math.max(1, ...R.byPerson.map(r => Number(r[2]) || 0));
    const ontime = g('Finished on time')[1];
    // 2. draw it
    const kpis = [['Actions logged', g('Actions logged')], ['Updates in chat', g('Updates posted in chat')], ['Bid / job moves', g('Bid / job moves')], ['Proposals sent', g('Proposals sent')],
      ['Tasks finished', g('Tasks finished'), ontime && ontime !== '—' ? ontime + ' on time' : ''], ['Emails answered', g('Emails answered / linked')], ['Jobs updated', g('Jobs updated')]];
    const statTiles = (list, warn) => `<div class="rep-stats">${list.map(([lab, val]) => { const n = Number(String(val).replace(/[^\d.]/g, '')) || 0; return `<div class="${warn && n > 0 && warn.test(lab) ? 'warn' : ''}"><b>${esc(val)}</b><span>${esc(lab)}</span></div>`; }).join('')}</div>`;
    const daysBadge = t => { const m = String(t).match(/\((\d+) days?\)/); if (!m) return esc(t); const d = +m[1]; return `${esc(t.replace(/\s*\(\d+ days?\)/, ''))} <span class="rep-badge ${d >= 21 ? 'bad' : d >= 10 ? 'warn' : ''}">${d} days</span>`; };
    const personCard = p => {
      const r = per[norm(p.name)] || [];
      const nums = [['Actions', r[2]], ['Updates', r[3]], ['Notes', r[4]], ['Moves', r[5]], ['Proposals', r[6]], ['Tasks done', r[7]], ['Files', r[8]], ['Emails', r[9]]].filter(x => Number(x[1]));
      return `<article class="rep-person ${p.idle ? 'idle' : ''}">
        <header><span class="rep-av" style="background:hsl(${hue(p.name)} 55% 88%);color:hsl(${hue(p.name)} 50% 28%)">${esc(initials(p.name))}</span>
          <div><h3>${esc(p.name)}</h3><span class="muted small">${esc(p.team)}</span></div>
          ${nums.length ? `<div class="rep-pnums">${nums.map(x => `<span><b>${esc(x[1])}</b>${esc(x[0])}</span>`).join('')}</div>` : ''}</header>
        ${p.idle ? '<p class="muted rep-idle">No activity logged on the site this week.</p>' : ''}
        ${p.worked.length ? `<div class="rep-kv"><b>Worked on</b><div class="rep-chips">${p.worked.map(x => `<span>${esc(x)}</span>`).join('')}${p.more ? `<span class="rep-more">+${esc(p.more)} more</span>` : ''}</div></div>` : ''}
        ${p.lists.map(l => `<div class="rep-kv ${/Overdue/.test(l.title) ? 'late' : ''}"><b>${esc(l.title)}${l.count ? (/^\d/.test(l.count) && l.count.length < 12 ? ` <span class="rep-count">${esc(l.count)}</span>` : ` <span class="rep-note">${esc(l.count)}</span>`) : ''}</b>
          <ul class="rep-list">${l.items.map(x => `<li><span class="rep-when ${/late/.test(x[0]) || /Overdue/.test(l.title) ? 'late' : ''}">${esc(x[0])}</span><span>${esc(x[1])}</span></li>`).join('')}</ul></div>`).join('')}
      </article>`;
    };
    const byWho = {}; R.attention.list.forEach(x => { (byWho[x[0]] = byWho[x[0]] || []).push(x); });
    return `<div class="report-doc">
      <header class="rep-top">
        <img src="logo-light.webp" alt="ABCO Glazing" class="rep-logo" onerror="this.remove()" />
        <div class="rep-top-txt"><div class="rep-kicker">Team Weekly Report</div><div class="rep-title">${esc(week)}</div><div class="rep-made">${esc(made)}</div></div>
      </header>
      <section class="rep-kpis">${kpis.map(([lab, x, sub]) => `<div><span class="rep-kl">${esc(lab)}</span><b>${esc(x[1])}</b>${sub ? `<span class="rep-ks">${esc(sub)}</span>` : ''}${chg(x[3] || '')}</div>`).join('')}</section>
      ${R.summary.length ? `<section class="rep-summary"><h2 class="rep-h2">This week in short</h2><ul>${R.summary.map(t => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''}
      <h2 class="rep-h2">This week against last week</h2>
      <div class="rep-scroll"><table class="rep-table"><thead><tr><th></th><th>This week</th><th>Last week</th><th>Change</th></tr></thead>
        <tbody>${R.glance.filter(x => x[0]).map(x => `<tr><td class="rep-first">${esc(x[0])}</td><td><b>${esc(x[1])}</b></td><td class="muted">${esc(x[2])}</td><td>${x[3] ? chg(x[3]) : ''}</td></tr>`).join('')}</tbody></table></div>
      ${R.bids.stats.length ? `<h2 class="rep-h2">Bids &amp; jobs this week</h2>${statTiles(R.bids.stats)}
        ${R.bids.list.length ? `<ul class="rep-rows rep-bids">${R.bids.list.map(x => `<li><span><span class="rep-badge ${/Won|Completed/.test(x[0]) ? 'good' : /Not doing/.test(x[0]) ? 'bad' : /Proposal/.test(x[0]) ? 'info' : ''}">${esc(x[0])}</span></span><b>${esc(x[1] || '')}</b><span class="muted">${esc(x[2] || '')}</span></li>`).join('')}</ul>` : ''}` : ''}
      <h2 class="rep-h2">By person</h2>
      <div class="rep-scroll"><table class="rep-table rep-byp"><thead><tr><th>Person</th><th>Team</th><th class="rep-barh">Actions</th><th>Updates</th><th>Moves</th><th>Proposals</th><th>Tasks done</th><th>Files</th><th>Emails</th></tr></thead>
        <tbody>${R.byPerson.map(r => `<tr><td class="rep-first">${esc(r[0])}</td><td class="muted">${esc(r[1])}</td>
          <td class="rep-bar"><span style="width:${Math.round((Number(r[2]) || 0) / maxAct * 100)}%"></span><b>${esc(r[2] || '0')}</b></td>
          <td>${esc(r[3])}</td><td>${esc(r[5])}</td><td>${esc(r[6])}</td><td>${esc(r[7])}</td><td>${esc(r[8])}</td><td>${esc(r[9])}</td></tr>`).join('')}</tbody></table></div>
      <h2 class="rep-h2">Each person</h2>
      <div class="rep-people">${R.persons.map(personCard).join('')}</div>
      <h2 class="rep-h2">Project management</h2>
      ${statTiles(R.pm.stats, /no update/i)}
      ${R.pm.list.length ? `<ul class="rep-rows">${R.pm.list.map(x => `<li><b>${esc(x[0])}</b><span class="muted">${esc(x[1] || '')}</span><span>${daysBadge(x[2] || '')}</span></li>`).join('')}</ul>` : ''}
      <h2 class="rep-h2">Email replies</h2>
      ${statTiles(R.email.stats, /over 1 day/i)}
      <h2 class="rep-h2">Needs attention</h2>
      ${statTiles(R.attention.stats, /overdue|past due|no update/i)}
      ${Object.keys(byWho).length ? `<div class="rep-attn">${Object.keys(byWho).map(w => `<div class="rep-attn-p"><b>${esc(w)}</b><ul>${byWho[w].map(x => `<li><span>${esc(x[1] || '')}</span><span class="rep-badge bad">${esc((x[2] || '').replace(/^due /, 'was due '))}</span></li>`).join('')}</ul></div>`).join('')}</div>` : ''}
      <footer class="rep-foot">ABCO Glazing · Team Weekly Report · ${esc(week)} · <a href="${esc(siteUrl())}tracking.html">${esc(siteUrl().replace(/^https?:\/\//, ''))}tracking.html</a></footer></div>`;
  }

  /* ---------- projects named in a message (same rules as the server, Dec 16) ---------- */
  const LINK_STOP = new Set(('glass glazing glazed storefront storefronts window windows door doors curtain wall walls railing railings project projects bid bids rfq rfp itb ' +
    'div division the and of at for to in on a an new building bldg phase ph ct nj ny pa ri de ma md hi ga fl inc llc corp co renovation renovations reno ' +
    'alterations additions fit out fitout interior exterior replacement estimate install installation scope work works quote quotes pricing copy rebid ' +
    'shower showers mirror mirrors enclosures partition partitions aluminum package st street ave avenue rd road blvd dr drive ln lane ' +
    'with from about sent send sending received working done waiting reviewed review follow up followed email emails i we our is was it this that').split(' '));
  const LINK_COMMON = new Set(('express motion choice basis space public prime extra multi adjusted sliding provident margin storage urban water east north south west ' +
    'crunch flagship dollar savers indiana window glass citadel burlington seaport somers spark kwiki tommy ivy pack').split(' '));
  const linkTokens = v => String(v || '').toLowerCase().replace(/['’]s\b/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(w => w && !LINK_STOP.has(w));
  let linkIdx = null, linkFor = null;
  /** [{ name, board, phrase }] — projects a message names without #. phrase = the words as typed, to turn into a #link. */
  function findProjects(text, list) {
    if (linkFor !== list) {
      linkFor = list; linkIdx = { idx: {}, first: {} };
      (list || []).forEach(p => { const toks = linkTokens(String(p.name).split(/[:(\n]/)[0]); if (!toks.length) return; (linkIdx.idx[toks[0]] = linkIdx.idx[toks[0]] || []).push({ name: p.name, board: p.board, toks }); linkIdx.first[toks[0]] = (linkIdx.first[toks[0]] || 0) + 1; });
    }
    const raw = String(text || '').replace(/#\[[^\]]+\]/g, ' ').replace(/\[task:[^\]]+\]/g, ' '), t = linkTokens(raw), out = [], seen = new Set();
    for (let i = 0; i < t.length; i++) {
      const cands = linkIdx.idx[t[i]]; if (!cands) continue;
      let best = 0, hits = [];
      cands.forEach(c => {
        let n = 0; while (n < c.toks.length && t[i + n] === c.toks[n]) n++;
        const capital = () => { const m = raw.match(new RegExp('(?:^|[^A-Za-z0-9])(' + c.toks[0] + ')(?![a-z0-9])', 'i')); return !!m && /[A-Z]/.test(m[1].charAt(0)); };
        const ok = (n >= 2 && c.toks.slice(0, n).join('').length >= 6) || (n === 1 && c.toks[0].length >= 5 && linkIdx.first[c.toks[0]] === 1 && !LINK_COMMON.has(c.toks[0]) && !/^\d+$/.test(c.toks[0]) && capital());
        if (!ok) return;
        if (n > best) { best = n; hits = [c]; } else if (n === best) hits.push(c);
      });
      if (!hits.length) continue;
      const exact = hits.filter(c => c.toks.length === best), pick = hits.length === 1 ? hits[0] : exact.length === 1 ? exact[0] : null;
      if (pick && !seen.has(pick.name)) {
        seen.add(pick.name);
        const re = new RegExp(pick.toks.slice(0, best).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join("(?:['’]s)?[^A-Za-z0-9]+(?:[A-Za-z]{1,6}[^A-Za-z0-9]+)?") + "(?:['’]s)?", 'i');
        const m = raw.match(re);
        out.push({ name: pick.name, board: pick.board, phrase: m ? m[0] : '' });
      }
      if (pick) i += best - 1;
    }
    return out;
  }
  /** A file shared in chat: icon, name, size, a small preview for pictures and PDFs, and the project it went to. */
  function attHtml(a) {
    if (!a || !a.u) return '';
    const url = safeUrl(a.u); if (!url) return '';
    const kb = Number(a.k) || 0, size = kb >= 1024 ? (kb / 1024).toFixed(1) + ' MB' : kb + ' KB';
    const ico = /^image\//.test(a.m) ? '🖼' : /pdf/.test(a.m) ? '📄' : /sheet|excel|csv/.test(a.m) ? '📊' : /word|document/.test(a.m) ? '📝' : /zip|compressed/.test(a.m) ? '🗜' : '📎';
    const thumb = a.id && /^[\w-]{10,}$/.test(a.id) && /^image\/|pdf/.test(a.m) ? `<img class="att-thumb" loading="lazy" alt="" src="https://drive.google.com/thumbnail?id=${encodeURIComponent(a.id)}&sz=w360" onerror="this.remove()" />` : '';
    return `<div class="att-card"><a href="${esc(gLink(url))}" target="_blank" rel="noopener noreferrer">${thumb}<span class="att-row"><span class="att-ico">${ico}</span><span class="att-name">${esc(a.n || 'File')}</span><span class="muted small">${esc(size)}</span></span></a>
      ${a.p ? `<div class="muted small att-proj">saved to ${projectLink(a.p, a.b || undefined)}</div>` : ''}</div>`;
  }
  /** Small "about" chips under an update: the projects it names (so you can see what it counted for). */
  const linksHtml = links => (links || []).length ? `<div class="msg-links">${links.map(l => `<span class="chip">↳ ${projectLink(l.name, l.board || undefined)}</span>`).join('')}</div>` : '';

  function mountComposer(container, { channel, project = '', board = '', getProjects = () => [], placeholder = 'Write a message…', onSent, onSending, onFailed, extra = () => ({}) }) {
    container.innerHTML = `<div class="composer">
        <div class="cmp-pop hidden"></div>
        <div class="cmp-files hidden"></div>
        <div class="cmp-nudge hidden"></div>
        <textarea rows="1" placeholder="${esc(placeholder)}"></textarea>
        <input type="file" class="cmp-file-in" multiple hidden />
        <div class="cmp-bar">
          <button type="button" class="icon-btn cmp-at" title="Mention a person">@</button>
          <button type="button" class="icon-btn cmp-hash" title="Link a project">#</button>
          <button type="button" class="icon-btn cmp-task" title="Give someone a task">📌</button>
          <button type="button" class="icon-btn cmp-clip" title="Attach a file (or drop / paste it here)">📎</button>
          <span class="cmp-labels" role="group" aria-label="Start with">${['Working on', 'Done', 'Waiting on'].map(l => `<button type="button" class="chip cmp-label" data-l="${l}">${l}</button>`).join('')}</span>
          <span class="muted small cmp-hint">Enter to send · Shift+Enter for a new line</span>
          <button type="button" class="btn-primary btn-sm cmp-send">Send</button>
        </div></div>`;
    const ta = $('textarea', container), pop = $('.cmp-pop', container);
    let pick = null;   // {type, start, items, i}
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; };
    const close = () => { pick = null; pop.classList.add('hidden'); };
    const show = () => {
      if (!pick || !pick.items.length) return close();
      pop.innerHTML = pick.items.slice(0, 8).map((x, i) => `<button type="button" class="cmp-item ${i === pick.i ? 'on' : ''}" data-i="${i}">${pick.type === '@' ? avatar(x.label) : '<span class="muted">#</span>'} ${esc(x.label)}${x.sub ? ` <span class="muted small">${esc(x.sub)}</span>` : ''}</button>`).join('');
      pop.classList.remove('hidden');
      $$('.cmp-item', pop).forEach(b => b.addEventListener('mousedown', e => { e.preventDefault(); choose(+b.dataset.i); }));
    };
    const choose = i => {
      const x = pick.items[i]; if (!x) return;
      const before = ta.value.slice(0, pick.start), after = ta.value.slice(ta.selectionStart);
      const ins = pick.type === '@' ? '@' + x.label + ' ' : '#[' + x.label + '] ';
      ta.value = before + ins + after;
      const pos = (before + ins).length; ta.setSelectionRange(pos, pos); ta.focus(); close(); grow();
    };
    const look = () => {
      const upto = ta.value.slice(0, ta.selectionStart);
      const m = upto.match(/(^|\s)([@#])([^\s@#\[\]]{0,30}(?: [^\s@#\[\]]{1,20}){0,3})$/);
      if (!m) return close();
      const q = norm(m[3]), type = m[2];
      const items = type === '@'
        ? ['everyone', ...teamCache.map(t => t.name)].filter(n => !q || norm(n).includes(q)).map(n => ({ label: n, sub: n === 'everyone' ? 'tell the whole team' : '' }))
        : getProjects().filter(p => !q || norm(p.name).includes(q)).slice(0, 30).map(p => ({ label: p.name, sub: p.board === 'PM' ? 'Project Mgmt' : 'Estimation' }));
      pick = { type, start: upto.length - m[3].length - 1, items, i: 0 };
      show();
    };
    // files waiting to be sent, and the project they go to
    const tray = $('.cmp-files', container), nudge = $('.cmp-nudge', container), fileIn = $('.cmp-file-in', container);
    let files = [], attachTo = project || '', attachTouched = !!project;
    const MAXMB = 35;
    const projList = () => getProjects() || [];
    const guessProject = () => { const tag = ta.value.match(/#\[([^\]]+)\]/); if (tag) return tag[1]; const f = findProjects(ta.value, projList()); return f.length === 1 ? f[0].name : ''; };
    function drawTray() {
      if (!files.length) { tray.classList.add('hidden'); tray.innerHTML = ''; return; }
      if (!attachTouched) attachTo = guessProject();
      const listId = 'cmpProj' + Math.random().toString(36).slice(2, 7);
      tray.innerHTML = `${files.map((f, i) => `<span class="cmp-file">📎 ${esc(f.name)} <span class="muted small">${f.size >= 1048576 ? (f.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(f.size / 1024)) + ' KB'}</span>
          <button type="button" class="icon-btn" data-rm="${i}" title="Remove">✕</button></span>`).join('')}
        ${project ? `<span class="muted small">→ saved to ${esc(project)}</span>` : channel.indexOf('dm:') === 0 && !attachTouched ? `<label class="small cmp-proj">Save to project <input list="${listId}" value="${esc(attachTo)}" placeholder="No project — stays in this chat" /></label>`
          : `<label class="small cmp-proj">Save to project <input list="${listId}" value="${esc(attachTo)}" placeholder="No project (Team chat files)" /></label>`}
        <datalist id="${listId}">${projList().map(p => `<option value="${esc(p.name)}">${p.board === 'PM' ? 'Project Mgmt' : 'Estimation'}</option>`).join('')}</datalist>`;
      tray.classList.remove('hidden');
      $$('[data-rm]', tray).forEach(b => b.addEventListener('click', () => { files.splice(+b.dataset.rm, 1); drawTray(); }));
      const inp = $('.cmp-proj input', tray);
      if (inp) inp.addEventListener('input', () => { attachTo = inp.value; attachTouched = true; });
    }
    function addFiles(list) {
      [...(list || [])].forEach(f => {
        if (f.size > MAXMB * 1048576) return toast(`${f.name} is over ${MAXMB} MB — put it straight into the project's Drive folder`, true);
        files.push(f);
      });
      drawTray();
    }
    $('.cmp-clip', container).addEventListener('click', () => fileIn.click());
    fileIn.addEventListener('change', () => { addFiles(fileIn.files); fileIn.value = ''; });
    container.addEventListener('dragover', e => { if ([...(e.dataTransfer.types || [])].includes('Files')) { e.preventDefault(); container.classList.add('drop-on'); } });
    container.addEventListener('dragleave', () => container.classList.remove('drop-on'));
    container.addEventListener('drop', e => { if (e.dataTransfer.files.length) { e.preventDefault(); container.classList.remove('drop-on'); addFiles(e.dataTransfer.files); } });
    ta.addEventListener('paste', e => {
      const pasted = [...((e.clipboardData && e.clipboardData.files) || [])];
      if (pasted.length) { e.preventDefault(); addFiles(pasted.map((f, i) => f.name && f.name !== 'image.png' ? f : new File([f], `Screenshot ${new Date().toLocaleString('en-US').replace(/[/:,]/g, '-')}${i ? ' ' + i : ''}.png`, { type: f.type }))); }
    });
    // "Working on / Done / Waiting on": start the message the way people already write their updates
    $$('.cmp-label', container).forEach(b => b.addEventListener('click', () => {
      const v = ta.value.replace(/^(Working on|Done|Waiting on):\s*/i, '');
      ta.value = b.dataset.l + ': ' + v; ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); grow(); checkNudge();
    }));
    // a project named without #: offer to link it (one click), never required
    const checkNudge = debounce(() => {
      if (project) return nudge.classList.add('hidden');
      const hit = findProjects(ta.value, projList()).find(x => x.phrase);
      if (!hit) { nudge.classList.add('hidden'); nudge.innerHTML = ''; }
      else {
        nudge.innerHTML = `<button type="button" class="link-btn">Link “${esc(hit.phrase.trim())}” to <b>${esc(hit.name)}</b>?</button>`;
        nudge.classList.remove('hidden');
        $('button', nudge).addEventListener('mousedown', e => { e.preventDefault(); ta.value = ta.value.replace(hit.phrase.trim(), '#[' + hit.name + ']'); nudge.classList.add('hidden'); grow(); ta.focus(); });
      }
      if (files.length && !attachTouched) drawTray();
    }, 350);
    ta.addEventListener('input', () => { grow(); look(); checkNudge(); });
    ta.addEventListener('click', look);
    ta.addEventListener('blur', () => setTimeout(close, 150));
    ta.addEventListener('keydown', e => {
      if (pick && !pop.classList.contains('hidden')) {
        if (e.key === 'ArrowDown') { e.preventDefault(); pick.i = Math.min(pick.items.length - 1, pick.i + 1); return show(); }
        if (e.key === 'ArrowUp') { e.preventDefault(); pick.i = Math.max(0, pick.i - 1); return show(); }
        if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); return choose(pick.i); }
        if (e.key === 'Escape') { e.preventDefault(); return close(); }
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
    const insert = t => { const p = ta.selectionStart; ta.value = ta.value.slice(0, p) + t + ta.value.slice(p); ta.setSelectionRange(p + t.length, p + t.length); ta.focus(); look(); };
    $('.cmp-at', container).addEventListener('click', () => insert((/\S$/.test(ta.value.slice(0, ta.selectionStart)) ? ' ' : '') + '@'));
    $('.cmp-hash', container).addEventListener('click', () => insert((/\S$/.test(ta.value.slice(0, ta.selectionStart)) ? ' ' : '') + '#'));
    $('.cmp-task', container).addEventListener('click', () => {
      const tag = ta.value.match(/#\[([^\]]+)\]/);
      const who = (ta.value.match(/@([A-Za-z][A-Za-z ]{1,25})/) || [])[1];
      const person = who && teamCache.find(t => norm(who).startsWith(norm(t.name)));
      reminderForm({ project: project || (tag ? tag[1] : ''), projects: getProjects().map(p => p.name),
        preset: { text: ta.value.replace(/#\[([^\]]+)\]/g, '$1').replace(/@\S+\s?/g, '').trim(), assignedTo: person ? person.name : '' },
        chatChannel: channel, onSaved: () => { ta.value = ''; grow(); onSent && onSent(); } });
    });
    let sending = false;
    const toB64 = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f); });
    async function sendFiles(text) {
      const btn = $('.cmp-send', container), dest = clean(attachTo);
      if (dest && !project && !projList().some(p => norm(p.name) === norm(dest))) { toast('Pick the project from the list, or leave it empty', true); return; }
      sending = true;
      try {
        busy(btn, true, 'Uploading…');
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          await apiPost('chatSend', { ...(i ? {} : extra()), channel, text: i ? '' : text, attachTo: project || dest, file: { fileName: f.name, mimeType: f.type || 'application/octet-stream', base64: await toB64(f) } });
        }
        files = []; attachTouched = !!project; attachTo = project || ''; drawTray(); ta.value = ''; grow(); nudge.classList.add('hidden');
        onSent && onSent();
      } catch (err) { toast(err.message, true); }
      finally { busy(btn, false); sending = false; }
    }
    async function send() {
      const text = ta.value.trim();
      if (sending) return;
      if (files.length) return sendFiles(text);
      if (!text) return;
      if (onSending) return sendQuick(text);
      sending = true;
      nudge.classList.add('hidden');
      const btn = $('.cmp-send', container);
      try { busy(btn, true, '…'); await apiPost('chatSend', { ...extra(), channel, text }); ta.value = ''; grow(); onSent && onSent(); }
      catch (err) { toast(err.message, true); }
      finally { busy(btn, false); sending = false; }
    }
    // The chat page (onSending) shows the message straight away. Messages go to the server one after the other behind it, so
    // you can keep typing; one that fails stays on the page with a "Try again" (go).
    let line = [], going = false;
    function sendQuick(text) {
      const load = { ...extra(), channel, text }, id = onSending(text, load), x = { text, id, load };
      ta.value = ''; grow(); nudge.classList.add('hidden');
      // one is on its way already: this one waits its turn to be saved, but the others see it now
      x.go = () => { if (going && load.batch) { x.shown = 1; apiPost('chatshow', { channel, text, cid: load.cid, replyTo: load.replyTo }).catch(() => {}); } line.push(x); run(); };
      x.go();
    }
    // What you write while a message is on its way goes together in the next request (batch: the server file knows how).
    async function run() {
      if (going) return;
      going = true;
      while (line.length) {
        const a = line.shift(), rest = a.load.batch ? line.splice(0, 9) : [], { batch, ...body } = a.load;
        const no = (x, err) => { if (x.shown) { x.shown = 0; apiPost('chatshow', { channel, cid: x.load.cid, gone: 1 }).catch(() => {}); } try { onFailed && onFailed(x.text, x.id, err, x.go); } catch (e) { /* the page went on */ } };
        const yes = (x, r) => { try { onSent && onSent(r, x.id); } catch (e) { /* the page went on */ } };
        try {
          const r = await apiPost('chatSend', rest.length ? { ...body, more: rest.map(x => ({ text: x.text, cid: x.load.cid, replyTo: x.load.replyTo })) } : body);
          yes(a, r); rest.forEach((x, i) => { const m = (r.more || [])[i]; m && m.id ? yes(x, m) : no(x, new Error((m && m.error) || 'Not sent')); });
        } catch (err) { [a, ...rest].forEach(x => no(x, err)); }
      }
      going = false;
    }
    $('.cmp-send', container).addEventListener('click', send);
    return { focus: () => ta.focus(), set: t => { ta.value = t; grow(); } };
  }

  /** Everything about one project (notes, tasks, files, emails, chat) + a box to write to the team. Visible to everyone. */
  function mountProjectFeed(container, { board, project, getProjects = () => [] }) {
    const channel = 'p:' + (board === 'PM' ? 'PM' : 'Estimation') + '|' + project;
    container.innerHTML = `<div class="pf"><div class="pf-cmp"></div><div class="pf-list"><div class="loading">Loading the history…</div></div>
      <a class="small pf-open" href="chat.html?c=${encodeURIComponent(channel)}">Open this project's chat ↗</a></div>`;
    const ICO = { note: '📝', stage: '➡️', task: '📌', task_done: '✅', file: '📎', email: '✉️', chat: '💬' };
    // your own notes, updates and messages; admins can remove anything except Pipedrive history and tasks
    const canRemove = e => !!e.ref && (isAdmin() || (e.kind !== 'email' && norm(e.who) === norm(me())));
    const load = async () => {
      try {
        const items = (await apiGet('history', { project, board })).items;
        $('.pf-list', container).innerHTML = items.length ? items.map((e, i) => `<div class="log-item log-${e.kind}"><span class="log-ico">${ICO[e.kind] || '•'}</span><div class="log-main">
            <div class="log-meta"><b>${esc(e.who)}</b> <span class="muted">${esc(stamp(e.time))}</span> <span class="chip">${esc(e.title)}</span>
              ${e.kind === 'task' && e.status === 'Open' ? `<span class="chip chip-warn">open</span>` : ''}</div>
            <div class="log-body">${e.url ? safeLink(e.url, e.body) : e.kind === 'chat' ? chatHtml(e.body) : esc(e.body)}${e.att ? attHtml(e.att) : ''}</div></div>
            ${canRemove(e) ? `<button type="button" class="icon-btn log-del" data-i="${i}" title="Remove from history">✕</button>` : ''}</div>`).join('')
          : '<div class="muted pad">Nothing written about this project yet — be the first.</div>';
        $$('.log-del', container).forEach(b => b.addEventListener('click', async () => {
          const e = items[b.dataset.i];
          if (!(await confirmBox('Remove this from the history for everyone? “' + String(e.body).slice(0, 140) + '”', 'Remove'))) return;
          try { busy(b, true, '…'); await apiPost('deleteHistory', { ref: e.ref, project, time: e.time }); toast('Removed'); load(); }
          catch (err) { busy(b, false); toast(err.message, true); }
        }));
      } catch (err) { $('.pf-list', container).innerHTML = `<div class="error-box">${esc(err.message)}</div>`; }
    };
    mountComposer($('.pf-cmp', container), { channel, project, board, getProjects, placeholder: 'Write to the team about this project — @mention people, 📌 give a task…', onSent: load });
    load();
    return { reload: load };
  }

  function linkify(text) {
    const source = String(text ?? '');
    const pattern = /(https?:\/\/[^\s|]+)/g;
    let html = '', last = 0, match;
    while ((match = pattern.exec(source))) {
      let candidate = match[0], trailing = '';
      while (/[),.!?;:]$/.test(candidate)) {
        trailing = candidate.slice(-1) + trailing;
        candidate = candidate.slice(0, -1);
      }
      const href = safeUrl(candidate);
      html += esc(source.slice(last, match.index));
      html += href
        ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">open</a>${esc(trailing)}`
        : esc(match[0]);
      last = match.index + match[0].length;
    }
    return html + esc(source.slice(last));
  }

  /** The day a proposal went out: Stage Since while the bid is still Proposal Sent, else the date noted when it was marked, else the day it was marked. */
  function sentOn(deal, event) {
    if (deal && clean(deal.stage) === 'Proposal Sent' && deal.stageSince) return String(deal.stageSince).slice(0, 10);
    const m = event && /Sent on (\d{4}-\d{2}-\d{2})/.exec(event.note || '');
    return m ? m[1] : event ? String(event.time || '').slice(0, 10) : '';
  }
  /** Jobs in Closeout are finished work: they don't count as active. */
  const isActiveJob = p => !/^close-?\s?out/i.test(clean(p.stage));

  return {
    sentOn, isActiveJob,
    cfg, icons, gLink, safeLink, dueInfo, $, $$, esc, clean, norm, todayIso, addDays, daysUntil, prettyDate, money, options, highPriorityReasons,
    setTheme, cycleTheme, currentTheme: () => document.documentElement.getAttribute('data-theme') || 'light', debounce,
    findProjects, welcomeText, attHtml, linksHtml, reportDoc, siteUrl, toast, modal, ask, installApp, tzPref, setTz, wall, fromWall, stamp, dayOf, getFast, enableNotifications, notifOn, chatPopMode, setChatPopMode: v => store.set('abco_pop_chat', v), confirmBox, busy, apiGet, apiPost, me, isAdmin, session, setSession, ensureMe, setTeam, initPage, wireTabs, signOut,
    reminderForm, removeTask, canRemoveTask, mountProjectTasks, onDataChange, renderReminders, renderAlerts, renderSettings, mountExtras, mountParser, mountNextUp, uploadFiles, completeTask, renderTaskSummary, linkify, projectLink, chatHtml, wireChatTasks, mountComposer, mountProjectFeed, avatar, setOpener, refreshBell: () => A_bellRefresh(), findByName, handleOpenParam, dataTable, downloadCsv, viewSwitch, handOff, mountExportImport, notifCheck, uploadOk,
  };
})();
