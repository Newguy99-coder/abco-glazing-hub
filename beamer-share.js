// BEAMER — shared takeoffs. Keeps the takeoff on screen in step with the Hub (Beamer.gs), sending only what changed.
// Three copies are compared: base (what the Hub last sent), work (what is on screen) and the Hub's newer answer.
// Changes that have not reached the Hub yet are also kept in this browser, for the signed-in person only, until they do.
// beamer-data.js calls this file; the screens never do.
window.BeamerShare = (() => {
  const WAIT = 1200, POLL = 20000, RETRY = [5000, 10000, 20000, 60000], SHEETS = 8;     // sheets in one save: each takes the Hub about a second
  const HEAD = ['project', 'items', 'layers', 'files', 'sheets', 'summary', 'pricing', 'compare', 'revisions'], SHEET = ['marks', 'scales'];
  const STAMPS = ['id', 'sheet_id', 'created_by', 'reviewed_by', 'reviewed_at', 'confirmed_by', 'approved_by', 'approved_at', 'changed_by', 'changed_at', 'added_by', 'added_at'];   // written by the Hub, so never a difference between people
  const VIEW = ['page', 'turn', 'legend'];
  const email = () => ((ABCO.session() || {}).email || '').toLowerCase();
  const call = (op, b) => ABCO.apiPost('beamer', { op, ...b });
  const copy = x => JSON.parse(JSON.stringify(x));
  const canon = v => Array.isArray(v) ? '[' + v.map(canon).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join() + '}' : JSON.stringify(v === undefined ? null : v);
  const without = (v, list) => { if (!v || typeof v !== 'object' || Array.isArray(v)) return v; const o = { ...v }; list.forEach(k => delete o[k]); return o; };
  const same = (a, b) => canon(a) === canon(b), alike = (a, b) => same(without(a, STAMPS), without(b, STAMPS));
  const get = (rec, c, k) => rec && rec[c] && Object.hasOwn(rec[c], k) ? rec[c][k] : null;
  const later = e => /^Could not reach|lock|timed? ?out|try again|too many|simultaneous|unavailable|server error/i.test(e.message);      // worth trying again as it is
  const isShared = pid => /^r[0-9a-f]{32}$/.test(pid), pidOf = id => 'r' + id.replace(/-/g, ''), idOf = pid => pid.slice(1).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');

  const open = new Map();                    // takeoff → its three copies and how saving stands
  const hub = { state: 'unknown', role: '', edit: false, approve: false, rows: [], error: '' };      // state: unknown, off (the Hub has no BEAMER backend yet), on, offline
  const hooks = { read: null, write: null, changed: () => {}, status: () => {} };
  let current = '';

  /* ---------- changes kept in this browser until the Hub has them ---------- */
  const TAB = Math.random().toString(36).slice(2, 10);
  const store = (mode, fn) => new Promise((ok, no) => { const r = indexedDB.open('abco_beamer_unsent', 1); r.onupgradeneeded = () => r.result.createObjectStore('unsent'); r.onerror = () => no(r.error); r.onsuccess = () => { const t = r.result.transaction('unsent', mode), q = fn(t.objectStore('unsent')); t.oncomplete = () => { r.result.close(); ok(q && q.result); }; t.onerror = t.onabort = () => { r.result.close(); no(t.error); }; }; });
  if (navigator.locks) navigator.locks.request('beamer-tab-' + TAB, () => new Promise(() => {})).catch(() => {});      // held while this tab is open, so another tab leaves its changes alone
  const keyOf = (e, tab = TAB) => [e.email, e.pid, tab].join('|');
  function keep(e) {
    const left = pending(e) || e.want || e.conflicts.length;
    e.keeping = (e.keeping || Promise.resolve()).then(() => left ? store('readwrite', s => s.put({ email: e.email, pid: e.pid, tab: TAB, status: e.status, version: e.version, vers: e.vers, base: e.base, work: e.work, want: e.want, conflicts: e.conflicts, me: e.me }, keyOf(e))) : store('readwrite', s => s.delete(keyOf(e))))
      .then(() => { e.unkept = false; }, () => { e.unkept = !!left; });
    return e.keeping;
  }
  /** Changes left behind by a closed tab of this person */
  async function leftovers(pid) {
    const all = await store('readonly', s => s.getAll()).catch(() => []), held = navigator.locks ? new Set((await navigator.locks.query()).held.map(l => l.name)) : new Set();
    return (all || []).filter(r => r.email === email() && r.tab !== TAB && (!pid || r.pid === pid) && !held.has('beamer-tab-' + r.tab));
  }

  /* ---------- comparing ---------- */
  function ops(base, work, names) {
    const out = [];
    names.forEach(c => new Set([...Object.keys(base && base[c] || {}), ...Object.keys(work && work[c] || {})]).forEach(k => { const was = get(base, c, k), to = get(work, c, k); if (!same(was, to)) out.push({ c, k, was, to }); }));
    return out;
  }
  const sheetIds = (...r) => [...new Set(r.flatMap(x => Object.keys(x.sheets)))];
  function diff(e) { const sheets = {}; sheetIds(e.base, e.work).forEach(s => { const o = ops(e.base.sheets[s], e.work.sheets[s], SHEET); if (o.length) sheets[s] = o; }); return { head: ops(e.base.head, e.work.head, HEAD), sheets }; }
  const pending = e => { const d = diff(e); return d.head.length + Object.values(d.sheets).reduce((n, l) => n + l.length, 0); };
  const conflict = (e, c) => { e.conflicts = e.conflicts.filter(x => !(x.sheet === c.sheet && x.c === c.c && x.k === c.k)); if (!alike(c.mine, c.theirs)) e.conflicts.push(c); };
  /** One record from the Hub: takes what is new there, keeps what is newer here, and sets aside what both sides changed */
  function merge(e, sheet, names, sent, theirs) {
    const cur = sheet ? e.work.sheets[sheet] : e.work.head, out = {};
    names.forEach(c => {
      const box = {}; new Set([...Object.keys(theirs[c] || {}), ...Object.keys(cur && cur[c] || {})]).forEach(k => {
        const now = get(cur, c, k), was = get(sent, c, k), t = get(theirs, c, k); let v;
        if (same(now, was) || alike(now, t)) v = t;
        else if (alike(was, t)) v = now;
        else if (c === 'sheets' && now && t && same(without(now, VIEW), without(t, VIEW))) v = t;       // only how the page is turned
        else { v = t; conflict(e, { sheet, c, k, mine: now, theirs: t }); }
        if (v !== null) box[k] = v;
      });
      if (Object.keys(box).length) out[c] = box;
    });
    if (sheet) { e.base.sheets[sheet] = theirs; e.work.sheets[sheet] = out; } else { e.base.head = theirs; e.work.head = out; }
  }
  /** Takes an answer from the Hub. sent: the copy on screen when the request left. Returns true when the screen has to change. */
  function absorb(e, r, sent) {
    const before = canon([e.work, e.status]);
    (r.conflicts || []).forEach(c => { if (!(c.c === 'sheets' && c.mine && c.theirs && same(without(c.mine, VIEW), without(c.theirs, VIEW)))) conflict(e, c); });
    if (r.version >= e.version) { if (r.head) merge(e, '', HEAD, sent.head, r.head); Object.assign(e, { version: r.version, status: r.status, updated: r.updated, updatedBy: r.updatedBy }); }
    (r.sheets || []).forEach(s => { if (s.data && s.version >= (e.vers[s.sheet] || 0)) { merge(e, s.sheet, SHEET, sent.sheets[s.sheet], s.data); e.vers[s.sheet] = s.version; } });
    if (r.me) { e.me = r.me; }
    return before !== canon([e.work, e.status]);
  }

  /* ---------- saving ---------- */
  const locked = e => !e.me.edit || (e.status === 'Approved' && !e.me.approve);
  function show(e, state, error = '') { e.state = state; e.error = error; if (e.pid === current) hooks.status(); }
  function changed(pid) { const e = open.get(pid); if (!e || locked(e)) return; e.work = hooks.read(pid); e.tries = 0; keep(e); if (pending(e)) { if (e.state !== 'offline') show(e, 'saving'); soon(e, WAIT); } }
  const soon = (e, ms) => { clearTimeout(e.timer); e.timer = setTimeout(() => flush(e), ms); };
  const alone = (e, fn) => { const p = (e.line || Promise.resolve()).then(fn); e.line = p.catch(() => {}); return p; };      // one request at a time for each takeoff
  const flush = e => alone(e, () => send(e));
  const stuck = e => { if (pending(e)) show(e, 'refused', 'The takeoff was approved, or your role changed, before your last changes were saved.'); else show(e, 'saved'); return !pending(e); };
  async function send(e) {
    clearTimeout(e.timer); if (locked(e)) return stuck(e);
    while (open.get(e.pid) === e && !locked(e)) {
      const d = diff(e), ids = Object.keys(d.sheets);
      if (!d.head.length && !ids.length && !e.want) { await keep(e); show(e, 'saved'); return true; }
      show(e, 'saving');
      const part = Object.fromEntries(ids.slice(0, SHEETS).map(s => [s, d.sheets[s]])), sent = copy(e.work), want = e.want;
      let r;
      try { r = await call('patch', { id: e.id, head: d.head, sheets: part, ...(want ? { status: want } : {}) }); }
      catch (err) {
        await keep(e);
        if (later(err)) { show(e, 'offline', err.message); soon(e, RETRY[Math.min(e.tries++, RETRY.length - 1)]); } else show(e, 'refused', err.message);
        return false;
      }
      e.tries = 0; if (e.want === want) e.want = '';
      const redraw = absorb(e, r, sent); await keep(e);
      if (redraw) { hooks.write(e.pid, e); hooks.changed(e.pid); }
    }
    return locked(e) ? stuck(e) : true;
  }
  /** What other people saved since. Runs while the takeoff is on screen. */
  async function look(e) {
    if (e.state === 'gone') return;
    await alone(e, async () => {
      let r; const sent = copy(e.base);
      try { r = await call('get', { id: e.id, have: { head: e.version, sheets: e.vers } }); }
      catch (err) { if (later(err)) show(e, pending(e) ? 'offline' : 'unreachable', err.message); else show(e, 'gone', err.message); return; }
      const redraw = absorb(e, r, sent); if (redraw) { hooks.write(e.pid, e); hooks.changed(e.pid); }
      await send(e);
    });
  }
  setInterval(() => { const e = open.get(current); if (e && !document.hidden && e.state !== 'refused') look(e); }, POLL);
  const wake = () => { if (document.hidden) return; const e = open.get(current); if (e && e.state !== 'refused') look(e); };
  document.addEventListener('visibilitychange', wake); addEventListener('online', wake);
  addEventListener('beforeunload', ev => { if ([...open.values()].some(e => e.unkept && pending(e))) ev.preventDefault(); });      // only when this browser could not keep the changes either

  const fresh = (pid, r) => ({ pid, id: r.id, email: email(), version: 0, vers: {}, status: r.status, base: { head: {}, sheets: {} }, work: { head: {}, sheets: {} }, want: '', conflicts: [], me: r.me, state: 'saved', error: '', tries: 0 });
  /** Loads a takeoff, with this person's unsent changes from an earlier visit put back on top */
  const loading = new Map();
  function load(pid) {
    if (open.has(pid)) return Promise.resolve(open.get(pid));
    if (!loading.has(pid)) loading.set(pid, (async () => {
      const old = await leftovers(pid); let e, r = null;
      try { r = await call('get', { id: idOf(pid) }); }
      catch (err) { if (!later(err) || !old.length) throw err; e = { ...fresh(pid, { id: idOf(pid) }), ...copy(old[0]), id: idOf(pid), state: 'offline', error: err.message }; delete e.tab; }
      if (r) {
        e = fresh(pid, r); absorb(e, r, { head: {}, sheets: {} });
        for (const o of old) {      // the same comparison: base is what it started from, work is what the person did
          const now = { head: e.work.head, sheets: { ...e.work.sheets } }, real = { head: e.base.head, sheets: { ...e.base.sheets } }; e.work = o.work; e.want = e.want || o.want; e.conflicts.push(...o.conflicts);
          merge(e, '', HEAD, o.base.head, now.head); sheetIds(now, o.work).forEach(s => merge(e, s, SHEET, o.base.sheets[s], now.sheets[s] || {})); e.base = real;
        }
      }
      open.set(pid, e); await keep(e); if (!e.unkept) await Promise.all(old.map(o => store('readwrite', s => s.delete([o.email, o.pid, o.tab].join('|'))).catch(() => {})));
      hooks.write(pid, e); if (e.state === 'offline') soon(e, RETRY[0]); else if (!locked(e) && (pending(e) || e.want)) soon(e, 0);
      return e;
    })().finally(() => loading.delete(pid)));
    return loading.get(pid);
  }

  /** Connects, and lists the team's takeoffs */
  async function start() {
    let r;
    try { r = await call('hello'); }
    catch (e) { hub.error = e.message; hub.state = /^Unknown action/.test(e.message) ? 'off' : 'offline'; return hub; }
    if (!r || typeof r.ready !== 'boolean' || !r.ready) { hub.state = 'off'; return hub; }
    Object.assign(hub, { state: 'on', role: r.role, edit: r.edit, approve: r.approve, error: '', rows: r.items.map(x => ({ ...x, id: pidOf(x.id), shared: true, updated_at: x.updated })) });
    leftovers().then(async l => { for (const pid of new Set(l.map(x => x.pid))) if (!open.has(pid)) await load(pid).catch(() => {}); });
    return hub;
  }
  /** Moves a takeoff from this browser to the Hub. Returns its new id. The first save is repeated safely: key makes sure there is only one. */
  async function share(pid, work, status) {
    const r = await call('patch', { id: '', key: pid, head: ops({}, work.head, HEAD), sheets: {}, status }), to = pidOf(r.id), e = fresh(to, r);
    e.work = copy(work); absorb(e, { ...r, conflicts: [] }, work); open.set(to, e); await keep(e);
    if (e.unkept) { if (!await flush(e)) { open.delete(to); throw new Error('Only part of the takeoff was saved: ' + e.error + ' Press Share again to finish.'); } } else soon(e, 0);
    const p = r.head.project || {}, items = Object.values(work.head.items || {});      // on the list at once; the Hub's own line replaces it at the next look
    hub.rows = hub.rows.filter(x => x.id !== to).concat({ id: to, name: p.name, project_number: p.project_number || '', client_gc: p.client_gc || '', estimator_id: p.estimator_id || '', bid_due_at: p.bid_due_at || '', items: items.length, open: items.filter(i => !['Approved', 'Rejected', 'Superseded'].includes(i.status)).length, sheets: Object.keys(work.head.sheets || {}).length, status: r.status, shared: true, updated_at: r.updated });
    return to;
  }
  async function approve(pid) {
    const e = open.get(pid); if (!await flush(e) || pending(e)) throw new Error('Your last changes are not saved yet. ' + e.error);
    if (e.conflicts.length) throw new Error('Settle the changes two people made first');
    await alone(e, async () => { const sent = copy(e.work); absorb(e, await call('patch', { id: e.id, status: 'Approved', base: { head: e.version, sheets: e.vers } }), sent); hooks.write(pid, e); });
  }
  async function settle(pid, i, mine) {
    const e = open.get(pid), c = e.conflicts.splice(i, 1)[0];
    if (mine) { const rec = c.sheet ? e.work.sheets[c.sheet] || (e.work.sheets[c.sheet] = {}) : e.work.head, box = rec[c.c] || (rec[c.c] = {}); if (c.mine === null) delete box[c.k]; else box[c.k] = c.mine; hooks.write(pid, e); }
    await keep(e); soon(e, 0);
  }
  async function discard(pid) { const e = open.get(pid); e.work = copy(e.base); e.want = ''; await keep(e); hooks.write(pid, e); show(e, 'saved'); await look(e); }

  /* ---------- a drawing in Google Drive, read in pieces through the Hub ---------- */
  const PIECE = 1048576, HOLD = 48;      // bytes in one request; pieces kept in memory
  let running = 0; const queue = [];
  const turn = fn => new Promise((ok, no) => { queue.push(() => { running++; fn().then(ok, no).finally(() => { running--; next(); }); }); next(); });
  const next = () => { while (running < 3 && queue.length) queue.shift()(); };      // the Hub's own pages need room as well
  function driveSource(name, size, ask) {
    const pieces = new Map();
    const piece = n => {
      let p = pieces.get(n); if (p) { pieces.delete(n); pieces.set(n, p); return p; }
      p = turn(async () => {
        for (let i = 0; ; i++) {
          try { const r = await call('piece', { ...ask(), begin: n * PIECE, end: Math.min(size, (n + 1) * PIECE) }), s = atob(r.data), a = new Uint8Array(s.length); for (let j = 0; j < s.length; j++) a[j] = s.charCodeAt(j); return a; }
          catch (e) { if (i >= 3 || !later(e)) throw Object.assign(new Error(/^CHANGED/.test(e.message) ? `${name} was replaced in Google Drive after this takeoff was marked. Add the new version as another file.` : `${name}: ${e.message}`), { said: true }); await new Promise(r => setTimeout(r, 1500 * 2 ** i)); }
        }
      });
      p.catch(() => pieces.delete(n)); pieces.set(n, p); if (pieces.size > HOLD) pieces.delete(pieces.keys().next().value); return p;
    };
    return { name, size, async read(a, b) {
      b = Math.min(b, size); const list = []; for (let n = Math.floor(a / PIECE); n * PIECE < b; n++) list.push(piece(n).then(p => [n, p]));
      const out = new Uint8Array(b - a); (await Promise.all(list)).forEach(([n, p]) => { const s = n * PIECE, from = Math.max(a, s), to = Math.min(b, s + p.length); out.set(p.subarray(from - s, to - s), from - a); }); return out.buffer;
    } };
  }

  return { hub, hooks, isShared, idOf, start, load, share, approve, settle, discard, changed, driveSource,
    entry: pid => open.get(pid), locked, pending: pid => { const e = open.get(pid); return e ? pending(e) : 0; }, look: pid => look(open.get(pid)), retry: pid => flush(open.get(pid)),
    show(pid) { current = pid; if (!pid) for (const [k, e] of open) if (e.state === 'saved' && !e.conflicts.length && !pending(e)) open.delete(k); },
    setStatus(pid, status) { const e = open.get(pid); e.want = status; e.status = status; keep(e); soon(e, 0); },
    async history(pid) { return (await call('history', { id: idOf(pid) })).items; },
    async remove(pid) { const e = open.get(pid); if (!await flush(e)) throw new Error(e.error); await call('remove', { id: e.id, baseVersion: e.version }); open.delete(pid); hub.rows = hub.rows.filter(r => r.id !== pid); },
    exported(pid, what) { call('exported', { id: idOf(pid), what }).catch(() => {}); },
    drivePdfs: async folder => (await call('drivePdfs', { folder })).items, linkDrive: file => call('linkDrive', { file }) };
})();
