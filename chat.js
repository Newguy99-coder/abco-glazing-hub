/* Team chat (Dec 30): one chat used by the Chat page and by the phone app.
 * Fast: what this browser saw last time is shown at once, conversations you click open at once, and only what changed is redrawn.
 * mountChat(box, { start, onRoom, onUnread, focus }) */
window.mountChat = function (root, opt = {}) {
  const A = ABCO, $ = A.$, $$ = A.$$, esc = A.esc, me = A.me;
  const RX = ['👍', '✅', '👀', '❤️', '😂', '🎉'], STEP = 80, KEY = 'abco_fast_chat', DRAFTS = 'abco_fast_drafts';
  const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO = {
    general: svg('<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19c.7-3.2 3-4.8 6-4.8s5.3 1.6 6 4.8"/><circle cx="16.8" cy="9.3" r="2.4"/><path d="M16.5 14.3c2.5.1 4 1.5 4.6 4"/>'),
    estimation: svg('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 7h7M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01"/>'),
    pm: svg('<path d="M4 20V9l8-5 8 5v11"/><path d="M4 20h16M12 4v16M4 13h16"/>'),
    proj: svg('<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M12 4v16M4 12h16"/>'),
    reply: svg('<path d="M9 7 4 12l5 5"/><path d="M4 12h9a7 7 0 0 1 7 7"/>'),
    edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
    del: svg('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>'),
    smile: svg('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14c1.8 2.3 5.2 2.3 7 0M9 9.5h.01M15 9.5h.01"/>'),
    look: svg('<path d="M12 3a9 9 0 1 0 0 18c1.6 0 2-1 1.6-2.2-.5-1.50.3-2.8 2-2.8H18a3 3 0 0 0 3-3.2C20.6 7 16.8 3 12 3z"/><path d="M7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01M17 11h.01"/>'),
    down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
    find: svg('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
  };
  /* The icon comes from the group's name: the first line with a matching word wins, so a new group gets a fitting one by itself.
     To teach it a word, add the word to a line. */
  const G = (cls, d) => ({ cls, svg: svg(d) });
  const NAMED = [
    [/everyone|whole team|all hands|general chat/, { cls: 'teal', svg: ICO.general }],
    [/estimat|takeoff|bid(s|ding)?\b|pricing|quote/, { cls: 'amber', svg: ICO.estimation }],
    [/project m|^pm\b|management/, G('violet', '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M9 5V3h6v2M8 11l1.5 1.5L12 10M14 11.5h3M8 16.5l1.5 1.5L12 15.5M14 17h3"/>')],
    [/install|field|site crew|crew/, G('orange', '<path d="M4 17h16M6 17v-3a6 6 0 0 1 12 0v3M10 8.5V6h4v2.5"/>')],
    [/purchas|order|vendor|supplier|procure/, G('green', '<path d="M3 5h2.5l2 10h9.5l2-7H7"/><circle cx="9" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/>')],
    [/account|payroll|invoice|billing|finance/, G('green', '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 12h.01M17.5 12h.01"/>')],
    [/shop draw|drafting|drawing|design|submittal/, G('blue', '<path d="M4 20 15 9l-3-3L4 14zM13 5l2-2 6 6-2 2M14 20h6"/>')],
    [/safety/, G('orange', '<path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6z"/><path d="m9 12 2 2 4-4"/>')],
    [/shipping|deliver|truck|logistic/, G('blue', '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>')],
    [/school|academy|college|universit|campus|education|\bcsd\b|\bisd\b|library|daycare|kindergarten/, G('amber', '<path d="m2.5 9.5 9.5-4 9.5 4-9.5 4z"/><path d="M6.5 11.5V16c3 2.3 8 2.3 11 0v-4.5M21.5 9.5V15"/>')],
    [/hospital|clinic|medical|health|dental|rehab|urgent care|pharmac|surg/, G('rose', '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>')],
    [/car wash|auto|garage|dealership|motors|parking|gas station|\btire/, G('blue', '<path d="M4 16v-3.5l2-5.5h12l2 5.5V16zM4 12.5h16M6.5 16v2.5M17.5 16v2.5M7.5 14.2h.01M16.5 14.2h.01"/>')],
    [/\bbank\b|credit union|courthouse|court house|city hall|town hall|municipal|government|police|fire (station|house|dept)/, G('violet', '<path d="M3.5 9 12 4l8.5 5zM5.5 9v8M10 9v8M14 9v8M18.5 9v8M3.5 20h17"/>')],
    [/restaurant|cafe|coffee|pizza|grill|kitchen|diner|bakery|burger|food|donut|\bbar\b/, G('orange', '<path d="M7 3v7a2.5 2.5 0 0 1-5 0V3M4.5 3v18M17 3c-2 1.5-3 4-3 7h3zM17 3v18" transform="translate(1.5 0)"/>')],
    [/hotel|motel|\binn\b|resort|suites/, G('violet', '<path d="M3 19V6M3 15h18v4M21 15v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11.5" r="1.8"/>')],
    [/church|temple|synagogue|mosque|chapel|yeshiva/, G('amber', '<path d="M12 2.5v6M9.5 4.5h5M12 8.5l5.5 4V21h-11v-8.5zM10.5 21v-4h3v4"/>')],
    [/fitness|\bgym\b|crunch|yoga|sport|arena|stadium|recreation/, G('rose', '<path d="M7 7v10M4 9.5v5M17 7v10M20 9.5v5M7 12h10"/>')],
    [/apartment|residen|\bhome|\bhouse|loft|condo|villa|town ?home|housing/, G('green', '<path d="M4 11 12 4l8 7M6 9.5V20h12V9.5M10 20v-5h4v5"/>')],
    [/\bbuy\b|store|shop|retail|mall|market|plaza|outlet|dollar|burlington/, G('rose', '<path d="M4 9.5 5.5 4h13L20 9.5M5 12v8h14v-8M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M10 20v-4.5h4V20"/>')],
    [/warehouse|factory|industrial|storage|plant\b|mill\b/, G('orange', '<path d="M3 20V10l6 3.5V10l6 3.5V5h5v15zM7 17h.01M11 17h.01M15 17h.01"/>')],
    [/office|tower|headquarter|\bhq\b|corporate|cent(er|re)|building|street|avenue/, G('blue', '<path d="M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3"/>')],
  ];
  const ANY = { proj: { cls: 'grey', svg: ICO.proj }, base: G('teal', '<path d="M20.5 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 20.5 12z"/>') };
  const picked = {};
  function iconFor(name, kind) {
    const k = kind + '|' + name; if (picked[k]) return picked[k];
    // a project's own name decides, not the scope after the colon ("Spark Car Wash - East Meadow, NY: Storefronts")
    const n = String(name).toLowerCase().split(kind === 'proj' ? ':' : '\n')[0], hit = NAMED.find((x, i) => (kind !== 'proj' || i > 8) && x[0].test(n)), v = hit ? hit[1] : ANY[kind];
    return (picked[k] = `<span class="chat-ico t-${v.cls}">${v.svg}</span>`);
  }
  const HEAD = { team: ICO.general, proj: svg('<path d="M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3"/>'), dm: svg('<path d="M4 5h16v11H10l-5 4v-4H4z"/>') };
  root.innerHTML = `<aside class="chat-side">
      <label class="chat-find">${ICO.find}<input type="search" class="cq" placeholder="Find a person, project or message" aria-label="Find a person, project or message" /></label>
      <div class="chat-list clist"></div>
    </aside>
    <section class="chat-room"><div class="chat-bg" aria-hidden="true">${'<i></i>'.repeat(8)}</div>
      <div class="chat-head"><button type="button" class="icon-btn chat-back" aria-label="Back to conversations">‹</button><div class="ctitle"></div><button type="button" class="chat-lookbtn" aria-haspopup="dialog" aria-expanded="false" title="Background, colors and movement">${ICO.look}<span>Look</span></button></div>
      <div class="chat-stage"><div class="chat-msgs cmsgs" role="log" aria-label="Messages"></div>
        <button type="button" class="chat-jump" hidden>${ICO.down}<span></span></button></div>
      <div class="chat-reply" hidden></div>
      <div class="ccmp"></div>
    </section>`;
  const q$ = c => $('.' + c, root), box = q$('cmsgs'), list = q$('clist'), find = q$('cq'), jump = q$('chat-jump'), replyBar = q$('chat-reply'), cmp = q$('ccmp');

  let bellT = 0, typed = 0;
  let S = null, channel = opt.start || 'general', seq = 0, warmed = false, names = null, flying = 0, flyAt = 0, away = false;
  let stick = true, below = 0, win = STEP, newFrom = '', replying = null, need = opt.need || '', flash = '', opening = true, slide = true, comp = null;
  const rooms = {}, waiting = {}, early = {}, alias = {}, hits = { q: '', items: null };
  const jget = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } };
  const jset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full: the chat still works */ } };
  const drafts = jget(DRAFTS, {});
  const nameOf = c => c === 'general' ? 'Everyone' : c === 'estimation' ? 'Estimation' : c === 'pm' ? 'Project Management'
    : c.indexOf('dm:') === 0 ? c.slice(3).split('|').filter(n => n !== me())[0] || me() : c.split('|').slice(1).join('|');
  const isProj = c => c.indexOf('p:') === 0, isDm = c => c.indexOf('dm:') === 0;
  const now = () => { const d = new Date(), w = A.wall(d, 'America/New_York'); return `${w.date} ${w.time}:${String(d.getSeconds()).padStart(2, '0')}`; };
  const plain = t => String(t || '').replace(/#\[([^\]]+)\]/g, '$1').replace(/\[task:[^\]]+\]/g, '').replace(/\s+/g, ' ').trim();
  const v2 = () => S && S.v >= 2;   // replies, reactions and message search need the new server file
  const room = c => rooms[c] || { messages: [], tasks: {}, none: true };

  /* ---------- the copy this browser keeps (cleared when you sign out) ---------- */
  let saveT = 0;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      if (!S) return;
      const keep = Object.keys(rooms).sort((a, b) => (rooms[b].at || 0) - (rooms[a].at || 0)).slice(0, 14), r = {};
      keep.forEach(c => { r[c] = { messages: rooms[c].messages.slice(-60), tasks: rooms[c].tasks, at: rooms[c].at, more: rooms[c].more || rooms[c].messages.length > 60 }; });
      jset(KEY, { who: (A.session() || {}).email, t: Date.now(), S, rooms: r });
    }, 400);
  }
  (function restore() {
    const c = jget(KEY, null);
    if (!c || !c.S || !Array.isArray(c.S.channels) || c.who !== (A.session() || {}).email || Date.now() - c.t > 7 * 86400000) return;
    S = c.S; Object.assign(rooms, c.rooms || {});
    A.setTeam((S.team || []).map(n => ({ name: n })));
  })();

  /* ---------- data ---------- */
  async function load(full) {
    const want = channel, my = ++seq, r0 = room(want), wasNew = opening, wasAway = away;
    flying++; flyAt = Date.now();
    try {
      const r = await A.apiGet('chat', { channel: want, rev: full || !S || r0.none || r0.stale !== false ? '' : S.rev, full: full ? 1 : '', lite: names ? 1 : '', limit: Math.max(STEP, r0.limit || 0), need, warm: warmed ? '' : 1 });
      if (my !== seq || want !== channel) return;   // an older answer, or a room you already left
      away = false; q$('chat-room').classList.remove('is-loading');
      if (r.same) return;
      warmed = true;
      if (r.projectNames) names = r.projectNames;
      const firstTeam = !S || !S.team || S.team.join() !== r.team.join(), before = new Set(r0.messages.map(m => m.id));
      const unreadHere = r.newCount != null ? r.newCount : ((S && S.unread) || {})[want] || 0;
      settle(want, r.messages, before);
      rooms[want] = { messages: mix(want, r.messages), tasks: r.tasks, more: !!r.more, limit: r0.limit, at: Date.now(), stale: false };
      Object.keys(rooms).forEach(c => { if (c !== want) rooms[c].stale = true; });
      (r.near || []).forEach(n => { const h = rooms[n.channel]; if (!h || h.messages.length <= n.messages.length) rooms[n.channel] = { messages: mix(n.channel, n.messages), tasks: r.tasks, more: true, at: h ? h.at : 0, stale: true }; });
      S = { v: r.v, rev: r.rev, channels: r.channels, projects: r.projects, dms: r.dms, team: r.team, unread: r.unread };
      if (firstTeam) A.setTeam(S.team.map(n => ({ name: n })));
      if (unreadHere && (wasNew || wasAway)) markNew(r.messages, unreadHere);
      const lastRow = Math.max(0, ...r0.messages.map(m => m.row || 0)), came = r.messages.filter(m => m.row > lastRow && !before.has(m.id) && m.from !== me()).length;
      if (!stick && !r0.none && !wasNew) below += came;
      rooms[want].fresh = came && !r0.none ? Date.now() : r0.fresh || 0;
      opening = false;
      drawList(); drawHead(); mountBox(); drawRoom(); save();
      if (need) { const id = need; need = ''; if (r.messages.some(m => m.id === id)) reveal(id); else A.toast('That message is no longer there', true); }
      unreadOut(); clearTimeout(bellT); bellT = setTimeout(A.refreshBell, 1500);   // the bell waits, so it never competes with a message
    } catch (err) {
      if (my !== seq) return;
      q$('chat-room').classList.remove('is-loading');
      if (room(channel).none) box.innerHTML = `<div class="error-box">${esc(err.message)}</div>`;
      else if (full) A.toast(err.message, true);   // the saved messages stay on the page
    } finally { flying--; }
  }
  const unreadOut = () => opt.onUnread && opt.onUnread(Object.values(S.unread || {}).reduce((a, b) => a + b, 0));
  function markNew(msgs, n) {
    const theirs = msgs.filter(m => m.channel === channel && m.from !== me());
    const at = theirs[Math.max(0, theirs.length - n)];
    newFrom = at ? at.id : '';
  }
  /** Messages the server now has are no longer "sending". */
  function settle(c, msgs, before) {
    waiting[c] = (waiting[c] || []).filter(p => {
      if (p._failed) return true;
      const hit = msgs.find(m => m.id === p.cid) || msgs.find(m => m.from === me() && m.text === p.text && !before.has(m.id) && !alias[m.id] && m.time >= p._after);
      if (hit) alias[hit.id] = p.id;
      return !hit;
    });
  }

  /* ---------- quick: while this chat is open one question waits at the server and is answered the moment there is something new.
     The message is shown from that answer; the copy saved in the sheet replaces it a few seconds later ---------- */
  let quickUp = false, asking = false, since = 0, miss = 0, restUntil = 0;
  const heard = new Set(), nap = ms => new Promise(ok => setTimeout(ok, ms));
  async function wait() {
    if (asking) return; asking = true;
    try {
      while (!paused() && S && S.v >= 3 && Date.now() > restUntil && document.contains(root)) {
        try {
          const first = !since, r = await A.apiGet('chatwait', { since }); miss = 0;
          since = r.seq || since; quickUp = !r.busy;
          if (first) { if (r.events.length) catchUp(); r.events.forEach(x => heard.add(x.s)); }
          else r.events.forEach(x => { if (!heard.has(x.s)) { heard.add(x.s); take(x); } });
          if (r.busy) await nap(3000);
        } catch (e) { quickUp = false; miss++; if (miss > 3) { miss = 0; restUntil = Date.now() + 300000; } else await nap(2000 * miss); }
      }
    } finally { asking = false; quickUp = false; }
  }
  /** What the server sent, plus live messages it has not saved yet. */
  function mix(c, list) {
    const have = new Set(list.map(m => m.id));
    early[c] = (early[c] || []).filter(m => !have.has(m.id) && Date.now() - m._live < 150000);
    return early[c].length ? list.concat(early[c]) : list;
  }
  const allRooms = fn => Object.keys(rooms).forEach(c => { rooms[c].messages = fn(rooms[c].messages); });
  const entry = c => S && [...S.channels, ...S.projects, ...S.dms].find(x => x.id === c);
  let soonT = 0;
  const catchUp = () => { clearTimeout(soonT); soonT = setTimeout(tick, 4000); };
  function take(d) {
    if (d.k === 'x') {   // taken back: it could not be saved. Messages the sheet already has are never touched here.
      let hit = false; Object.keys(early).forEach(c => { early[c] = early[c].filter(m => m.id !== d.i || !(hit = true)); });
      if (hit) { allRooms(l => l.filter(m => m.id !== d.i || !m._live)); drawRoom(); catchUp(); } return;
    }
    if (d.k === 's') { catchUp(); return; }
    if (d.k === 'e') {
      if (d.del) allRooms(l => l.filter(m => m.id !== d.i));
      else allRooms(l => l.map(m => (m.id !== d.i ? m : { ...m, ...(d.x != null ? { text: d.x, edited: d.ed } : {}), ...(d.rx != null ? { rx: JSON.parse(d.rx) } : {}) })));
      if (S) { drawRoom(); drawList(); save(); } catchUp(); return;
    }
    const c = d.c, id = d.i; if (!c || !d.f) return;
    catchUp();
    if (!d.x || !S || alias[id] || Object.values(waiting).some(l => l.some(p => p.cid === id)) || (rooms[c] && rooms[c].messages.some(m => m.id === id)) || (early[c] || []).some(m => m.id === id)) return;
    const w = A.wall(new Date(d.s || Date.now()), 'America/New_York'), m = { id, time: `${w.date} ${w.time}:${String(new Date(d.s || Date.now()).getSeconds()).padStart(2, '0')}`, channel: c, from: d.f, text: d.x, mentions: [], _live: Date.now() };
    const q = d.r && room(c).messages.find(x => x.id === d.r); if (q) m.reply = { id: q.id, from: q.from, text: plain(q.text).slice(0, 140) };
    (early[c] = early[c] || []).push(m); if (rooms[c]) rooms[c].messages.push(m);
    if (!entry(c) && isProj(c)) S.projects.unshift({ id: c, name: nameOf(c), board: c.slice(2).split('|')[0], last: m });
    const li = entry(c); if (li) li.last = m;
    if (m.from !== me() && (c !== channel || paused())) { S.unread = S.unread || {}; S.unread[c] = (S.unread[c] || 0) + 1; }
    if (c === channel) { if (!stick && m.from !== me()) below++; drawRoom(); }
    drawList(); unreadOut();
  }

  /* ---------- the list of conversations ---------- */
  function when(t) {
    if (!t) return '';
    const d = A.dayOf(t), today = A.dayOf(now());
    if (d === today) return A.stamp(t, { timeOnly: true });
    const days = Math.round((new Date(today + 'T12:00:00') - new Date(d + 'T12:00:00')) / 86400000);
    return days === 1 ? 'Yesterday' : new Date(d + 'T12:00:00').toLocaleDateString('en-US', days < 7 ? { weekday: 'short' } : { month: 'short', day: 'numeric' });
  }
  function item(c, label, last, kind, sub) {
    const n = c === channel ? 0 : (S.unread || {})[c] || 0, dr = c !== channel && drafts[c];
    const line = dr ? `<em>Draft:</em> ${esc(plain(dr).slice(0, 50))}` : sub ? esc(sub) : last ? esc((last.from === me() ? 'You' : last.from.split(' ')[0]) + ': ' + (plain(last.text) || (last.att ? '📎 ' + last.att.n : '')).slice(0, 60)) : '';
    return `<button type="button" class="chat-item ${c === channel ? 'on' : ''} ${n ? 'unread' : ''}" data-c="${esc(c)}" ${c === channel ? 'aria-current="true"' : ''}>
      ${kind === 'dm' ? A.avatar(label) : iconFor(label, kind)}
      <span class="chat-item-main"><span class="chat-item-top"><span class="chat-item-name">${esc(label)}</span><span class="chat-item-when">${esc(last ? when(last.time) : '')}</span></span>
        ${line || n ? `<span class="chat-item-top"><span class="chat-item-sub">${line}</span>${n ? `<span class="chat-n">${n > 99 ? '99+' : n}</span>` : ''}</span>` : ''}</span>
      ${kind === 'proj' && last ? `<span class="chat-hide" role="button" tabindex="0" data-hide="${esc(c)}" title="Hide from my list" aria-label="Hide ${esc(label)} from my list">✕</span>` : ''}</button>`;
  }
  const foldState = () => jget('abco_chat_fold', { dm: true });   // first visit: Team and Projects open, Direct messages folded
  let listHtml = '';
  function drawList() {
    if (!S) { list.innerHTML = '<div class="chat-skel">' + '<i></i>'.repeat(7) + '</div>'; listHtml = ''; return; }
    const q = A.norm(find.value), fits = n => !q || A.norm(n).includes(q);
    const projs = S.projects.filter(p => fits(p.name));
    if (isProj(channel) && fits(nameOf(channel)) && !projs.some(p => p.id === channel)) projs.unshift({ id: channel, name: nameOf(channel), last: null });
    const more = q ? (names || []).filter(p => fits(p.name) && !projs.some(x => x.name === p.name)).slice(0, 8) : [];
    const team = S.channels.filter(c => fits(c.name));
    const dms = S.dms.filter(d => fits(d.name)).sort((a, b) => ((b.last || {}).time || '').localeCompare((a.last || {}).time || '') || a.name.localeCompare(b.name));
    const groups = [
      { g: 'team', title: 'Team', html: team.map(c => item(c.id, c.name, c.last, 'base')).join(''), ids: team.map(c => c.id) },
      { g: 'proj', title: 'Projects', ids: projs.map(p => p.id), extra: '<button type="button" class="link-btn small" data-newproj>+ project chat</button>',
        html: projs.map(p => item(p.id, p.name, p.last, 'proj')).join('') + more.map(p => item('p:' + p.board + '|' + p.name, p.name, null, 'proj', 'Start a chat')).join('') +
          (!projs.length && !more.length && !q ? '<div class="muted small pad">No project chats yet. Press "+ project chat" to start one.</div>' : '') },
      { g: 'dm', title: 'Direct messages', html: dms.map(d => item(d.id, d.name, d.last, 'dm')).join(''), ids: dms.map(d => d.id) },
    ];
    const fold = foldState();
    let h = groups.filter(x => !q || x.html).map(x => {
      const n = x.ids.reduce((a, id) => a + (id === channel ? 0 : (S.unread || {})[id] || 0), 0), shut = !q && fold[x.g] === true;
      return `<div class="chat-group ${shut ? 'shut' : ''}"><div class="chat-sec"><button type="button" class="chat-fold" aria-expanded="${!shut}" data-fold="${x.g}"><span class="chat-caret">▾</span>${HEAD[x.g]}${x.title}${n && shut ? ` <span class="chat-n">${n}</span>` : ''}</button>${x.extra || ''}</div>
        <div class="chat-group-body"><div>${x.html}</div></div></div>`;
    }).join('');
    if (q.length >= 2 && v2()) h += `<div class="chat-group"><div class="chat-sec">Messages</div>${hits.q !== q || !hits.items ? '<div class="muted small pad">Searching…</div>'
      : hits.items.length ? hits.items.map(m => `<button type="button" class="chat-hit" data-c="${esc(m.channel)}" data-hit="${esc(m.id)}"><span class="chat-item-top"><b>${esc(m.from)}</b><span class="chat-item-when">${esc(when(m.time))}</span></span><span class="chat-hit-text">${mark(m.text, q)}</span><span class="muted small">${esc(nameOf(m.channel))}</span></button>`).join('')
      : '<div class="muted small pad">No messages match.</div>'}</div>`;
    else if (q && !groups.some(x => x.html)) h += '<div class="muted small pad">Nothing matches.</div>';
    if (h !== listHtml) { listHtml = h; list.innerHTML = h; }
  }
  /** The part of a message around the words you typed, with the words marked. */
  function mark(text, q) {
    const w = q.split(' ').filter(Boolean), at = Math.max(0, String(text).toLowerCase().indexOf(w[0]) - 30);
    const t = (at ? '…' : '') + String(text).slice(at, at + 110);
    const re = new RegExp('(' + w.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
    return t.split(re).map((x, i) => i % 2 ? `<mark>${esc(x)}</mark>` : esc(x)).join('');
  }
  let findT = 0;
  find.addEventListener('input', () => {
    drawList(); clearTimeout(findT);
    const q = A.norm(find.value);
    if (q.length < 2 || !v2()) return;
    findT = setTimeout(async () => {
      try { const r = await A.apiGet('chatfind', { q }); if (A.norm(find.value) === q) { hits.q = q; hits.items = r.items; drawList(); } }
      catch (err) { if (A.norm(find.value) === q) { hits.q = q; hits.items = []; drawList(); A.toast(err.message, true); } }
    }, 350);
  });
  find.addEventListener('keydown', e => { if (e.key === 'Escape') { find.value = ''; drawList(); } });
  list.addEventListener('click', e => {
    const hide = e.target.closest('.chat-hide'); if (hide) return hideChat(hide.dataset.hide);
    if (e.target.closest('[data-newproj]')) { find.value = ''; find.placeholder = 'Type a project name…'; find.focus(); return; }
    const f = e.target.closest('[data-fold]');
    if (f) { const g = f.closest('.chat-group'), shut = g.classList.toggle('shut'); f.setAttribute('aria-expanded', String(!shut)); const st = foldState(); st[f.dataset.fold] = shut; jset('abco_chat_fold', st); listHtml = ''; return; }
    const hit = e.target.closest('[data-hit]'); if (hit) return goTo(hit.dataset.c, hit.dataset.hit);
    const it = e.target.closest('.chat-item'); if (it) go(it.dataset.c);
  });
  list.addEventListener('keydown', e => { const h = e.target.closest('.chat-hide'); if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); hideChat(h.dataset.hide); } });

  async function hideChat(c) {
    S.projects = S.projects.filter(p => p.id !== c);
    if (channel === c) go('general'); else drawList();
    try { await A.apiPost('chatHide', { channel: c }); A.toast('Hidden from your list. It comes back if someone writes in it.'); } catch (err) { A.toast(err.message, true); load(true); }
  }
  async function deleteChat(c, btn) {
    const r = room(c), n = r.messages.filter(m => m.channel === c).length;
    if (!(await A.confirmBox(`Delete the "${nameOf(c)}" project chat for everyone? This removes ${r.more ? 'all its messages' : n + ' message' + (n === 1 ? '' : 's')} from the chat. Files already saved to the project stay in its folder.`, 'Delete chat'))) return;
    try {
      A.busy(btn, true, 'Deleting…'); await A.apiPost('chatDeleteChannel', { channel: c });
      delete rooms[c]; S.projects = S.projects.filter(p => p.id !== c); A.toast('Project chat deleted.'); go('general');
    } catch (err) { A.busy(btn, false); A.toast(err.message, true); }
  }

  /* ---------- the open conversation ---------- */
  function drawHead() {
    const c = channel, nm = nameOf(c), r = room(c), own = r.messages.filter(m => m.channel === c);
    const icon = isDm(c) ? A.avatar(nm) : iconFor(nm, isProj(c) ? 'proj' : 'base');
    const h = `${icon}<div class="chat-head-main"><div class="chat-title">${isProj(c) ? A.projectLink(nm, c.slice(2).split('|')[0]) : esc(nm)}</div>
        <div class="muted small">${isProj(c) ? `Project chat · <a href="tracking.html?project=${encodeURIComponent(nm)}">Full history</a>` : isDm(c) ? `Only you and ${esc(nm)} can see this` : c === 'general' ? `The whole team${S && S.team ? ' · ' + S.team.length + ' people' : ''}` : 'Team chat for ' + esc(nm)}</div></div>
      ${isProj(c) ? `<div class="chat-head-acts"><button type="button" class="btn btn-sm" data-room="hide" title="Take it off your list. It comes back if someone writes in it.">Hide</button>${own.length && (A.isAdmin() || (!r.more && own.every(m => m.from === me()))) ? '<button type="button" class="btn btn-sm danger" data-room="del" title="Delete every message in this project chat for everyone">Delete chat</button>' : ''}</div>` : ''}`;
    const t = q$('ctitle'); if (t._h !== h) { t._h = h; t.innerHTML = h; }
  }
  q$('ctitle').addEventListener('click', e => { const b = e.target.closest('[data-room]'); if (!b) return; if (b.dataset.room === 'hide') hideChat(channel); else deleteChat(channel, b); });

  function msgHtml(m, grouped, last) {
    const mine = m.from === me(), T = room(channel).tasks || {}, open = !m._wait && !m._failed && !m._live;
    const elsewhere = m.channel !== channel ? ` <span class="msg-in">in ${esc(nameOf(m.channel))}</span>` : '';
    const rx = Object.entries(m.rx || {});
    const quote = m.reply ? `<button type="button" class="msg-quote" ${m.reply.id ? `data-go="${esc(m.reply.id)}"` : 'disabled'}><b>${esc(m.reply.from)}</b><span>${esc(m.reply.text)}</span></button>` : '';
    const body = m.text ? A.chatHtml(m.text, { team: S ? S.team : [], tasks: T }) : '';
    const big = !m.reply && !m.att && /^(\p{Extended_Pictographic}|\u200d|\ufe0f|\s){1,8}$/u.test(m.text || '');
    const acts = open ? `<div class="msg-acts">
        ${v2() ? `<button type="button" data-a="rx" title="React" aria-label="React">${ICO.smile}</button><button type="button" data-a="reply" title="Reply" aria-label="Reply">${ICO.reply}</button>` : ''}
        <button type="button" class="act-task" data-a="task" title="Make a task from this message" aria-label="Make a task from this message">📌</button>
        ${mine ? '' : `<button type="button" class="act-tag" data-a="tag" title="Tag ${esc(m.from)}" aria-label="Tag ${esc(m.from)}">@</button>`}
        ${mine || A.isAdmin() ? `<button type="button" data-a="del" title="Remove message" aria-label="Remove message">${ICO.del}</button>` : ''}</div>` : '';
    return `<div class="msg ${mine ? 'mine' : ''} ${grouped ? 'grouped' : ''} ${last ? 'last' : ''} ${big ? 'big' : ''} ${m._wait ? 'waiting' : ''} ${m._failed ? 'failed' : ''}" data-id="${esc(m.id)}">
      ${mine ? '' : grouped ? '<span class="msg-gap"></span>' : A.avatar(m.from)}
      <div class="msg-main">
        ${grouped ? '' : `<div class="msg-meta">${mine ? '' : `<b>${esc(m.from)}</b> `}<span>${esc(A.stamp(m.time, { timeOnly: true }))}</span>${elsewhere}</div>`}
        <div class="msg-row"><div class="msg-bub">${quote}${body ? `<div class="msg-text">${body}</div>` : ''}${A.attHtml(m.att)}${A.linksHtml(m.links)}</div>${acts}</div>
        ${rx.length ? `<div class="msg-rx">${rx.map(([e, who]) => `<button type="button" class="${who.includes(me()) ? 'on' : ''}" data-e="${e}" title="${esc(who.join(', '))}" aria-label="${e} ${esc(who.join(', '))}">${e} <b>${who.length}</b></button>`).join('')}</div>` : ''}
        ${m._failed ? '<div class="msg-foot err">Not sent. <button type="button" class="link-btn" data-a="again">Try again</button> <button type="button" class="link-btn" data-a="drop">Remove</button></div>'
          : m._wait ? '<div class="msg-foot">Sending…</div>'
          : (mine && m.text) || m.edited ? `<div class="msg-foot">${m.edited ? `<span title="Edited ${esc(m.edited)}">Edited</span>` : ''}${mine && m.text ? `<button type="button" class="msg-editbtn" data-a="edit">${ICO.edit}Edit</button>` : ''}</div>` : ''}
      </div></div>`;
  }
  let lastRoom = '';
  function drawRoom() {
    const c = channel, r = room(c), all = r.messages.concat(waiting[c] || []);
    const rows = [];
    if (r.none && !all.length) { box.innerHTML = '<div class="chat-skel msgs">' + '<i></i>'.repeat(6) + '</div>'; lastRoom = ''; return; }
    const from = Math.max(0, all.length - win), show = all.slice(from);
    if (from || r.more) rows.push({ k: 'more', h: '<div class="chat-more"><button type="button" class="btn btn-sm" data-more>Show earlier messages</button></div>' });
    let day = '', prev = null;
    show.forEach((m, i) => {
      const d = A.dayOf(m.time);
      if (d !== day) { day = d; prev = null; const lbl = when(m.time), long = new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
        rows.push({ k: 'd' + d, h: `<div class="chat-day"><span>${d === A.dayOf(now()) ? 'Today' : lbl === 'Yesterday' ? lbl : esc(long)}</span></div>` }); }
      if (m.id === newFrom) { prev = null; rows.push({ k: 'new', h: '<div class="chat-new"><span>New messages</span></div>' }); }
      const near = (a, b) => a && b && a.from === b.from && a.channel === b.channel && Math.abs(new Date(a.time.replace(' ', 'T')) - new Date(b.time.replace(' ', 'T'))) < 6 * 60000;
      const nx = show[i + 1];
      rows.push({ k: alias[m.id] || m.id, m: 1, h: msgHtml(m, near(prev, m), !(nx && near(m, nx) && A.dayOf(nx.time) === d && nx.id !== newFrom)) });
      prev = m;
    });
    if (!all.length) rows.push({ k: 'none', h: `<div class="chat-empty">${iconFor(nameOf(c), isProj(c) ? 'proj' : 'base')}<b>${isProj(c) ? 'No messages about this project yet' : 'No messages yet'}</b><span>Write the first one below.</span></div>` });
    // change only what is different: nothing flickers, pictures stay, and new messages can slide in
    const fresh = lastRoom !== c, old = new Map();
    if (fresh) box.innerHTML = '';
    lastRoom = c;
    const want = new Set(rows.map(x => x.k));
    [...box.children].forEach(el => { if (want.has(el._k)) old.set(el._k, el); else el.remove(); });
    let cur = box.firstElementChild;
    const tail = show.length - 6; let seen = 0;
    rows.forEach(x => {
      let el = old.get(x.k);
      if (x.m) seen++;
      if (!el || el._h !== x.h) {
        const t = document.createElement('template'); t.innerHTML = x.h.trim();
        const n = t.content.firstElementChild; n._k = x.k; n._h = x.h;
        if (el) { if (cur === el) cur = n; el.replaceWith(n); }
        else if (!fresh && x.m && slide && seen > tail) n.classList.add('come');
        el = n;
      }
      if (el === cur) cur = cur.nextElementSibling; else box.insertBefore(el, cur);
    });
    if (fresh) { box.classList.remove('swap'); void box.offsetWidth; box.classList.add('swap'); }
    if (stick) bottom();
    drawJump();
  }
  const bottom = smooth => { below = 0; stick = true; box.scrollTo({ top: box.scrollHeight, behavior: smooth && look.move ? 'smooth' : 'auto' }); };
  function drawJump() { jump.hidden = stick; jump.querySelector('span').textContent = below ? `${below} new` : 'Latest'; }
  let tall = 0;
  box.addEventListener('scroll', () => {
    if (box.clientHeight !== tall) { tall = box.clientHeight; if (stick) return bottom(); }   // the writing box grew, not you scrolling
    stick = box.scrollHeight - box.scrollTop - box.clientHeight < 90; if (stick) below = 0; drawJump();
  }, { passive: true });
  box.addEventListener('load', () => { if (stick) bottom(); }, true);   // a picture finished loading
  if (window.ResizeObserver) new ResizeObserver(() => { root.style.setProperty('--run', Math.round(box.clientWidth * 1.7) + 'px'); if (stick) bottom(); }).observe(box);
  jump.addEventListener('click', () => bottom(true));

  function earlier() {
    const r = room(channel), n = r.messages.length, h = box.scrollHeight, top = box.scrollTop;
    const keepPlace = () => { box.scrollTop = top + box.scrollHeight - h; };
    if (n > win) { win += STEP; stick = false; slide = false; drawRoom(); slide = true; keepPlace(); return; }
    r.limit = n + STEP * 2; win += STEP * 2; stick = false; slide = false;
    const b = $('[data-more]', box); if (b) A.busy(b, true, 'Loading…');
    load(true).then(() => { slide = true; keepPlace(); });
  }
  function reveal(id) {
    const all = room(channel).messages, at = all.findIndex(m => m.id === id);
    if (at === -1) return false;
    win = Math.max(win, all.length - at + 15); stick = false; slide = false; drawRoom(); slide = true;
    const el = [...box.children].find(x => x.dataset.id === id);
    if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2200); }
    stick = box.scrollHeight - box.scrollTop - box.clientHeight < 90; drawJump();
    return true;
  }
  function goTo(c, id) { if (c !== channel) go(c, id); else if (!reveal(id)) { need = id; load(true); } opt.onRoom && opt.onRoom(true); }

  /* ---------- buttons on a message ---------- */
  const menu = document.createElement('div'); menu.className = 'chat-rxmenu'; menu.hidden = true; root.appendChild(menu);
  menu.innerHTML = RX.map(e => `<button type="button" data-e="${e}" aria-label="React ${e}">${e}</button>`).join('');
  let menuFor = '';
  const shutMenu = () => { menu.hidden = true; menuFor = ''; };
  function openMenu(btn, id) {
    if (menuFor === id) return shutMenu();
    menuFor = id; menu.hidden = false;
    const r = root.getBoundingClientRect(), b = btn.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(r.width - menu.offsetWidth - 8, b.left - r.left - menu.offsetWidth / 2)) + 'px';
    menu.style.top = Math.max(8, b.top - r.top - menu.offsetHeight - 6) + 'px';
  }
  menu.addEventListener('click', e => { const b = e.target.closest('[data-e]'); if (b) { const id = menuFor; shutMenu(); react(id, b.dataset.e); } });
  document.addEventListener('click', e => { if (menuFor && !menu.contains(e.target) && !e.target.closest('[data-a="rx"]')) shutMenu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (menuFor) shutMenu(); else if (replying && root.contains(document.activeElement)) setReply(null); } });

  const msgOf = id => room(channel).messages.find(m => m.id === id) || (waiting[channel] || []).find(m => m.id === id);
  async function react(id, emoji) {
    const m = msgOf(id), c = channel; if (!m) return;
    const was = m.rx, rx = {}; Object.keys(was || {}).forEach(k => { rx[k] = was[k].slice(); });
    const who = rx[emoji] || [], on = who.includes(me());
    rx[emoji] = on ? who.filter(n => n !== me()) : who.concat(me()); if (!rx[emoji].length) delete rx[emoji];
    m.rx = rx; seq++; drawRoom();
    try { const r = await A.apiPost('chatReact', { id, emoji }); const m2 = room(c).messages.find(x => x.id === id); if (m2) m2.rx = r.rx; if (c === channel) { drawRoom(); load(false); } }
    catch (err) { m.rx = was; if (c === channel) drawRoom(); A.toast(err.message, true); }
  }
  function setReply(m) {
    replying = m ? { id: m.id, from: m.from, text: plain(m.text) || (m.att ? '📎 ' + m.att.n : '') } : null;
    replyBar.hidden = !replying;
    replyBar.innerHTML = replying ? `${ICO.reply}<div><b>Replying to ${esc(m.from === me() ? 'yourself' : m.from)}</b><span>${esc(replying.text.slice(0, 140))}</span></div><button type="button" class="icon-btn" aria-label="Cancel reply">✕</button>` : '';
    if (replying) { $('button', replyBar).addEventListener('click', () => setReply(null)); if (comp) comp.focus(); }
  }
  function editBox(m0) {
    const md = A.modal('Edit message', `<form class="stack"><textarea name="t" rows="5" maxlength="4000">${esc(m0.text)}</textarea>
      <p class="muted small" style="margin:0">Everyone sees the new text, marked "Edited".</p>
      <div class="modal-actions"><button type="button" data-close>Cancel</button><button class="btn-primary">Save</button></div></form>`);
    const ta = md.el.querySelector('textarea'); setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 30);
    md.el.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      const t = ta.value.trim(), btn = md.el.querySelector('.btn-primary');
      if (!t) { A.toast('The message can\'t be empty. Remove it with the bin instead.', true); return; }
      if (t === m0.text) { md.close(); return; }
      try { A.busy(btn, true, 'Saving…'); await A.apiPost('chatEdit', { id: m0.id, text: t }); const m = msgOf(m0.id); if (m) { m.text = t; m.edited = 'just now'; } md.close(); seq++; drawRoom(); load(true); }
      catch (err) { A.busy(btn, false); A.toast(err.message, true); }
    });
  }
  box.addEventListener('click', async e => {
    if (e.target.closest('[data-more]')) return earlier();
    const el = e.target.closest('.msg'); if (!el) return;
    const m = msgOf(el.dataset.id); if (!m) return;
    const done = e.target.closest('.chat-done'); if (done) { if (await A.completeTask(done.dataset.task, {})) load(true); return; }
    const goq = e.target.closest('[data-go]'); if (goq) return goTo(channel, goq.dataset.go);
    const r = e.target.closest('.msg-rx [data-e]'); if (r) return react(m.id, r.dataset.e);
    const b = e.target.closest('[data-a]');
    if (!b) { if (matchMedia('(hover: none)').matches && !e.target.closest('a, button')) { const on = el.classList.contains('tap'); $$('.msg.tap', box).forEach(x => x.classList.remove('tap')); el.classList.toggle('tap', !on); } return; }
    const a = b.dataset.a;
    if (a === 'rx') return openMenu(b, m.id);
    if (a === 'reply') return setReply(m);
    if (a === 'task') {   // the message becomes a task that stays open until someone finishes it
      const cp = /^p:[^|]*\|(.+)$/.exec(channel), link = (m.links || [])[0], at = (m.mentions || [])[0];
      const text = String(m.text || '').replace(/#\[([^\]]+)\]/g, '$1').replace(/\[task:[^\]]+\]/g, '').replace(/\s+/g, ' ').trim() || (m.att ? 'Look at ' + m.att.n : '');
      return A.reminderForm({ team: S ? S.team.map(n => ({ name: n })) : [], project: cp ? cp[1] : link ? link.name : '', projects: S && S.projects ? S.projects.map(p => p.name || p) : [], preset: { text: text.slice(0, 300), assignedTo: at || A.me() }, chatChannel: channel, onSaved: () => load(true) });
    }
    if (a === 'tag') { const ta = $('textarea', cmp), v = ta.value; comp.set((v && !/\s$/.test(v) ? v + ' ' : v) + '@' + m.from + ' '); setDraft(channel, ta.value); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); return; }
    if (a === 'edit') return editBox(m);
    if (a === 'again') { m._failed = false; m._wait = true; drawRoom(); return m._go(); }
    if (a === 'drop') { waiting[channel] = waiting[channel].filter(x => x !== m); return drawRoom(); }
    if (a === 'del') {
      if (!(await A.confirmBox('Remove this message for everyone?', 'Remove'))) return;
      const c = channel;
      try { el.classList.add('go'); await A.apiPost('chatDelete', { id: m.id }); if (rooms[c]) rooms[c].messages = rooms[c].messages.filter(x => x.id !== m.id); if (c === channel) { seq++; drawRoom(); load(true); } }
      catch (err) { el.classList.remove('go'); A.toast(err.message, true); }
    }
  });
  box.addEventListener('scroll', () => { if (menuFor) shutMenu(); }, { passive: true });

  /* ---------- Look: each person's own background, color and movement (kept on this device) ---------- */
  const BGS = [['glass', 'Glass light'], ['wall', 'Curtain wall'], ['aurora', 'Aurora'], ['rain', 'Rain'], ['plain', 'Plain']];
  const COLS = [['teal', 'ABCO teal'], ['blue', 'Blue'], ['violet', 'Violet'], ['green', 'Green'], ['amber', 'Amber'], ['rose', 'Rose']];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const look = Object.assign({ bg: 'glass', col: 'teal', move: calm ? 0 : 1 }, jget('abco_chat_look', {}));
  if (!BGS.some(b => b[0] === look.bg)) look.bg = 'glass';
  if (!COLS.some(b => b[0] === look.col)) look.col = 'teal';
  const lookBtn = q$('chat-lookbtn'), panel = document.createElement('div');
  panel.className = 'chat-look'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Chat look'); root.appendChild(panel);
  const pressed = on => `aria-pressed="${!!on}"`;
  function drawPanel() {
    const dark = A.currentTheme() === 'dark';
    panel.innerHTML = `<div class="look-h">Background</div><div class="look-bgs">${BGS.map(([k, n]) => `<button type="button" data-set="bg:${k}" ${pressed(look.bg === k)}><span class="look-tile" data-bg="${k}"><span class="chat-bg">${'<i></i>'.repeat(8)}</span></span>${n}</button>`).join('')}</div>
      <div class="look-h">Color</div><div class="look-cols">${COLS.map(([k, n]) => `<button type="button" data-set="col:${k}" data-col="${k}" ${pressed(look.col === k)} title="${n}" aria-label="${n}"></button>`).join('')}</div>
      <div class="look-row"><span>Movement</span><div class="look-seg"><button type="button" data-set="move:1" ${pressed(look.move)}>On</button><button type="button" data-set="move:0" ${pressed(!look.move)}>Off</button></div></div>
      <div class="look-row"><span>Hub theme</span><div class="look-seg"><button type="button" data-set="theme:light" ${pressed(!dark)}>Light</button><button type="button" data-set="theme:dark" ${pressed(dark)}>Dark</button></div></div>`;
  }
  function wear() { root.dataset.bg = look.bg; root.dataset.col = look.col; root.classList.toggle('still', !look.move); }
  wear();
  const lookShut = () => { panel.hidden = true; lookBtn.setAttribute('aria-expanded', 'false'); };
  lookBtn.addEventListener('click', () => { if (!panel.hidden) return lookShut(); drawPanel(); panel.hidden = false; lookBtn.setAttribute('aria-expanded', 'true'); });
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-set]'); if (!b) return;
    const [k, v] = b.dataset.set.split(':');
    if (k === 'theme') A.setTheme(v); else { look[k] = k === 'move' ? +v : v; jset('abco_chat_look', look); wear(); }
    $$('[data-set^="' + k + ':"]', panel).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  });
  document.addEventListener('click', e => { if (!panel.hidden && !panel.contains(e.target) && !lookBtn.contains(e.target)) lookShut(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { lookShut(); lookBtn.focus(); } });

  /* ---------- writing ---------- */
  const setDraft = (c, t) => { if (t.trim()) drafts[c] = t; else delete drafts[c]; jset(DRAFTS, drafts); };
  function mountBox() {
    const c = channel, nm = nameOf(c);
    if (cmp._for === c) return;
    cmp._for = c;
    comp = A.mountComposer(cmp, { channel: c, project: isProj(c) ? nm : '', board: isProj(c) ? c.slice(2).split('|')[0] : '', getProjects: () => names || [],
      placeholder: 'Message ' + nm + '…', extra: () => (replying ? { replyTo: replying.id } : {}),
      onSending: (text, load) => {   // your message, drawn before the server answers
        const t = now(), id = 'tmp' + Date.now() + Math.random().toString(36).slice(2, 5);
        const back = new Date(Date.now() - 120000), w = A.wall(back, 'America/New_York');
        (waiting[c] = waiting[c] || []).push({ id, time: t, _after: `${w.date} ${w.time}`, channel: c, from: me(), text, mentions: [], _wait: true, reply: replying || undefined });
        if (load) {   // this message's own ID: the server shows it to everyone first and then saves it once, also when it is sent again
          waiting[c][waiting[c].length - 1].cid = load.cid = 'C' + [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
          load.batch = !!(S && S.v >= 3);
        }
        setDraft(c, ''); setReply(null); newFrom = ''; stick = true; drawRoom(); bottom(true); typed = Date.now();
        return id;
      },
      onSent: (r, id) => {
        if (!id) { setDraft(c, ''); setReply(null); if (c === channel) { stick = true; load(true); } return; }   // a file or a task: the composer sent it itself
        const p = (waiting[c] || []).find(x => x.id === id);
        if (p) {
          waiting[c] = waiting[c].filter(x => x !== p); alias[r.id] = id;
          const m = { id: r.id, time: p.time, channel: c, from: p.from, text: p.text, mentions: [], reply: p.reply };
          if (rooms[c] && !rooms[c].messages.some(x => x.id === r.id)) rooms[c].messages.push(m);
          const li = S && [...S.channels, ...S.projects, ...S.dms].find(x => x.id === c); if (li) li.last = m;
        }
        if (c === channel) { seq++; drawList(); drawRoom(); load(true); }
      },
      onFailed: (text, id, err, again) => { const p = (waiting[c] || []).find(x => x.id === id); if (!p) return; p._wait = false; p._failed = true; p._go = again; if (c === channel) drawRoom(); A.toast(err.message, true); } });
    if (drafts[c]) comp.set(drafts[c]);
    const ta = $('textarea', cmp); ta.setAttribute('aria-label', 'Message ' + nm); ta.addEventListener('input', () => setDraft(c, ta.value));
    if (opt.focus !== false && matchMedia('(hover: hover)').matches) comp.focus();
  }

  function go(c, id) {
    opt.onRoom && opt.onRoom(true, c);
    if (c === channel && !id && !opening) { bottom(true); return; }
    channel = c; opening = true; stick = true; below = 0; win = STEP; newFrom = ''; need = id || ''; setReply(null); shutMenu();
    find.placeholder = 'Find a person, project or message'; if (!id) find.value = '';
    if (S) {
      const n = (S.unread || {})[c] || 0;
      if (n) { if (!room(c).none) markNew(room(c).messages, n); S.unread = Object.assign({}, S.unread, { [c]: 0 }); }
      drawList(); drawHead(); drawRoom(); if (names) mountBox(); else { cmp._for = ''; mountBox(); }
    }
    q$('chat-room').classList.add('is-loading');
    load(true);
  }
  q$('chat-back').addEventListener('click', () => opt.onRoom && opt.onRoom(false));
  window.addEventListener('beforeunload', e => { if (Object.values(waiting).some(l => l.some(m => m._wait))) e.preventDefault(); });

  drawList(); drawHead(); drawRoom(); if (S) mountBox();
  q$('chat-room').classList.add('is-loading');
  const paused = () => document.hidden || (opt.active && !opt.active());
  if (!paused()) load(true);
  const tick = () => { if (paused()) { away = true; return; } if (flying > 0 && Date.now() - flyAt < 25000) return; load(!S); };
  /* A page left open keeps running the version it started with. When a newer one is on the site, it reloads itself:
     never while a message is being sent or a window is open, and what you were typing is kept. */
  const ver = t => (String(t).match(/chat\.js\?v=(\d+)/) || [])[1], mine = ver([...document.scripts].map(x => x.src).join(' '));
  async function newer() {
    try {
      const v = ver(await (await fetch(location.pathname, { cache: 'no-store' })).text());
      if (!v || !mine || +v <= +mine || sessionStorage.getItem('abco_chat_v') === v) return;
      if (Object.values(waiting).some(l => l.length) || document.querySelector('.modal-backdrop') || $('.cmp-file', cmp) || replying) return;
      sessionStorage.setItem('abco_chat_v', v); location.reload();
    } catch (e) { /* offline: next time */ }
  }
  let looked = Date.now();
  const checkNew = () => { if (!document.hidden && Date.now() - looked > 60000) { looked = Date.now(); newer(); } };
  setInterval(checkNew, 300000); document.addEventListener('visibilitychange', checkNew);
  /* While a question waits at the server (quick) this is only a safety net. Otherwise: every 3 seconds while people are writing here, every 8 when it is quiet. */
  let checked = Date.now();
  cmp.addEventListener('input', () => { typed = Date.now(); });
  const lively = () => Date.now() - Math.max(typed, room(channel).fresh || 0) < 180000;
  setInterval(() => { if (Date.now() - checked >= (quickUp ? 20000 : lively() ? 3000 : 8000)) { checked = Date.now(); tick(); } if (!asking) wait(); }, 500);
  document.addEventListener('visibilitychange', tick);
  return { go, refresh: () => { newer(); return load(true); }, tick, channel: () => channel };
};
