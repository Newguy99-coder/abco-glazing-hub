// ABCO Glazing — "Amir", the in-app project assistant (chat drawer, bottom right).
// Loaded after app.js on every signed-in page. Talks only to our Apps Script (action "assistant"):
// no keys or sheet links live in the browser. Every change is shown as a confirm card first.
(() => {
  const A = window.ABCO;
  if (!A || /login\.html$/.test(location.pathname) || !A.session()) return;
  const BOT = (A.cfg && A.cfg.BOT_NAME) || 'Amir';
  const { esc } = A;
  const KEY = 'abco_bot_log_' + ((A.session() || {}).email || '');
  const MAX_KEEP = 40;
  const TYPING = [BOT + ' is checking your board…', BOT + ' is flipping through the sheet…', BOT + ' is on it…', BOT + ' is measuring twice…'];

  /* ---------- styles (kept here so the widget is one file) ---------- */
  const css = `
  .bot-fab{position:fixed;right:16px;bottom:16px;z-index:250;width:64px;height:64px;border-radius:20px;border:none;padding:0;
    background:transparent;filter:drop-shadow(0 6px 14px rgba(11,16,22,.28));display:flex;align-items:center;justify-content:center;cursor:pointer;transition:transform .15s ease}
  .bot-fab:hover{transform:translateY(-2px);border:none;background:transparent}
  .bot-fab svg{width:62px;height:62px;overflow:visible}
  .bot-eyes{transform-origin:20px 18px;animation:botblink 5s infinite}
  @keyframes botblink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.12)}}
  .bot-led{animation:botled 2.4s ease-in-out infinite}
  @keyframes botled{0%,100%{opacity:1}50%{opacity:.45}}
  .bot-panel,.bot-hint,.bot-panel textarea,.bot-panel button{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","SF Pro Display","Helvetica Neue",system-ui,"Segoe UI",Roboto,Arial,sans-serif;-webkit-font-smoothing:antialiased}
  .bot-fab.pop{animation:botpop .5s cubic-bezier(.3,1.5,.6,1) both}
  @keyframes botpop{from{transform:scale(.3);opacity:0}to{transform:none;opacity:1}}
  .bot-fab.wave svg{animation:botwave 1.1s ease-in-out 2;transform-origin:50% 90%}
  @keyframes botwave{0%,100%{transform:rotate(0)}25%{transform:rotate(-10deg)}75%{transform:rotate(10deg)}}
  .bot-hint{position:fixed;right:90px;bottom:30px;z-index:250;background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:14px 14px 4px 14px;padding:8px 12px;font-size:.86rem;font-weight:600;box-shadow:var(--shadow);cursor:pointer;opacity:0;transform:translateX(8px);transition:opacity .25s,transform .25s}
  .bot-hint.show{opacity:1;transform:none}
  body.has-lt-tabs .bot-hint{bottom:calc(88px + env(safe-area-inset-bottom))}
  body.bot-high .bot-hint{bottom:106px}
  .bot-fab .bot-dot{position:absolute;top:6px;right:6px;width:11px;height:11px;border-radius:50%;background:var(--danger);border:2px solid var(--surface)}
  body.has-lt-tabs .bot-fab{bottom:calc(78px + env(safe-area-inset-bottom))}
  body.bot-high .bot-fab{bottom:96px}
  .bot-panel{position:fixed;right:18px;bottom:86px;z-index:251;width:min(400px,calc(100vw - 24px));height:min(600px,calc(100vh - 120px));
    background:var(--surface);color:var(--text);border:1px solid var(--border);border-radius:16px;box-shadow:var(--shadow);display:flex;flex-direction:column;overflow:hidden;
    opacity:0;transform:translateY(12px) scale(.98);pointer-events:none;transition:opacity .16s ease,transform .16s ease}
  .bot-panel.open{opacity:1;transform:none;pointer-events:auto}
  body.has-lt-tabs .bot-panel{bottom:calc(144px + env(safe-area-inset-bottom));height:min(560px,calc(100vh - 170px))}
  body.bot-high .bot-panel{bottom:162px}
  @media (max-width:560px){.bot-panel,body.has-lt-tabs .bot-panel,body.bot-high .bot-panel{right:0;left:0;bottom:0;width:100%;height:min(88vh,100%);border-radius:16px 16px 0 0}}
  .bot-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:linear-gradient(120deg,var(--rail),color-mix(in srgb,var(--rail) 78%,#36c5d6));color:#fff}
  .bot-ava{width:40px;height:40px;border-radius:12px;background:rgba(54,197,214,.16);display:flex;align-items:center;justify-content:center;flex:none}
  .bot-ava svg{width:32px;height:32px;overflow:visible}
  .bot-title{flex:1;line-height:1.15}.bot-title b{display:block;font-size:.98rem}.bot-title small{color:var(--rail-ink);font-size:.74rem}
  .bot-head button{background:transparent;border:none;color:var(--rail-ink);font-size:1.1rem;padding:6px 8px;min-width:36px;min-height:36px}
  .bot-head button:hover{color:#fff;border:none}
  .bot-log{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:var(--bg)}
  .bot-msg{max-width:88%;padding:9px 12px;border-radius:14px;font-size:.9rem;line-height:1.42;white-space:pre-wrap;word-wrap:break-word}
  .bot-msg.me{align-self:flex-end;background:linear-gradient(135deg,var(--accent),color-mix(in srgb,var(--accent) 82%,#0b1a2a));color:#fff;border-bottom-right-radius:4px}
  [data-theme="dark"] .bot-msg.me{color:var(--accent-ink)}
  .bot-msg.bot{align-self:flex-start;background:var(--surface);border:1px solid var(--border);border-bottom-left-radius:4px}
  .bot-msg.err{border-color:var(--danger);background:var(--danger-soft)}
  .bot-items{align-self:stretch;display:flex;flex-direction:column;gap:6px}
  .bot-task{display:flex;gap:8px;align-items:flex-start;background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:8px 10px;font-size:.85rem;text-align:left;width:100%;color:var(--text)}
  button.bot-task:hover{border-color:var(--accent)}
  .bot-task .t{flex:1;min-width:0}.bot-task .t b{font-weight:600;display:block}
  .bot-task .m{color:var(--muted);font-size:.76rem}
  .bot-task .late{color:var(--danger);font-weight:600}
  .bot-task .ok{flex:none;font-size:.78rem;padding:4px 8px;border-radius:8px;border:1px solid var(--border);background:var(--surface);color:var(--text);min-height:30px}
  .bot-confirm{align-self:stretch;border:1px solid var(--accent);background:var(--accent-soft);border-radius:12px;padding:10px 12px;font-size:.88rem}
  .bot-confirm.danger{border-color:var(--danger);background:var(--danger-soft)}
  .bot-confirm .row{display:flex;gap:8px;margin-top:8px;justify-content:flex-end}
  .bot-confirm .row button{min-height:36px}
  .bot-confirm.done{opacity:.6}
  .bot-choices{align-self:stretch;display:flex;flex-wrap:wrap;gap:6px}
  .bot-choices button{font-size:.84rem;padding:7px 12px;border-radius:999px;border:1px solid var(--accent);background:var(--accent-soft);color:var(--text);min-height:34px}
  .bot-choices button:hover{background:var(--accent);color:#fff}
  .bot-choices button:disabled{opacity:.5}.bot-choices button.picked{opacity:1;background:var(--accent);color:#fff}
  .bot-links{align-self:flex-start;display:flex;flex-wrap:wrap;gap:6px}
  .bot-links a{font-size:.82rem;padding:6px 11px;border-radius:9px;border:1px solid var(--border);background:var(--surface);color:var(--accent);text-decoration:none;font-weight:600}
  .bot-links a:hover{border-color:var(--accent)}
  .bot-chips{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px 0;background:var(--surface)}
  .bot-chips button{font-size:.8rem;padding:6px 10px;border-radius:999px;border:1px solid var(--border);background:var(--surface);color:var(--text);min-height:32px}
  .bot-chips button:hover{border-color:var(--accent);color:var(--accent)}
  .bot-form{display:flex;gap:8px;padding:10px 12px 12px;background:var(--surface);border-top:1px solid var(--border)}
  .bot-form textarea{flex:1;resize:none;min-height:40px;max-height:110px;font:inherit;font-size:.9rem;padding:9px 11px;border-radius:12px}
  .bot-form button{min-width:44px;min-height:40px;border-radius:12px}
  .bot-typing{align-self:flex-start;color:var(--muted);font-size:.82rem;display:flex;gap:6px;align-items:center}
  .bot-typing i{width:6px;height:6px;border-radius:50%;background:var(--accent);animation:botb 1s infinite ease-in-out}
  .bot-typing i:nth-child(2){animation-delay:.15s}.bot-typing i:nth-child(3){animation-delay:.3s}
  @keyframes botb{0%,80%,100%{opacity:.25}40%{opacity:1}}
  .bot-form .bot-clip{background:var(--surface);border:1px solid var(--border);color:var(--muted);padding:0;justify-content:center}
  .bot-form .bot-clip:hover{color:var(--accent);border-color:var(--accent)}.bot-clip svg{width:19px;height:19px}
  .bot-files{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px 0;background:var(--surface);font-size:.8rem}
  .bot-files span{display:inline-flex;align-items:center;gap:4px;max-width:100%;padding:4px 4px 4px 10px;border-radius:9px;background:var(--accent-soft);color:var(--text);overflow-wrap:anywhere}
  .bot-files button{border:none;background:none;min-height:26px;padding:2px 7px;color:var(--muted)}.bot-files button:hover{color:var(--danger)}
  .bot-files .see{border:1px dashed var(--accent);border-radius:9px;color:var(--accent);padding:4px 10px}
  .bot-src{align-self:stretch;font-size:.8rem;color:var(--muted)}.bot-src ol{margin:4px 0 0;padding-left:20px}.bot-src a{color:var(--accent);overflow-wrap:anywhere}
  .bot-panel.drop{outline:3px dashed var(--accent);outline-offset:-6px}
  .bot-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
  @media (prefers-reduced-motion:reduce){.bot-fab,.bot-panel,.bot-hint{transition:none}.bot-typing i,.bot-fab.pop,.bot-fab.wave svg,.bot-eyes,.bot-led{animation:none}}
  @media print{.bot-fab,.bot-panel{display:none!important}}`;
  const style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);

  // Robo-Amir: a dark chat-bubble robot head with cyan eyes, smile and antenna (from the Dec 18 reference logo)
  const FACE = `<svg viewBox="0 0 40 40" aria-hidden="true">
    <line x1="20" y1="4.5" x2="20" y2="9" stroke="#36c5d6" stroke-width="2" stroke-linecap="round"/>
    <circle class="bot-led" cx="20" cy="3.6" r="2.4" fill="#36c5d6"/>
    <rect x="1.6" y="16.5" width="4.2" height="9" rx="2.1" fill="#36c5d6"/><rect x="34.2" y="16.5" width="4.2" height="9" rx="2.1" fill="#36c5d6"/>
    <path d="M14 8.5h12a9.5 9.5 0 0 1 9.5 9.5v6a9.5 9.5 0 0 1-9.5 9.5H14.2l-3.6 3.6a1.1 1.1 0 0 1-1.6 0l-1.5-1.5a1.1 1.1 0 0 1-.1-1.4A9.5 9.5 0 0 1 4.5 24v-6A9.5 9.5 0 0 1 14 8.5z" fill="#13313a" stroke="#36c5d6" stroke-opacity=".35" stroke-width=".8"/>
    <g class="bot-eyes"><rect x="12.4" y="14.6" width="4.6" height="6.6" rx="2.3" fill="#36c5d6"/><rect x="23" y="14.6" width="4.6" height="6.6" rx="2.3" fill="#36c5d6"/></g>
    <path d="M12.9 24.6c.2-.4.6-.5 1-.3 3.8 1.6 8.4 1.6 12.2 0 .4-.2.8-.1 1 .3.4.8.2 1.8-.7 2.7-1.9 1.6-4.1 2.4-6.4 2.4s-4.5-.8-6.4-2.4c-.9-.9-1.1-1.9-.7-2.7z" fill="#36c5d6"/></svg>`;

  /* ---------- the widget ---------- */
  if (document.querySelector('.lt-tabs')) document.body.classList.add('has-lt-tabs');
  if (/chat\.html$/.test(location.pathname)) document.body.classList.add('bot-high');   // keep clear of the chat Send button

  const fab = document.createElement('button');
  fab.type = 'button'; fab.className = 'bot-fab'; fab.setAttribute('aria-label', 'Open ' + BOT + ', your project assistant');
  fab.setAttribute('aria-expanded', 'false'); fab.title = BOT + ' · project assistant';
  fab.innerHTML = FACE;
  const panel = document.createElement('section');
  panel.className = 'bot-panel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', BOT + ' project assistant'); panel.hidden = true;
  panel.innerHTML = `
    <div class="bot-head"><span class="bot-ava">${FACE}</span>
      <div class="bot-title"><b>${esc(BOT)}</b><small>Robo Amir · your project helper 🤖</small></div>
      <button type="button" data-clear title="Clear this conversation" aria-label="Clear conversation">⟲</button>
      <button type="button" data-close title="Close" aria-label="Close">✕</button></div>
    <div class="bot-log" aria-live="polite" aria-relevant="additions"></div>
    <div class="bot-chips"></div><div class="bot-files" hidden></div>
    <form class="bot-form"><button type="button" class="bot-clip" title="Add a PDF or picture" aria-label="Add a PDF or picture"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/></svg></button>
      <input type="file" hidden multiple accept="application/pdf,image/png,image/jpeg,image/webp" /><label class="bot-sr" for="botInput">Message ${esc(BOT)}</label>
      <textarea id="botInput" rows="1" maxlength="20000" placeholder="Ask me anything…"></textarea>
      <button class="btn-primary" type="submit" aria-label="Send">➤</button></form>`;
  fab.style.visibility = 'hidden';
  document.body.append(fab, panel);
  // Amir walks in once the page has settled (after the welcome screen), waves, and says hi once per visit
  const arrive = () => {
    fab.style.visibility = ''; fab.classList.add('pop');
    let seen = false; try { seen = !!sessionStorage.getItem('abco_bot_hint'); sessionStorage.setItem('abco_bot_hint', '1'); } catch (e) { /* fine */ }
    if (seen) return;
    setTimeout(() => {
      if (panel.classList.contains('open')) return;
      fab.classList.add('wave');
      const hint = document.createElement('div'); hint.className = 'bot-hint'; hint.textContent = 'Salaam! Need a hand with your tasks? 👋';
      hint.addEventListener('click', () => { hint.remove(); open(); });
      document.body.appendChild(hint);
      requestAnimationFrame(() => hint.classList.add('show'));
      setTimeout(() => { hint.classList.remove('show'); setTimeout(() => hint.remove(), 300); }, 6000);
    }, 900);
  };
  const settle = () => setTimeout(arrive, document.querySelector('.hi-splash') || !sessionStorage.getItem('abco_bot_hint') ? 3800 : 400);
  if (document.readyState === 'complete') settle(); else window.addEventListener('load', settle, { once: true });
  const log = panel.querySelector('.bot-log'), chips = panel.querySelector('.bot-chips'), form = panel.querySelector('form'), input = panel.querySelector('textarea');

  let pending = null;   // the confirm card on screen, so typing "yes" or "no" answers it
  let expect = '', busy = false, greeted = false, changed = false;
  let history = [];
  try { history = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { history = []; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(history.slice(-MAX_KEEP))); } catch (e) { /* storage full */ } };

  const scroll = () => { log.scrollTop = log.scrollHeight; };
  function bubble(who, text, cls = '') {
    const d = document.createElement('div');
    d.className = 'bot-msg ' + who + (cls ? ' ' + cls : '');
    d.textContent = text;
    log.appendChild(d); scroll();
    return d;
  }
  function dueLabel(t) {
    if (!t.due) return 'No due date';
    const info = A.dueInfo ? A.dueInfo(t.due) : null;
    return info && info.label ? info.label : 'Due ' + t.due;
  }
  function items(list, pick) {
    if (!list || !list.length) return;
    const box = document.createElement('div'); box.className = 'bot-items';
    list.forEach(t => {
      const meta = [t.project, t.to && t.to !== A.me() ? 'for ' + t.to : '', t.from && t.from !== A.me() && t.to === A.me() ? 'from ' + t.from : ''].filter(Boolean).join(' · ');
      const inner = `<span class="t"><b>${esc(t.text)}</b><span class="m ${t.late ? 'late' : ''}">${esc(dueLabel(t))}</span>${meta ? `<span class="m"> · ${esc(meta)}</span>` : ''}</span>`;
      let el;
      if (pick) {
        el = document.createElement('button'); el.type = 'button'; el.className = 'bot-task'; el.innerHTML = inner;
        el.addEventListener('click', () => act({ type: 'pick', id: t.id, op: pick.op, newDue: pick.newDue || '' }, t.text));
      } else {
        el = document.createElement('div'); el.className = 'bot-task'; el.innerHTML = inner;
        if (t.to === A.me()) {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'ok'; b.textContent = '✓ Done';
          b.setAttribute('aria-label', 'Mark "' + t.text + '" done');
          b.addEventListener('click', () => act({ type: 'pick', id: t.id, op: 'done' }, 'Mark "' + t.text + '" done'));
          el.appendChild(b);
        }
      }
      box.appendChild(el);
    });
    log.appendChild(box); scroll();
  }
  function confirmCard(c) {
    const box = document.createElement('div'); box.className = 'bot-confirm' + (c.danger ? ' danger' : '');
    box.innerHTML = `<div>${esc(c.summary)}</div><div class="row"><button type="button" data-no>Not now</button><button type="button" class="${c.danger ? '' : 'btn-primary'}" data-yes>${esc(c.label || 'Confirm')}</button></div>`;
    const finish = msg => { if (pending && pending.box === box) pending = null; box.classList.add('done'); box.querySelectorAll('button').forEach(b => { b.disabled = true; }); if (msg) box.querySelector('.row').textContent = msg; };
    box.querySelector('[data-no]').addEventListener('click', () => { finish('Skipped'); bubble('bot', 'No problem, nothing changed.'); remember('bot', 'No problem, nothing changed.'); });
    box.querySelector('[data-yes]').addEventListener('click', async () => { finish('Confirmed'); await act(c.act, null); });
    log.appendChild(box); scroll();
    pending = { box, yes: box.querySelector('[data-yes]'), no: box.querySelector('[data-no]') };
    setTimeout(() => box.querySelector('[data-yes]').focus(), 50);
  }
  // "Who should I ask?" buttons: each one sends its action to the server, once
  function choices(list) {
    const box = document.createElement('div'); box.className = 'bot-choices';
    list.forEach(c => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = c.label;
      b.addEventListener('click', () => { box.querySelectorAll('button').forEach(x => { x.disabled = true; }); b.classList.add('picked'); act(c.act, c.label); });
      box.appendChild(b);
    });
    log.appendChild(box); scroll();
  }
  // "Open it" buttons: only our own pages, or Google Drive/Docs links
  function links(list) {
    const box = document.createElement('div'); box.className = 'bot-links';
    list.forEach(l => {
      const url = String(l.url || '');
      const own = /^[a-z][a-z-]*\.html(\?[^#\s]*)?$/i.test(url), google = /^https:\/\/(drive|docs)\.google\.com\//.test(url);
      const search = /^https:\/\/www\.google\.com\/search\?q=[^\s"'<>]+$/.test(url); if (!own && !google && !search) return;
      const a = document.createElement('a'); a.href = url; a.textContent = l.label; a.className = 'btn-sm';
      if (google || search) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      box.appendChild(a);
    });
    if (box.children.length) { log.appendChild(box); scroll(); }
  }
  function setChips(list) {
    chips.innerHTML = '';
    (list || []).slice(0, 4).forEach(label => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
      b.addEventListener('click', () => ask(label));
      chips.appendChild(b);
    });
    chips.hidden = !chips.children.length;
    scroll();   // showing or hiding the chips resizes the log, so keep the newest message in view
  }
  function typing(on) {
    let t = log.querySelector('.bot-typing');
    if (on && !t) { t = document.createElement('div'); t.className = 'bot-typing'; t.innerHTML = `<i></i><i></i><i></i><span>${esc(TYPING[Math.floor(Math.random() * TYPING.length)])}</span>`; log.appendChild(t); scroll(); }
    if (!on && t) t.remove();
  }
  function remember(who, text) { history.push({ who, text }); save(); }
  /** Where a web answer came from. These go to other sites, so they open in a new tab. */
  function sources(list) {
    const good = (list || []).filter(s => /^https:\/\/[^\s"'<>]+$/.test(String(s.url || ''))).slice(0, 8); if (!good.length) return;
    const box = document.createElement('div'); box.className = 'bot-src'; box.innerHTML = '<b>Sources</b><ol>' + good.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title || s.url)}</a>${s.date ? ' · ' + esc(s.date) : ''}</li>`).join('') + '</ol>';
    log.appendChild(box); scroll();
  }
  /** Google's search suggestions, shown as Google sends them. The frame can't run scripts or reach this page. */
  function suggest(html) {
    if (!html) return;
    const f = document.createElement('iframe'); f.className = 'bot-gs'; f.title = 'Google Search suggestions'; f.setAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox'); f.referrerPolicy = 'no-referrer';
    f.style.cssText = 'width:100%;height:64px;border:0;display:block;flex:none;color-scheme:light dark'; f.srcdoc = '<!doctype html><base target="_blank"><style>body{margin:0}</style>' + String(html);
    log.appendChild(f); scroll();
  }
  /** keep: what goes into the history on this computer. An answer about a file is shown, not stored. */
  function show(res, keep) {
    if (!res) return;
    if (res.reply) { bubble('bot', res.reply); remember('bot', keep || res.reply); }
    sources(res.sources); suggest(res.suggest);
    items(res.items, res.pick ? { op: res.pick, newDue: res.newDue } : null);
    if (res.confirm) confirmCard(res.confirm);
    if (res.actions && res.actions.length) choices(res.actions);
    if (res.links && res.links.length) links(res.links);
    expect = res.expect || '';
    setChips(res.actions && res.actions.length ? [] : res.chips || (res.confirm || res.expect ? [] : null) || []);
    if (res.changed) { changed = true; try { A.refreshBell(); } catch (e) { /* fine */ } }
  }

  async function call(payload) {
    busy = true; typing(true); form.querySelector('[type=submit]').disabled = true;
    try { return await A.apiPost('assistant', payload); }
    catch (err) {
      const msg = /reach the ABCO server/.test(err.message) ? "I couldn't reach the ABCO server. Check your connection and try again." : 'Hmm, that didn\'t work: ' + err.message;
      bubble('bot', msg, 'err');
      return null;
    } finally { busy = false; typing(false); form.querySelector('[type=submit]').disabled = false; }
  }
  /* ---------- files: they stay attached until removed, so follow-up questions work ---------- */
  const tray = panel.querySelector('.bot-files'), clip = panel.querySelector('.bot-clip'), picker = panel.querySelector('input[type=file]'), MAX = 15e6;
  let files = [];
  const b64 = file => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('That file can\'t be opened')); r.readAsDataURL(file); });
  function drawTray() {
    const sheet = window.ABCO_SHEET, on = sheet && files.some(f => f.name === sheet.name);
    tray.innerHTML = files.map((f, i) => `<span>${esc(f.name)}<button type="button" data-x="${i}" aria-label="Remove ${esc(f.name)}">✕</button></span>`).join('') + (sheet && !on ? '<button type="button" class="see">Read the open sheet</button>' : '');
    tray.hidden = !tray.children.length;
    tray.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', () => { files.splice(+b.dataset.x, 1); drawTray(); }));
    const see = tray.querySelector('.see'); if (see) see.addEventListener('click', async () => {
      see.disabled = true; see.textContent = 'Getting the sheet…';
      try { const s = window.ABCO_SHEET, r = await s.read(); files = files.filter(f => !f.sheet).concat({ name: s.name, mime: r.mime, data: r.data, text: r.text, sheet: true }); } catch (e) { A.toast('The sheet can\'t be read just now: ' + e.message, true); }
      drawTray(); input.focus();
    });
  }
  async function attach(list) {
    for (const f of Array.from(list || [])) {
      if (!/^(application\/pdf|image\/(png|jpeg|webp))$/.test(f.type)) { A.toast(f.name + ': I can read PDF, PNG, JPG and WEBP files', true); continue; }
      if (files.length >= 4) { A.toast('Four files at a time', true); break; }
      if (files.reduce((n, x) => n + x.data.length, 0) + f.size * 4 / 3 > MAX) { A.toast(f.name + ' is too large. Files can be about 11 MB together.', true, 7000); continue; }
      try { files.push({ name: f.name, mime: f.type, data: await b64(f) }); } catch (e) { A.toast(e.message, true); }
    }
    drawTray(); input.focus();
  }
  clip.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => { attach(picker.files); picker.value = ''; });
  panel.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); panel.classList.add('drop'); } });
  panel.addEventListener('dragleave', e => { if (!panel.contains(e.relatedTarget)) panel.classList.remove('drop'); });
  panel.addEventListener('drop', e => { panel.classList.remove('drop'); if (e.dataTransfer.files.length) { e.preventDefault(); attach(e.dataTransfer.files); } });

  /** The bid or job the person has open: a pop-up on a board, a job on Job Pricing, or a project chat. The server only accepts names that are on the boards. */
  function openProject() {
    const page = location.pathname.split('/').pop(), q = new URLSearchParams(location.search);
    if (/^(estimation|pm)\.html$/.test(page)) {
      const h = [...document.querySelectorAll('.modal-backdrop.open .modal-head h3')].map(x => x.textContent.replace(/^Proposal sent — /, '').trim()).filter(Boolean); return h[0] || undefined;
    }
    const c = q.get('c') || '';
    return q.get('job') || q.get('project') || (c.startsWith('p:') ? c.split('|').slice(1).join('|') : '') || undefined;
  }
  const where = () => ({ page: location.pathname.split('/').pop() || 'index.html', context: window.ABCO_CONTEXT || undefined, project: openProject() });
  async function ask(text) {
    text = String(text || '').trim();
    if (busy || (!text && !files.length)) return;
    if (pending && !files.length) {   // a typed yes or no answers the card that is waiting
      const yes = /^(yes|yeah|yep|yup|ok|okay|sure|confirm|do it|go ahead|send it|yes please)[.! ]*$/i.test(text), no = /^(no|nope|nah|cancel|never ?mind|don'?t|stop|not now)[.! ]*$/i.test(text);
      if (yes || no) { bubble('me', text); remember('me', text); (yes ? pending.yes : pending.no).click(); return; }
      pending = null;   // they moved on: a later "yes" is not about this card
    }
    if (files.length) {
      const names = files.map(f => f.name).join(', '); bubble('me', (text || 'Summarize this') + '\n📎 ' + names); remember('me', (text || 'Summarize this') + ' (' + names + ')'); setChips([]); expect = '';
      show(await call({ op: 'read', text, files: files.map(f => ({ name: f.name, mime: f.mime, data: f.data })), sheetText: files.map(f => f.text || '').join('\n').trim() || undefined, ...where() }), 'I answered about ' + names + '. Answers about files are not kept here.');
      return;
    }
    bubble('me', text); remember('me', text);
    setChips([]);
    const want = expect; expect = '';
    show(await call({ op: 'ask', text, expect: want, ...where() }));
  }
  async function act(a, echo) {
    if (busy) return;
    pending = null;
    if (echo) { bubble('me', echo); remember('me', echo); }
    show(await call({ op: 'do', act: a }));
  }

  async function open() {
    panel.hidden = false; drawTray();
    requestAnimationFrame(() => panel.classList.add('open'));
    fab.setAttribute('aria-expanded', 'true');
    const dot = fab.querySelector('.bot-dot'); if (dot) dot.remove();
    document.querySelectorAll('.bot-hint').forEach(h => h.remove());
    if (!greeted) {
      greeted = true;
      history.slice(-12).forEach(h => bubble(h.who, h.text));
      if (history.length) bubble('bot', '— earlier messages above —').style.opacity = '.55';
      show(await call({ op: 'hello', ...where() }));
    }
    setTimeout(() => input.focus(), 60);
  }
  function close() {
    panel.classList.remove('open');
    fab.setAttribute('aria-expanded', 'false');
    setTimeout(() => { if (!panel.classList.contains('open')) panel.hidden = true; }, 180);
    fab.focus();
    if (changed) { changed = false; const r = document.querySelector('#refreshBtn'); if (r) r.click(); }   // show the new/changed tasks on the page
  }
  fab.addEventListener('click', () => (panel.classList.contains('open') ? close() : open()));
  panel.querySelector('[data-close]').addEventListener('click', close);
  panel.querySelector('[data-clear]').addEventListener('click', () => { history = []; files = []; pending = null; save(); log.innerHTML = ''; greeted = false; open(); });
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  form.addEventListener('submit', e => { e.preventDefault(); const v = input.value; input.value = ''; input.style.height = ''; ask(v); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 110) + 'px'; });

  // Opens from any link to #assistant (e.g. a "Ask Amir" button elsewhere on the site)
  if (location.hash === '#assistant') open();
  window.addEventListener('hashchange', () => { if (location.hash === '#assistant') open(); });
  window.ABCO_BOT = { open, close, ask };
})();
