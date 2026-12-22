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
  .bot-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:var(--rail);color:#fff}
  .bot-ava{width:40px;height:40px;border-radius:12px;background:rgba(54,197,214,.16);display:flex;align-items:center;justify-content:center;flex:none}
  .bot-ava svg{width:32px;height:32px;overflow:visible}
  .bot-title{flex:1;line-height:1.15}.bot-title b{display:block;font-size:.98rem}.bot-title small{color:var(--rail-ink);font-size:.74rem}
  .bot-head button{background:transparent;border:none;color:var(--rail-ink);font-size:1.1rem;padding:6px 8px;min-width:36px;min-height:36px}
  .bot-head button:hover{color:#fff;border:none}
  .bot-log{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:var(--bg)}
  .bot-msg{max-width:88%;padding:9px 12px;border-radius:14px;font-size:.9rem;line-height:1.42;white-space:pre-wrap;word-wrap:break-word}
  .bot-msg.me{align-self:flex-end;background:var(--accent);color:#fff;border-bottom-right-radius:4px}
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
    <div class="bot-chips"></div>
    <form class="bot-form"><label class="bot-sr" for="botInput">Message ${esc(BOT)}</label>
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
    const finish = msg => { box.classList.add('done'); box.querySelectorAll('button').forEach(b => { b.disabled = true; }); if (msg) box.querySelector('.row').textContent = msg; };
    box.querySelector('[data-no]').addEventListener('click', () => { finish('Skipped'); bubble('bot', 'No problem, nothing changed.'); remember('bot', 'No problem, nothing changed.'); });
    box.querySelector('[data-yes]').addEventListener('click', async () => { finish('Confirmed'); await act(c.act, null); });
    log.appendChild(box); scroll();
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
      const own = /^[a-z]+\.html(\?[^#\s]*)?$/i.test(url), google = /^https:\/\/(drive|docs)\.google\.com\//.test(url);
      if (!own && !google) return;
      const a = document.createElement('a'); a.href = url; a.textContent = l.label; a.className = 'btn-sm';
      if (google) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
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
  function show(res) {
    if (!res) return;
    if (res.reply) { bubble('bot', res.reply); remember('bot', res.reply); }
    items(res.items, res.pick ? { op: res.pick, newDue: res.newDue } : null);
    if (res.confirm) confirmCard(res.confirm);
    if (res.actions && res.actions.length) choices(res.actions);
    if (res.links && res.links.length) links(res.links);
    expect = res.expect || '';
    setChips(res.actions && res.actions.length ? [] : res.chips || (res.confirm || res.expect ? [] : null) || []);
    if (res.changed) { changed = true; try { A.refreshBell(); } catch (e) { /* fine */ } }
  }

  async function call(payload) {
    busy = true; typing(true); form.querySelector('button').disabled = true;
    try { return await A.apiPost('assistant', payload); }
    catch (err) {
      const msg = /reach the ABCO server/.test(err.message) ? "I couldn't reach the ABCO server. Check your connection and try again." : 'Hmm, that didn\'t work: ' + err.message;
      bubble('bot', msg, 'err');
      return null;
    } finally { busy = false; typing(false); form.querySelector('button').disabled = false; }
  }
  async function ask(text) {
    text = String(text || '').trim();
    if (!text || busy) return;
    bubble('me', text); remember('me', text);
    setChips([]);
    const want = expect; expect = '';
    show(await call({ op: 'ask', text, expect: want, page: location.pathname.split('/').pop() }));
  }
  async function act(a, echo) {
    if (busy) return;
    if (echo) { bubble('me', echo); remember('me', echo); }
    show(await call({ op: 'do', act: a }));
  }

  async function open() {
    panel.hidden = false;
    requestAnimationFrame(() => panel.classList.add('open'));
    fab.setAttribute('aria-expanded', 'true');
    const dot = fab.querySelector('.bot-dot'); if (dot) dot.remove();
    document.querySelectorAll('.bot-hint').forEach(h => h.remove());
    if (!greeted) {
      greeted = true;
      history.slice(-12).forEach(h => bubble(h.who, h.text));
      if (history.length) bubble('bot', '— earlier messages above —').style.opacity = '.55';
      show(await call({ op: 'hello' }));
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
  panel.querySelector('[data-clear]').addEventListener('click', () => { history = []; save(); log.innerHTML = ''; greeted = false; open(); });
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  form.addEventListener('submit', e => { e.preventDefault(); const v = input.value; input.value = ''; input.style.height = ''; ask(v); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 110) + 'px'; });

  // Opens from any link to #assistant (e.g. a "Ask Amir" button elsewhere on the site)
  if (location.hash === '#assistant') open();
  window.addEventListener('hashchange', () => { if (location.hash === '#assistant') open(); });
  window.ABCO_BOT = { open, close, ask };
})();
