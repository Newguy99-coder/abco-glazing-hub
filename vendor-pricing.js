// ABCO Hub: the "Price a job" part of the Pricing & Proposals page (vendors.html). Openings are priced in the layout of ABCO's job sheets,
// from received quotes and vendor prices, next to the Google price sheets linked on the Estimation board.
window.ABCO_PRICING = B => {
  const A = window.ABCO, C = window.BizCalc, J = window.JobCalc, { $, $$, esc, toast } = A, { api, form, usd, nice, day, num, chip, run, empty, main } = B;
  const whole = n => (n === null || n === undefined ? '–' : Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }));
  const plain = n => (n ? Math.round(n).toLocaleString('en-US') : ''), uid = () => 'p' + Math.random().toString(36).slice(2, 9);
  const DONE = ['Proposal Sent', 'Proposal Created'], isDone = j => DONE.includes(A.clean ? A.clean(j.stage) : String(j.stage || '').trim());
  let data = null, reading = false, view = null;      // view: the job on screen, so a sheet read in the background can redraw it
  const may = () => B.home().can.estimate.edit;
  const copyOf = j => (j.file && data.sheets.find(s => s.file === j.file)) || null;
  const pricesOf = j => data.prices.filter(p => A.norm(p.project) === A.norm(j.name)), quotesOf = name => B.quotes().filter(q => A.norm(q.project) === A.norm(name));
  const mailOf = j => (data.mail || []).filter(m => A.norm(m.project) === A.norm(j.name) && !B.quotes().some(q => q.data.file && (q.data.file === m.copy || q.data.file === m.link)));
  const topTab = (s, j) => (s && s.tabs && s.tabs.length ? J.bestTab(s.tabs, j ? j.amount : 0) : null);
  let live = null, sending = false;      // live: the pricing open in the editor, so a finished save can update it
  /* ---------- the job's Google Sheet, made and kept up to date by the Hub ---------- */
  const inGoogle = p => (p && p.sheet && p.sheet.url ? `<a href="${esc(p.sheet.url)}#gid=${encodeURIComponent(p.sheet.tab)}" target="_blank" rel="noopener noreferrer">Open the Google Sheet ↗</a>` : '');
  /** Saves one pricing to its Google Sheet. The Hub's own copy is already saved when this runs. */
  async function toGoogle(j, id, again) {
    let got; try { got = await api('sheetMake', { id, again: again === true }); } catch (e) {
      if (/^NOSHEET/.test(e.message)) { if (await A.confirmBox(e.message.replace(/^NOSHEET: /, '') + ' Make a new one?', 'Make a new sheet')) return toGoogle(j, id, true); throw new Error('Saved in the Hub. There is no Google Sheet for it.'); }
      throw new Error('Saved in the Hub, but not in Google Sheets: ' + e.message); }
    const r = got.record, p = data.prices.find(x => x.id === id); if (p) { p.sheet = r.data.sheet; p.updated = r.updated; p.by = r.updatedBy; } if (live && live.id === id) live.set(r);
    if (got.linked) { j.link = r.data.sheet.url; j.file = r.data.sheet.file; j.filed = false; j.own = true; api('sheetsRead', { ids: [j.file] }).then(x => { keep(x.sheets); if (view && view.job === j) view.redraw(); }).catch(() => {}); }
    toast(got.off !== null && got.off !== undefined ? `Saved. Check the Google Sheet: its total is ${whole(got.off)}, here it is ${whole(r.data.total)}.` : got.kept ? `Saved. Someone had changed the Google Sheet, so their version is kept in the tab "${got.kept}".` : got.fresh ? 'Saved. The Hub made the Google Sheet' + (got.linked ? ' and linked it on the Estimation board.' : '. The board keeps the sheet link it already had.') : 'Saved here and in the Google Sheet', got.off !== null && got.off !== undefined, got.kept || got.fresh || got.off ? 9000 : undefined);
    return r;
  }
  const keep = l => l.forEach(x => { const i = data.sheets.findIndex(y => y.file === x.file); if (i === -1) data.sheets.push(x); else data.sheets[i] = x; });
  const load = async force => { if (!data || force) { const s = B.seed(); if (s && s.price) { data = s.price; pr.set(s.proposals); } else [data] = await Promise.all([api('priceHome'), pr.load()]); } return data; };
  let onList = null;
  /** New data for a page that is already open. Jobs stay the same objects, so an open pricing or proposal keeps working. */
  function update(s) {
    if (!data) { data = s.price; pr.set(s.proposals); return; } const n = s.price, old = data; n.jobs = n.jobs.map(x => { const o = old.jobs.find(y => A.norm(y.name) === A.norm(x.name)); return o ? Object.assign(o, x) : x; });
    n.sheets = n.sheets.map(x => { const o = old.sheets.find(y => y.file === x.file); return o && String(o.at) > String(x.at) ? o : x; }); data = n; pr.set(s.proposals);
    if (view && view.redraw) view.redraw(); else if (onList) onList();
  }
  /** A pricing that will probably be opened next is fetched ahead, so it opens at once. An old copy is never used. */
  const ahead = {}, fetchPrice = id => { const p = data.prices.find(x => x.id === id), a = ahead[id]; if (a && p && a.updated === p.updated && Date.now() - a.t < 60000) return a.got; return api('jobPrice', { id }); };
  const warm = p => { const a = ahead[p.id]; if (a && a.updated === p.updated && Date.now() - a.t < 60000) return; ahead[p.id] = { updated: p.updated, t: Date.now(), got: api('jobPrice', { id: p.id }) }; ahead[p.id].got.catch(() => { delete ahead[p.id]; }); };
  /** The customer proposals made from final prices (job-proposal.js). */
  const pr = window.ABCO_PROPOSALS(B, { load: () => load(), job: name => data.jobs.find(x => A.norm(x.name) === A.norm(name)), prices: j => pricesOf(j), openJob: j => openJob(j), openPrice: async (j, id) => { try { const r = (await api('jobPrice', { id })).record; keepPrice(r); editor(j, r, r.data); } catch (e) { toast(e.message, true); } }, away: () => { view = null; live = null; } });
  const keepPrice = r => { delete ahead[r.id]; const p = { id: r.id, project: r.project, title: r.title, status: r.status, updated: r.updated, by: r.updatedBy, total: r.data.total, cost: r.data.cost, sf: r.data.sf, sheet: r.data.sheet || null, from: r.data.from || '', sheetTotal: r.data.sheetTotal, reader: r.data.reader || 1, final: r.data.final || null }, i = data.prices.findIndex(y => y.id === r.id); if (i === -1) data.prices.push(p); else data.prices[i] = p; };

  /* ---------- reading the Google price sheets, a few at a time ---------- */
  async function readSheets(files, onStep, force) {
    if (reading) return; reading = true;
    try {
      const old = Date.now() - 6 * 3600e3, when = s => Date.parse(String(s.at).replace(' ', 'T')), open = new Set(data.jobs.filter(j => !isDone(j)).map(j => j.file));
      const todo = [...new Set(files)].filter(f => { const s = data.sheets.find(x => x.file === f); return force || !s || (open.has(f) && !(when(s) > old)); }).sort((a, b) => open.has(b) - open.has(a));
      let done = 0;
      while (done < todo.length) {
        onStep(done, todo.length); const got = (await api('sheetsRead', { ids: todo.slice(done, done + 4) })).sheets; if (!got.length) break;
        got.forEach(s => { const i = data.sheets.findIndex(x => x.file === s.file); if (i === -1) data.sheets.push(s); else data.sheets[i] = s; });
        done += got.length;
      }
      onStep(done, todo.length, true);
    } catch (e) { onStep(0, 0, true, e.message); } finally { reading = false; }
  }

  /* ---------- what needs a look, worked out from what is already on the page ---------- */
  const plus = n => { const d = new Date(B.today() + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  function flags(j) {
    if (isDone(j)) return []; const out = [], s = copyOf(j), mine = pricesOf(j), m = mailOf(j), qs = quotesOf(j.name).filter(x => x.status !== 'Not selected'), st = String(j.stage).trim();
    if (m.length) out.push([m.length === 1 ? '1 quote email to add' : m.length + ' quote emails to add', 'teal']);
    if (mine.some(p => p.status === 'Draft')) out.push(['Draft to check', 'teal']);
    if (mine.some(p => p.status === 'Final' && pr.on() && !pr.fromPrice(p.id).length)) out.push(['Price final, proposal to make', 'teal']); if (mine.some(p => p.final && p.final.check)) out.push(['Final amount to check', 'warn']);
    if (pr.of(j.name).some(p => p.stale)) out.push(['Proposal needs an update', 'warn']);
    qs.forEach(x => { const e = x.data.expires; if (e && e < B.today()) out.push([x.data.vendor + ' quote expired', 'warn']); else if (e && e <= plus(3)) out.push([x.data.vendor + ' quote ends ' + day(e), 'warn']); });
    if (mine.some(p => moved(p, s))) out.push(['Google sheet changed', 'warn']);
    if (st === 'Pricing' && !mine.length && !topTab(s, j) && !(j.file && !s)) out.push(['No price yet', 'warn']);
    const all = mine.map(p => p.total).concat(...((s && s.tabs) || []).map(t => [t.total, t.proposal])).filter(Boolean);
    if (j.amount > 0 && all.length && !all.some(v => Math.abs(v - j.amount) <= j.amount * 0.02)) out.push(['Proposal amount differs', 'warn']);
    return out;
  }
  /** The Google sheet has another total than when it was brought in here. */
  const moved = (p, s) => { if (p.sheet) { const own = s && s.file === p.sheet.file && String(s.at) > String(p.sheet.at) && (s.tabs || []).find(x => x.name === p.sheet.tabName); return !!own && Math.abs(own.total - p.sheet.total) > 1; } const t = p.from && J.isNum(p.sheetTotal) && s && (s.tabs || []).find(x => x.name === p.from); return !!t && p.reader >= 2 && s.reader >= 2 && p.status !== 'Draft' && Math.abs(t.total - p.sheetTotal) > 1; };
  const marks = j => flags(j).map(f => chip(f[0], f[1] === 'warn' ? 'chip-warn' : 'chip-teal')).join(' ');

  /* ---------- the list of jobs ---------- */
  let q = '', show = 'open';
  async function list(box) {
    view = null; box.innerHTML = '<div class="loading">Loading the jobs…</div>'; await load(); if (!box.isConnected) return;
    box.innerHTML = `<div class="toolbar"><div class="filters"><input id="pq" type="text" placeholder="Search a job, GC or estimator…" aria-label="Search jobs" value="${esc(q)}"/>
      <select id="ps" aria-label="Which jobs">${[['open', 'Still to price or finish'], ['look', 'Needs a look'], ['Pricing', 'In the Pricing stage'], ['sheet', 'With a Google price sheet'], ['hub', 'Priced here'], ['all', 'All jobs']].map(o => `<option value="${o[0]}" ${o[0] === show ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>
      <div class="filters"><span class="bz-hint" id="pread" role="status"></span>${B.home().admin ? '<button type="button" id="plink">Team price list</button>' : ''}<button type="button" id="pre">Read the price sheets again</button></div></div><section class="panel vp-list" id="plist"></section>`;
    const draw = () => {
      if (!$('#plist')) return;
      const rank = j => { const s = String(j.stage).trim(); return s === 'Pricing' ? 0 : s === 'Takeoff Complete' ? 1 : s === 'Proposal in Progress' ? 2 : isDone(j) ? 5 : 3; }, words = A.norm(q).split(' ').filter(Boolean);
      const rows = data.jobs.filter(j => (show === 'all' || (show === 'open' ? !isDone(j) : show === 'look' ? flags(j).length : show === 'sheet' ? j.file : show === 'hub' ? pricesOf(j).length : String(j.stage).trim() === show)) && words.every(w => A.norm([j.name, j.gc, j.estimator].join(' ')).includes(w)))
        .sort((a, b) => rank(a) - rank(b) || String(a.due || '9').localeCompare(String(b.due || '9')));
      A.dataTable($('#plist'), { key: 'pricejobs', rows, onRow: j => openJob(j), empty: 'No jobs match.', cols: [
        { key: 'name', label: 'Job', cls: 't-name', get: j => j.name, html: j => `${esc(j.name)}${j.gc ? `<div class="bz-hint">${esc(j.gc)}</div>` : ''}<div class="vp-marks">${marks(j)}</div>` },
        { key: 'stage', label: 'Stage', get: j => j.stage, html: j => chip(j.stage || 'No stage', String(j.stage).trim() === 'Pricing' ? 'chip-teal' : '') },
        { key: 'due', label: 'Bid due', get: j => j.due || '', html: j => esc(j.due ? day(j.due) : '–') },
        { key: 'sheet', label: 'Google price sheet', num: true, sort: j => { const t = topTab(copyOf(j), j); return t ? t.total : -1; }, get: j => '', html: sheetCell },
        { key: 'hub', label: 'Priced here', num: true, sort: j => Math.max(-1, ...pricesOf(j).map(p => p.total)), html: j => { const p = pricesOf(j); return p.length ? p.slice(0, 2).map(x => `<b>${whole(x.total)}</b>${p.length > 1 ? `<div class="bz-hint">${esc(x.title)}</div>` : x.status === 'Draft' ? '<div class="bz-hint">Draft</div>' : ''}`).join('') : '<span class="bz-hint">Not yet</span>'; } },
        { key: 'quotes', label: 'Quotes', num: true, sort: j => quotesOf(j.name).length, html: j => String(quotesOf(j.name).length || '–') }] });
    };
    const sheetCell = j => {
      if (!j.file) return `<span class="bz-hint">${j.link ? 'Not a Google Sheet' : 'None linked'}</span>`;
      const s = copyOf(j), t = topTab(s, j); if (!s) return '<span class="bz-hint">Not read yet</span>';
      return t ? `<b>${whole(t.total)}</b><div class="bz-hint">${s.tabs.length > 1 ? esc(t.name) + ', ' + s.tabs.length + ' versions' : esc(nice(Math.round(t.sf))) + ' SF'}</div>` : '<span class="bz-hint">Could not be read</span>';
    };
    const step = (n, of, end, err) => { const p = $('#pread'); if (p) p.textContent = err ? 'The price sheets could not be read: ' + err : end ? '' : `Reading price sheets, ${n} of ${of}…`; draw(); if (view && view.redraw) view.redraw(); };
    $('#pq').addEventListener('input', e => { q = e.target.value; draw(); }); $('#ps').addEventListener('change', e => { show = e.target.value; draw(); });
    if ($('#plink')) $('#plink').addEventListener('click', () => { const l = data.list; form('Team price list', [{ k: 'link', label: 'Link of the Google Sheet with your prices', wide: true, hint: (l ? (l.error ? l.error : `${l.items.length} prices read from "${l.title}".`) + ' ' : '') + 'The prices show under "Pick from quotes and prices" on every job. The Hub only reads this sheet, and finds the tables that say Price per SF, Total per foot, Total per SF or Total each. Leave it empty to stop.' }], { link: l ? l.url : '' }, 'Save', async v => {
      data.list = (await api('priceListSet', { link: v.link })).list; const n = data.list; toast(n ? n.error || n.items.length + ' prices can now be picked on every job' : 'The price list is not used any more', !!(n && n.error), 7000); }); });
    const files = () => data.jobs.map(j => j.file).filter(Boolean);
    $('#pre').addEventListener('click', () => (reading ? toast('The price sheets are being read now') : readSheets(files(), step, true)));
    draw(); let begun = false; const begin = () => { if (!begun && B.fresh() && box.isConnected && $('#plist')) { begun = true; readSheets(files(), step); } };      // an old copy never starts a reading
    onList = () => { if (box.isConnected && $('#plist')) { draw(); begin(); } }; begin();
  }

  /* ---------- one job: its Google sheet, its pricing here, its quotes ---------- */
  function openJob(j) {
    const draw = () => {
      const s = copyOf(j), mine = pricesOf(j), qs = quotesOf(j.name), ms = mailOf(j), can = B.home().can.quote.edit;
      main.innerHTML = `<button type="button" class="bz-back">← All jobs</button><div class="bz-head"><div><h2>${esc(j.name)}</h2><div class="meta">${chip(j.stage || 'No stage')} ${j.gc ? esc(j.gc) : ''} ${j.due ? 'Bid due ' + esc(day(j.due)) : ''} ${j.amount ? 'Proposal amount ' + whole(j.amount) : ''} ${marks(j)}</div></div>
        ${may() ? '<div class="bz-acts"><button type="button" class="btn-primary" data-new>+ Price this job</button></div>' : ''}</div>
      <div class="vp-cards"><section class="panel"><h3>Priced here</h3>${mine.length ? mine.map(p => `<button type="button" class="vp-item" data-p="${esc(p.id)}"><span><b>${esc(p.title)}</b><small>${p.status === 'Draft' ? 'Made by the Hub, check it and save' : p.status === 'Final' ? 'Price is final, ' + esc(p.by) : esc(p.by)}, ${esc(day(p.updated))}</small>${moved(p, s) ? `<small class="vp-look">${p.sheet ? 'Someone changed the total in the Google Sheet' : 'The Google sheet changed after this was brought in'}</small>` : p.sheet ? '<small>Saved in Google Sheets too</small>' : ''}</span><span class="r"><b>${whole(p.total)}</b><small>${esc(nice(Math.round(p.sf)))} SF</small></span></button>`).join('') : '<p class="bz-hint">Nothing yet. Start a new one, or bring in the Google sheet.</p>'}</section>
      <section class="panel"><h3>Google price sheet</h3>${!j.file ? `<p class="bz-hint">${j.link ? 'The link on the Estimation board is not a Google Sheet.' : 'No sheet yet. Price the job here and press Save to Google Sheets: the Hub makes the sheet and links it on the board.'}</p>` : `${j.own ? '<p class="bz-hint">Made by the Hub from the pricing here.</p>' : j.filed ? '<p class="bz-hint">Found in the files of this job.</p>' : ''}<p><a href="${esc(j.link)}" target="_blank" rel="noopener noreferrer">${esc((s && s.title) || 'Open the sheet')} ↗</a>${s ? ` <span class="bz-hint">read ${esc(s.at)}</span>` : ''}</p>
        ${s && s.error ? `<div class="bz-note look">${esc(s.error)}</div>` : ''}${s ? (s.tabs || []).map((t, i) => `<div class="vp-item"><span><b>${esc(t.name)}</b><small>${esc(nice(Math.round(t.sf)))} SF, ${t.lines} ${t.lines === 1 ? 'line' : 'lines'}${t.factors && t.factors.length ? ', cost x ' + esc(t.factors.join(' and ')) : ''}</small></span><span class="r"><b>${whole(t.total)}</b>${t.proposal ? `<small>Proposal ${whole(t.proposal)}</small>` : ''}</span>${may() ? `<button type="button" class="btn-sm" data-in="${i}">Bring in</button>` : ''}</div>`).join('') : '<p class="bz-hint">Not read yet.</p>'}<button type="button" class="btn-sm" data-re>Read it again</button>`}${[...new Map(mine.filter(p => p.sheet && p.sheet.file !== j.file).map(p => [p.sheet.file, p])).values()].map(p => `<p class="bz-hint">Made by the Hub: ${inGoogle(p)}</p>`).join('')}</section>
      <section class="panel"><h3>Received quotes</h3>${ms.map((x, i) => `<div class="vp-item vp-mail"><span><b>${esc(x.vendor || x.from)}</b><small>Email, ${esc(day(x.date))}: ${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">${esc(x.subject)} ↗</a>` : esc(x.subject)}</small></span>${can ? `<button type="button" class="btn-sm btn-primary" data-ml="${i}">Read and add</button>` : ''}</div>`).join('')}${qs.length ? qs.map((x, i) => `<button type="button" class="vp-item" data-q="${i}"><span><b>${esc(x.data.vendor)}</b><small>${esc(x.data.no || 'No number')}, ${esc(day(x.data.date))}${x.data.expires && x.data.expires < B.today() ? ', expired' : ''}</small></span><span class="r"><b>${usd(x.data.total)}</b>${x.status === 'Selected' ? '<small>Chosen</small>' : ''}</span></button>`).join('') : ms.length ? '' : '<p class="bz-hint">No quotes for this job yet.</p>'}${can ? '<button type="button" class="btn-sm" data-aq>+ Add a quote</button>' : ''}</section>${pr.card(j)}</div>`; pr.wire(j);
      const on = (sel, fn) => $$(sel, main).forEach(b => b.addEventListener('click', () => fn(b)));
      on('.bz-back', () => B.back()); on('[data-new]', () => { const s = suggest(j); editor(j, null, blank(s), { told: s }); }); on('[data-ml]', b => run(b, () => readMail(j, ms[+b.dataset.ml]), 'Reading…'));
      on('[data-p]', b => run(b, async () => { const r = (await fetchPrice(b.dataset.p)).record; delete ahead[r.id]; editor(j, r, r.data); }));
      on('[data-in]', b => run(b, () => bringIn(j, s.tabs[+b.dataset.in].name), 'Reading…'));
      on('[data-re]', b => run(b, async () => { const got = (await api('sheetsRead', { ids: [j.file] })).sheets; keep(got); draw(); }, 'Reading…'));
      on('[data-q]', b => B.quoteView(qs[+b.dataset.q])); on('[data-aq]', () => B.quoteForm(null, null, j.name, () => { if (view && view.job === j) view.redraw(); }));
    };
    view = { job: j, redraw: draw }; B.url('job=' + encodeURIComponent(j.name)); draw(); window.scrollTo(0, 0); if (B.fresh()) pricesOf(j).slice(-2).forEach(warm);
  }
  const rate = kind => ({ id: uid(), name: '', kind, unit: { Frame: 'LF', Glass: 'SF', Door: 'EA' }[kind], cost: null, w: kind === 'Door' ? 3 : null, h: kind === 'Door' ? 7 : null, source: 'Entered by hand', vendor: '', ref: '', date: B.today(), expires: '' });
  const line = () => ({ id: uid(), type: '', w: null, h: null, horiz: null, vert: null, lf: null, sf: null, qty: 1, frame: '', glass: '', door: '', hw: null });
  const group = name => ({ id: uid(), name, method: 'x', factor: J.FACTOR, install: null, profit: null, rows: [line(), line(), line()], lumps: [] });
  /** A new pricing starts with the prices the Hub can find, already picked on its first lines. */
  const blank = s => { const rates = ['Frame', 'Glass', 'Door'].map(k => (s[k] ? { ...s[k].r, id: uid() } : rate(k))), g = group('Exterior storefronts / doors'); g.rows.forEach(r => { if (s.Frame) r.frame = rates[0].id; if (s.Glass) r.glass = rates[1].id; }); return { rates, groups: [g], doorOut: false, note: '' }; };
  /** Reads the quote in one vendor email and opens the quote form filled in. A person checks and saves it. */
  async function readMail(j, m) {
    const got = await api('quoteRead', { project: j.name, key: m.key }), q = got.quote, v = B.vendors().find(x => x.id === m.vendorId), cat = v && (v.data.categories || []).length === 1 ? v.data.categories[0] : /glass/i.test(m.vendor + m.from + m.subject) ? 'Glass' : 'Frames';
    const say = [got.note || (q.sure ? 'Filled in from the PDF: the subtotal and tax add up to its total.' : 'Filled in from the PDF. Check the total, it may already include tax or delivery.'), v ? '' : 'This sender is not on your vendor list. Pick the vendor, or add it first.', 'Compare it with the quote before you save.'].filter(Boolean).join(' ');
    B.quoteForm(null, null, j.name, () => { if (view && view.job === j) view.redraw(); }, { vendorId: m.vendorId, no: q.no, date: q.date, expires: q.expires, lead: q.lead, freight: q.freight, tax: q.tax, missing: q.missing, file: m.copy || m.link, scope: '', say, lines: [{ desc: 'Whole quote' + (q.no ? ' ' + q.no : ''), cat, qty: 1, unit: 'LOT', price: q.subtotal }] });
  }
  async function bringIn(j, tab) {
    const r = await api('sheetOpen', { file: j.file, tab }), d = r.data; d.from = tab; d.sheetTotal = r.total;
    const t = J.job(d, B.today()), off = [];
    d.groups.forEach((g, a) => g.rows.forEach((x, i) => { const was = r.was[x.id]; if (was !== undefined && Math.abs(was - t.groups[a].rows[i].cost) > Math.max(2, was * 0.01)) off.push(`${x.type}: the sheet has a cost of ${whole(was)}, here it is ${whole(t.groups[a].rows[i].cost)}`); }));
    const names = pricesOf(j).map(p => A.norm(p.title)); let title = tab === 'Sheet1' ? 'From the Google sheet' : tab, n = 2; const first = title; while (names.includes(A.norm(title))) title = first + ' ' + n++;
    editor(j, null, d, { title, note: { total: r.total, here: t.all.price, off } });
  }

  /* ---------- the pricing itself ---------- */
  const COLS = [['type', 'Type', 'text'], ['w', 'Width'], ['h', 'Height'], ['horiz', 'Horiz.'], ['vert', 'Vert.'], ['lf', 'LF', 'auto'], ['sf', 'SF glass', 'auto'], ['frame', 'Frame', 'Frame'], ['glass', 'Glass', 'Glass'], ['door', 'Door', 'Door'], ['qty', 'Qty'], ['hw', 'Hardware']];
  const OUT = [['glass', 'Total glass'], ['frame', 'Total frame'], ['door', 'Door cost'], ['cost', 'Total cost'], ['price', 'Customer price'], ['tsf', 'SF']];
  function editor(j, rec, start, more) {
    const d = JSON.parse(JSON.stringify(start)), final = !!rec && rec.status === 'Final', edit = may() && !final, x = more || {}; view = null;
    let title = rec ? rec.title : x.title || (pricesOf(j).length ? 'Option ' + (pricesOf(j).length + 1) : 'Pricing'), t = null;
    const touch = () => { B.dirty(true); const s = $('#vpstate'); if (s) s.textContent = 'Not saved yet'; };
    B.dirty(!rec && !!(x.note || x.title)); B.url('job=' + encodeURIComponent(j.name));
    const off = edit ? '' : 'disabled';
    main.innerHTML = `<button type="button" class="bz-back">← ${esc(j.name)}</button><div class="bz-head"><div><h2>${esc(j.name)}</h2><div class="meta"><label>Name of this pricing <input id="vptitle" value="${esc(title)}" maxlength="120" ${off}/></label></div></div>
      <div class="bz-acts">${rec ? '<button type="button" data-a="hist">History</button>' : ''}${edit ? '<button type="button" data-a="ask">Ask vendors for a price</button>' : ''}${rec && may() ? '<button type="button" data-a="copy">Copy as another option</button>' : ''}${rec && edit ? '<button type="button" class="btn-danger" data-a="rm">Remove</button>' : ''}</div></div>
      <div class="bz-hint" id="vpgs">${inGoogle(rec && { sheet: rec.data.sheet })}</div><div id="vpnote"></div><section class="panel"><div class="vp-h"><h3>Prices used in this job</h3>${edit ? '<div class="bz-acts"><button type="button" class="btn-sm btn-primary" data-a="pick">Pick from quotes and prices</button><button type="button" class="btn-sm" data-a="fill">Fill in missing prices</button><button type="button" class="btn-sm" data-add="Frame">+ Frame</button><button type="button" class="btn-sm" data-add="Glass">+ Glass</button><button type="button" class="btn-sm" data-add="Door">+ Door</button></div>' : ''}</div><div id="vprates"></div></section>
      <div id="vpgroups"></div>${edit ? '<button type="button" data-a="group">+ Add a section</button>' : ''}
      <section class="panel vp-foot"><label class="vp-check"><input type="checkbox" id="vpdoor" ${d.doorOut ? 'checked' : ''} ${off}/> Take the door opening out of the glass SF</label><label class="vp-notes">Notes<textarea id="vpn" rows="2" ${off}>${esc(d.note || '')}</textarea></label><p class="bz-hint">Frame LF = horizontals x width + verticals x height, less the door's sides. Type over LF or SF to use your own number, and clear it to go back. No sales tax is added, the same as on the job sheets.</p></section>
      <div class="vp-bar" id="vpbar"></div>`;
    if (x.note) $('#vpnote').innerHTML = Math.abs(x.note.total - x.note.here) <= Math.max(5, x.note.total * 0.001) && !x.note.off.length ? `<div class="bz-note good">Brought in from Google. The total matches the sheet: ${whole(x.note.total)}.</div>`
      : `<div class="bz-note look"><b>Brought in from Google. The sheet's total is ${whole(x.note.total)}, here it is ${whole(x.note.here)}.</b>${x.note.off.length ? `Lines that differ:<ul>${x.note.off.slice(0, 12).map(o => `<li>${esc(o)}</li>`).join('')}</ul>` : 'Check the sections and the sheet\'s own total.'}</div>`;

    const newer = r => (edit && r.name && r.vendor ? (offers || (offers = choices(j))).find(i => !i.whole && i.r.kind === r.kind && i.r.unit === r.unit && A.norm(i.r.vendor) === A.norm(r.vendor) && A.norm(i.r.name) === A.norm(r.name) && i.r.date > (r.date || '') && i.r.cost !== r.cost && !(i.r.expires && i.r.expires < B.today())) : null); let offers = null;
    if (x.told) { const got = ['Frame', 'Glass', 'Door'].filter(k => x.told[k]); if (got.length) $('#vpnote').innerHTML = `<div class="bz-note look"><b>The Hub filled in these prices. Check them before you use them.</b><ul>${got.map(k => { const i = x.told[k]; return `<li>${k}: ${esc(i.r.name)} at ${usd(i.r.cost)} per ${i.r.unit}, ${i.n ? 'used on ' + (i.n > 1 ? i.n + ' job sheets' : 'the job sheet') + ', last on ' : 'from '}${esc(i.sub)}</li>`; }).join('')}</ul></div>`; }
const why = l => (l && l.length ? `<ul>${l.map(o => `<li>${esc(o)}</li>`).join('')}</ul>` : '');
    if (x.note && d.notes && d.notes.length) $('#vpnote .bz-note').insertAdjacentHTML('beforeend', why(d.notes));
    if (rec && rec.status === 'Draft') {
      const st = d.sheetTotal, off = J.isNum(st) && Math.abs(st - d.total) > Math.max(5, st * 0.002);
      $('#vpnote').innerHTML = `<div class="bz-note look"><b>This is a draft the Hub filled in from the tab "${esc(d.from || 'Sheet1')}" of this job's Google sheet.</b> ${!J.isNum(st) ? '' : !off ? `The price matches the sheet: ${whole(st)}.` : st ? `The sheet's total is ${whole(st)}, here it is ${whole(d.total)}. Please check why before you use it.` : `The sheet has no total yet, here it is ${whole(d.total)}.`}${d.proposal ? ` The proposal amount on the sheet is ${whole(d.proposal)}.` : ''} Nothing was made up: every size and price is from that tab. Check it, then save it to make it yours. Until then it follows the sheet.${why(d.notes)}${edit ? '<button type="button" class="btn-sm" id="vpagain">Read the sheet again</button>' : ''}</div>`;
      if ($('#vpagain')) $('#vpagain').addEventListener('click', e => run(e.target, async () => { if (!(await B.leave())) return; const g = await api('draftAgain', { id: rec.id }), r = g.record; keep(g.sheets); const p = data.prices.find(y => y.id === r.id); if (p) Object.assign(p, { total: r.data.total, cost: r.data.cost, sf: r.data.sf, from: r.data.from, sheetTotal: r.data.sheetTotal, reader: r.data.reader }); B.dirty(false); editor(j, r, r.data); toast('Read again from the Google sheet'); }, 'Reading…'));
    }
    if (final) { const c = d.final || {}; $('#vpnote').innerHTML = `<div class="bz-note ${c.check ? 'look' : 'good'}"><b>This price is final: ${whole(c.amount)}.</b> ${esc(c.by || '')}, ${esc(day(c.at))}. ${c.check ? `The sheet went from ${whole(c.check.from)} to ${whole(c.check.to)} after that. Check the amount.` : d.sheet || d.follows ? 'It follows its Google sheet, and so does the proposal.' : 'Open it for changes if a number has to change.'}${c.check && may() ? ' <button type="button" class="btn-sm btn-primary" data-a="final">Set the final amount again</button>' : ''}</div>`; }
    const drawRates = () => {
      const cell = (r, i, k, isNum, cls) => `<input data-r="${i}" data-k="${k}" class="${cls || ''}" value="${esc(isNum ? nice(r[k]) : r[k] || '')}" ${isNum ? 'inputmode="decimal"' : ''} aria-label="${k === 'cost' ? 'Price' : k === 'name' ? 'Name' : k === 'w' ? 'Door width' : 'Door height'}" ${off}/>`;
      $('#vprates').innerHTML = d.rates.length ? `<div class="table-wrap"><table class="bz-grid vp-rates"><thead><tr><th>Kind</th><th>Name</th><th class="num">Price</th><th>Per</th><th>Door size, ft</th><th>From</th><th></th></tr></thead><tbody>${d.rates.map((r, i) => `<tr><td>${chip(r.kind, r.kind === 'Frame' ? 'chip-teal' : r.kind === 'Glass' ? 'chip-purple' : '')}</td><td class="w">${cell(r, i, 'name')}</td><td class="num">${cell(r, i, 'cost', true)}</td>
        <td>${r.kind === 'Door' ? 'EA' : `<select data-r="${i}" data-k="unit" aria-label="Per" ${off}>${(r.kind === 'Frame' ? ['LF', 'SF', 'EA'] : ['SF', 'EA']).map(u => `<option ${u === r.unit ? 'selected' : ''}>${u}</option>`).join('')}</select>`}</td><td class="vp-size">${r.kind === 'Door' ? cell(r, i, 'w', true) + ' x ' + cell(r, i, 'h', true) : ''}</td>
        <td class="bz-hint">${esc([r.source, r.vendor, r.ref, r.date ? day(r.date) : ''].filter(Boolean).join(', '))}${r.expires && r.expires < B.today() ? ' ' + chip('Expired', 'chip-warn') : ''}${(n => (n ? ` <button type="button" class="btn-sm" data-nw="${i}">Newer price ${usd(n.r.cost)}, use it</button>` : ''))(newer(r))}</td><td>${edit ? `<button type="button" class="x" data-rx="${i}" aria-label="Remove this price">✕</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="bz-hint">Add the frame, glass and door prices for this job here. The openings then use them.</p>';
    };
    const opts = (kind, v) => `<option value="">–</option>${d.rates.filter(r => r.kind === kind).map(r => `<option value="${esc(r.id)}" ${r.id === v ? 'selected' : ''}>${esc(r.name || kind + ' with no name')}</option>`).join('')}`;
    const drawGroups = () => {
      $('#vpgroups').innerHTML = d.groups.map((g, gi) => `<section class="panel vp-group" data-g="${gi}"><div class="vp-h"><input class="vp-name" data-gk="name" value="${esc(g.name)}" placeholder="Section name" aria-label="Section name" ${off}/>
        <div class="vp-how"><select data-gk="method" aria-label="How to work out the customer price" ${off}><option value="x" ${g.method === 'x' ? 'selected' : ''}>Cost times a number</option><option value="install" ${g.method === 'install' ? 'selected' : ''}>Cost + installation + profit</option></select>
        ${g.method === 'install' ? `<label>Install $/SF <input data-gk="install" value="${esc(nice(g.install))}" inputmode="decimal" ${off}/></label><label>Overhead and profit % <input data-gk="profit" value="${esc(nice(g.profit))}" inputmode="decimal" ${off}/></label>` : `<label>Cost x <input data-gk="factor" value="${esc(nice(g.factor))}" inputmode="decimal" ${off}/></label>`}${edit ? `<button type="button" class="x" data-gx aria-label="Remove this section">✕</button>` : ''}</div></div>
        <div class="table-wrap"><table class="bz-grid vp-grid"><thead><tr>${COLS.map(c => `<th class="${c[2] && c[2] !== 'auto' ? '' : 'num'}">${c[1]}</th>`).join('')}${OUT.map(c => `<th class="num">${c[1]}</th>`).join('')}<th></th></tr></thead><tbody>
        ${g.rows.map((r, i) => `<tr data-i="${i}">${COLS.map(c => (c[2] && c[2] !== 'text' && c[2] !== 'auto' ? `<td class="m"><select data-k="${c[0]}" aria-label="${c[1]}" ${off}>${opts(c[2], r[c[0]])}</select></td>` : `<td class="${c[2] === 'text' ? 'w' : 'num'}"><input data-k="${c[0]}" aria-label="${c[1]}" value="${esc(c[2] === 'text' ? r.type : nice(r[c[0]]))}" ${c[2] === 'text' ? '' : 'inputmode="decimal"'} ${off}/></td>`)).join('')}${OUT.map(c => `<td class="num out" data-o="${c[0]}"></td>`).join('')}<td>${edit ? '<button type="button" class="x" data-x aria-label="Remove this line">✕</button>' : ''}</td></tr>`).join('')}
        ${g.lumps.map((l, i) => `<tr class="vp-lump" data-l="${i}"><td colspan="${COLS.length}"><div><select data-lk="kind" aria-label="Kind" ${off}>${J.KINDS.map(k => `<option ${k === l.kind ? 'selected' : ''}>${k}</option>`).join('')}</select><input data-lk="desc" value="${esc(l.desc)}" placeholder="One price for the section, such as a frame quote" aria-label="Description" ${off}/><label>Cost <input data-lk="cost" value="${esc(nice(l.cost))}" inputmode="decimal" ${off}/></label>${l.ref ? `<span class="bz-hint">${esc(l.ref)}</span>` : ''}</div></td><td colspan="3"></td><td class="num out" data-o="cost"></td><td class="num out" data-o="price"></td><td></td><td>${edit ? '<button type="button" class="x" data-lx aria-label="Remove this line">✕</button>' : ''}</td></tr>`).join('')}
        <tr class="vp-tot"><td colspan="${COLS.length}">Section total</td>${OUT.map(c => `<td class="num" data-t="${c[0]}"></td>`).join('')}<td></td></tr></tbody></table></div>${edit ? '<div class="bz-acts vp-add"><button type="button" class="btn-sm" data-row>+ Opening</button><button type="button" class="btn-sm" data-lump>+ One price for the section</button><select data-more aria-label="Add a cost that is often forgotten"><option value="">+ Often forgotten…</option>' + ['Lift', 'Sill pan', 'Flashing', 'Waterproofing', 'Freight', 'Engineering'].map(o => `<option>${o}</option>`).join('') + '</select></div>' : ''}</section>`).join('');
    };
    const sums = () => {
      t = J.job(d, B.today());
      d.groups.forEach((g, gi) => {
        const box = $(`[data-g="${gi}"]`), T = t.groups[gi]; if (!box) return;
        $$('tr[data-i]', box).forEach(tr => { const r = T.rows[+tr.dataset.i], src = g.rows[+tr.dataset.i]; OUT.forEach(c => { $(`[data-o="${c[0]}"]`, tr).textContent = plain(r[c[0]]); });
          ['lf', 'sf'].forEach(k => { const i = $(`[data-k="${k}"]`, tr); i.placeholder = r[k] ? nice(Math.round(r[k] * 100) / 100) : ''; i.classList.toggle('vp-own', J.isNum(src[k])); }); });
        $$('tr[data-l]', box).forEach(tr => { const l = g.lumps[+tr.dataset.l], p = J.job({ groups: [{ ...g, rows: [], lumps: [l] }] }).all; $('[data-o="cost"]', tr).textContent = plain(p.cost); $('[data-o="price"]', tr).textContent = plain(p.price); });
        OUT.forEach(c => { $(`[data-t="${c[0]}"]`, box).textContent = plain(c[0] === 'tsf' ? T.sf : T[c[0]]); });
      });
      const a = t.all, bar = $('#vpbar');
      $('.vp-warn', bar) || (bar.innerHTML = `<details class="vp-warn"><summary></summary><ul></ul></details><div class="vp-sums"><span>SF <b data-b="sf"></b></span><span>Total cost <b data-b="cost"></b></span><span class="big">Customer price <b data-b="price"></b></span></div><div class="bz-acts"><span class="bz-dirty" id="vpstate" role="status">${!rec ? 'Not saved yet' : ''}</span>${edit ? '<button type="button" data-a="amount">Use as proposal amount</button><button type="button" data-a="save">Save</button><button type="button" class="btn-primary" data-a="google">Save to Google Sheets</button><button type="button" data-a="final">Price is final</button>' : final && may() ? '<button type="button" data-a="reopen">Open for changes</button><button type="button" class="btn-primary" data-a="proposal">' + (pr.fromPrice(rec.id).length ? 'Open the proposal' : 'Make the proposal') + '</button>' : ''}</div>`);
      $('[data-b="sf"]', bar).textContent = Math.round(a.sf).toLocaleString('en-US'); $('[data-b="cost"]', bar).textContent = whole(a.cost); $('[data-b="price"]', bar).textContent = whole(a.price);
      const w = $('.vp-warn', bar); w.hidden = !t.warnings.length; $('summary', w).textContent = t.warnings.length + (t.warnings.length === 1 ? ' thing to check' : ' things to check'); $('ul', w).innerHTML = t.warnings.map(m => `<li>${esc(m)}</li>`).join('');
    };
    const all = () => { drawRates(); drawGroups(); sums(); };
    const setNum = (o, k, el) => { const v = num(el.value), bad = Number.isNaN(v) || v < 0; el.classList.toggle('bad', bad); el.title = bad ? 'This is not a number' : ''; if (!bad) o[k] = v; return !bad; };
    const change = (e, final) => {
      const el = e.target, sec = el.closest('[data-g]'); if (el.id === 'vptitle') { title = el.value; return touch(); } if (el.id === 'vpn') { d.note = el.value; return touch(); }
      if (el.id === 'vpdoor') { d.doorOut = el.checked; touch(); return sums(); }
      if (el.dataset.r !== undefined) { const r = d.rates[+el.dataset.r], k = el.dataset.k; if (['cost', 'w', 'h'].includes(k)) { if (setNum(r, k, el) && k === 'cost' && final && r.source !== 'Entered by hand') { r.source = 'Entered by hand'; r.vendor = r.ref = r.expires = ''; r.date = B.today(); drawRates(); } } else r[k] = el.value; touch(); if (k === 'name') $$('.vp-grid select').forEach(s => { const o = [...s.options].find(y => y.value === r.id); if (o) o.textContent = r.name || r.kind + ' with no name'; }); return sums(); }
      if (!sec) return; const g = d.groups[+sec.dataset.g], tr = el.closest('tr');
      if (el.dataset.more !== undefined) { if (!final || !el.value) return; g.lumps.push({ id: uid(), desc: el.value, kind: 'Other', cost: null, ref: '' }); touch(); drawGroups(); sums(); $$(`[data-g="${sec.dataset.g}"] [data-lk="cost"]`).pop().focus(); return; }
      if (el.dataset.gk) { const k = el.dataset.gk; if (k === 'name') g.name = el.value; else if (k === 'method') { if (g.method !== el.value) { g.method = el.value; drawGroups(); } } else setNum(g, k, el); touch(); return sums(); }
      if (el.dataset.lk) { const l = g.lumps[+tr.dataset.l], k = el.dataset.lk; if (k === 'cost') setNum(l, k, el); else l[k] = el.value; touch(); return sums(); }
      if (el.dataset.k) { const r = g.rows[+tr.dataset.i], k = el.dataset.k; if (k === 'type' || el.tagName === 'SELECT') r[k] = el.value; else if (setNum(r, k, el) && final && el.value.trim()) el.value = nice(r[k]); touch(); sums(); }
    };
    // Listeners sit on their own parts of the page, which are replaced with it, so nothing piles up.
    [$('#vprates'), $('#vpgroups'), $('.bz-head', main), $('.vp-foot', main)].forEach(b => { b.addEventListener('input', e => change(e, false)); b.addEventListener('change', e => change(e, true)); });
    $('#vprates').addEventListener('click', e => { const w = e.target.closest('[data-nw]'); if (w) { const r = d.rates[+w.dataset.nw], n = newer(r); if (n) { Object.assign(r, n.r, { id: r.id, w: r.w, h: r.h }); touch(); all(); toast('Price updated'); } return; } const b = e.target.closest('[data-rx]'); if (!b) return; const r = d.rates[+b.dataset.rx], used = d.groups.some(g => g.rows.some(y => [y.frame, y.glass, y.door].includes(r.id))); if (used) return toast('Openings still use this price. Change them first.', true); d.rates.splice(+b.dataset.rx, 1); touch(); all(); });
    $('#vpgroups').addEventListener('click', async e => {
      const b = e.target.closest('button'), sec = b && b.closest('[data-g]'); if (!sec) return; const g = d.groups[+sec.dataset.g], tr = b.closest('tr'), gi = sec.dataset.g;
      if (b.dataset.x !== undefined) g.rows.splice(+tr.dataset.i, 1); else if (b.dataset.lx !== undefined) g.lumps.splice(+tr.dataset.l, 1);
      else if (b.dataset.row !== undefined) { const last = g.rows[g.rows.length - 1] || {}; g.rows.push({ ...line(), frame: last.frame || '', glass: last.glass || '' }); } else if (b.dataset.lump !== undefined) g.lumps.push({ id: uid(), desc: '', kind: 'Frame', cost: null, ref: '' });
      else if (b.dataset.gx !== undefined) { if (g.rows.some(r => r.type || r.w) && !(await A.confirmBox('Remove this section and its lines?', 'Remove'))) return; d.groups.splice(d.groups.indexOf(g), 1); } else return;
      touch(); drawGroups(); sums(); if (b.dataset.row !== undefined) { const l = $$(`[data-g="${gi}"] tr[data-i]`).pop(); $('input', l).focus(); }
    });
    // Cells copied from Excel or Google Sheets fill across and down from where they are pasted.
    $('#vpgroups').addEventListener('paste', e => {
      const el = e.target, got = e.clipboardData && e.clipboardData.getData('text'); if (!edit || !el.dataset.k || !/[\t\n]/.test(String(got).trim())) return; e.preventDefault();
      const g = d.groups[+el.closest('[data-g]').dataset.g], top = +el.closest('tr').dataset.i, at = COLS.findIndex(c => c[0] === el.dataset.k); let left = 0;
      String(got).replace(/\r/g, '').replace(/\n+$/, '').split('\n').forEach((ln, y) => { if (!g.rows[top + y]) g.rows.push(line()); ln.split('\t').forEach((v, k) => { const c = COLS[at + k]; if (!c || !v.trim()) return; const r = g.rows[top + y]; if (c[0] === 'type') r.type = v.trim(); else if (['Frame', 'Glass', 'Door'].includes(c[2])) { const hit = d.rates.find(p => p.kind === c[2] && A.norm(p.name) === A.norm(v)); if (hit) r[c[0]] = hit.id; else left++; } else { const n = num(v); if (Number.isNaN(n) || n < 0) left++; else r[c[0]] = n; } }); });
      touch(); drawGroups(); sums(); if (left) toast(left + (left === 1 ? ' pasted cell did' : ' pasted cells did') + ' not fit and ' + (left === 1 ? 'was' : 'were') + ' left out', true);
    });
    const good = () => { const b = $('.bad', main); if (b) { b.focus(); throw new Error('One of the numbers is not right. It is marked in red.'); } };
    const save = async () => {
      good(); const sent = JSON.stringify([d, title]), r = (await api('jobPriceSave', { id: rec && rec.id, baseVersion: rec && rec.version, project: j.name, title, data: d })).record;
      keepPrice(r);
      const same = sent === JSON.stringify([d, title]), fresh = !rec; rec = r; if (!same) return r;      // typed while it was saving: still not saved
      B.dirty(false); if (fresh) editor(j, r, r.data); else $('#vpstate').textContent = 'Saved'; return r;
    };
    // Once a pricing has a Google Sheet, every save goes to both places.
    const store = (b, google) => { if (sending) return toast('Still saving. One moment.'); sending = true; return run(b, async () => { const r = await save(); if (google || r.data.sheet) await toGoogle(j, r.id); else toast('Saved'); }, 'Saving…').finally(() => { sending = false; }); };
    live = rec ? { id: rec.id, set: r => { if (!rec || rec.id !== r.id) return; rec = r; const l = $('#vpgs'); if (l) l.innerHTML = inGoogle({ sheet: r.data.sheet }); } } : null;
    const act = {
      save: b => store(b, false), google: b => store(b, true), ask: () => askVendors(j, d),
      amount: () => form('Use as proposal amount', [{ k: 'amount', label: 'Proposal amount', type: 'num', wide: true, hint: 'This is written on the Estimation board for ' + j.name + '. Round it if you want.' }], { amount: d.proposal && Math.abs(t.all.price - d.sheetTotal) <= 5 ? d.proposal : Math.round(t.all.price) }, 'Put it on the board', async v => {
        if (!(v.amount > 0)) throw new Error('Type the amount'); good(); await A.apiPost('updateDeal', { row: j.row, name: j.name, changes: { amount: v.amount } }); j.amount = v.amount; toast('Proposal amount is on the Estimation board'); }),
      final: async b => { if (!final && !(await run(b, async () => { good(); if (!rec || $('#vpstate').textContent || rec.status === 'Draft') { const r = await save(); if (r.data.sheet) await toGoogle(j, r.id); } return true; }, 'Saving…'))) return; const c = d.final || {}, dp = d.proposal && Math.abs(t.all.price - d.sheetTotal) <= 5 ? d.proposal : Math.round(t.all.price);
        form('Price is final', [{ k: 'amount', label: 'Proposal amount', type: 'num', wide: true, hint: 'The customer pays this. It goes on the Estimation board and into the proposal. The sections share it by their price.' + (c.check ? ' It was ' + whole(c.amount) + '.' : '') }], { amount: dp }, 'Mark it final', async v => { if (!(v.amount > 0)) throw new Error('Type the amount'); const g = await api('priceFinal', { id: rec.id, baseVersion: rec.version, amount: v.amount }); keepPrice(g.record); if (g.board) j.amount = v.amount; pr.refresh(); B.dirty(false); editor(j, g.record, g.record.data); toast(g.board ? 'The price is final. You can make the proposal now.' : 'The price is final, but the board could not be changed. Put the amount there by hand.', !g.board, 7000); }); },
      reopen: async b => { const n = pr.fromPrice(rec.id).length; if (n && !(await A.confirmBox('Open this price for changes? Its proposal waits until you mark the price final again.', 'Open for changes'))) return; await run(b, async () => { const r = (await api('priceReopen', { id: rec.id, baseVersion: rec.version })).record; keepPrice(r); pr.refresh(); editor(j, r, r.data); }, 'Opening…'); },
      proposal: b => run(b, () => { const l = pr.fromPrice(rec.id); return l.length ? pr.open(j, l[0].id) : pr.make(j, rec.id); }, 'Filling in…'),
      group: () => { d.groups.push(group('')); touch(); drawGroups(); sums(); $$('.vp-name').pop().focus(); },
      pick: () => pick(j, r => { const e = d.rates.find(y => y.kind === r.kind && !y.name && !J.isNum(y.cost)); if (e) Object.assign(e, r, { id: e.id }); else d.rates.push(r); touch(); all(); }, l => { if (!d.groups.length) d.groups.push(group('')); d.groups[0].lumps.push(l); touch(); drawGroups(); sums(); }),
      fill: () => {
        const s = suggest(j), said = []; let lines = 0;
        ['Frame', 'Glass', 'Door'].forEach(k => {
          const key = k.toLowerCase(), i = s[k]; if (!i) return; const none = d.rates.filter(r => r.kind === k && !J.isNum(r.cost) && (!r.name || k !== 'Door' || d.rates.filter(y => y.kind === k).length === 1));
          const bare = k === 'Door' ? [] : d.groups.flatMap(g => (g.lumps.some(l => l.kind === k && J.isNum(l.cost)) ? [] : g.rows.filter(r => r.w && r.h && !r[key] && !(r.door && !r.frame && !r.glass) && !(k === 'Frame' && d.rates.some(y => y.id === r.glass && /mirror/i.test(y.name))))));
          let use = none[0]; if (use) { const nm = use.name; Object.assign(use, i.r, { id: use.id }); if (nm) use.name = nm; said.push(k); }
          if (bare.length) { use = use || d.rates.find(r => r.kind === k && J.isNum(r.cost)); if (!use) { use = { ...i.r, id: uid() }; d.rates.push(use); } bare.forEach(r => { r[key] = use.id; lines++; }); }
        });
        if (!said.length && !lines) return toast('Nothing to fill in. Prices that are missing could not be found in quotes, vendor prices or past job sheets.', true, 7000);
        touch(); all(); toast([said.length ? said.join(', ') + ' price filled in' : '', lines ? lines + (lines === 1 ? ' line' : ' lines') + ' filled in' : ''].filter(Boolean).join('. ') + '. Check them.', false, 7000);
      },
      copy: async () => { if (await B.leave()) { const n = pricesOf(j).length + 1, c = { ...d }; ['final', 'follows', 'sheet'].forEach(k => delete c[k]); editor(j, null, c, { title: 'Option ' + n }); } },
      rm: async () => { if (!(await A.confirmBox('Remove "' + rec.title + '"?' + (rec.data.sheet ? ' Its Google Sheet stays in Drive.' : ''), 'Remove'))) return; try { await api('remove', { kind: 'jobprice', id: rec.id, baseVersion: rec.version }); data.prices = data.prices.filter(p => p.id !== rec.id); B.dirty(false); toast('Removed'); openJob(j); } catch (e) { toast(e.message.replace(/^CONFLICT: /, ''), true, 9000); } },
      hist: async () => { const m = A.modal('History: ' + rec.title, '<div class="loading">Loading…</div>'); try { const h = (await api('jobPriceHistory', { id: rec.id })).items; $('.modal-body', m.el).innerHTML = `<ul class="bz-hist">${h.map(y => { const c = (y.changes || {}).total; return `<li><b>${esc(y.at)}</b> ${esc(y.who)} ${esc(y.action)} ${c ? esc((c.from ? whole(c.from) + ' to ' : '') + whole(c.to)) : ''}</li>`; }).join('')}</ul>`; } catch (e) { $('.modal-body', m.el).innerHTML = `<p class="bz-err">${esc(e.message)}</p>`; } },
    };
    all();
    [$('.bz-head', main), $('#vpbar'), $('#vpnote'), ...$$('.panel', main).slice(0, 1), $('[data-a="group"]', main)].filter(Boolean).forEach(b => b.addEventListener('click', e => { const k = e.target.closest('[data-a]'), add = e.target.closest('[data-add]'); if (k) act[k.dataset.a](k); else if (add) { d.rates.push(rate(add.dataset.add)); touch(); all(); const l = $$('[data-k="name"]', $('#vprates')).pop(); if (l) l.focus(); } }));
    $('.bz-back', main).addEventListener('click', async () => { if (await B.leave()) openJob(j); });
    window.scrollTo(0, 0);
  }

  /** Prices to choose from: this job's quotes first, then vendor prices, then what other jobs' Google sheets used. */
  function choices(j) {
    const kindOf = (cat, unit) => (cat === 'Glass' ? 'Glass' : cat === 'Doors' ? 'Door' : cat === 'Frames' ? 'Frame' : /glass|mirror/i.test(cat) ? 'Glass' : unit === 'EA' ? 'Door' : 'Frame'), unitOf = (u, k) => { u = String(u || '').toUpperCase(); return /^SQ|^SF/.test(u) ? 'SF' : /^L/.test(u) ? 'LF' : /^EA/.test(u) ? 'EA' : k === 'Door' ? 'EA' : null; }, items = [];
    const add = (sec, name, cat, unit, cost, m) => { const kind = kindOf(cat, unit), u = unitOf(unit, kind); if (!J.isNum(cost) || !u || (kind === 'Glass' && u === 'LF') || (kind === 'Door' && u !== 'EA')) return; items.push({ sec, sub: m.sub, r: { ...rate(kind), name, unit: u, cost, w: m.w ?? (kind === 'Door' ? 3 : null), h: m.h ?? (kind === 'Door' ? 7 : null), source: m.source, vendor: m.vendor || '', ref: m.ref || '', date: m.date || '', expires: m.expires || '' } }); };
    const late = e => (e && e < B.today() ? ', expired' : '');
    quotesOf(j.name).forEach(x => { const y = x.data, ref = y.no ? 'quote ' + y.no : 'quote'; items.push({ sec: 'Quotes for this job', whole: true, sub: `Whole quote as one price${late(y.expires)}`, r: { name: y.vendor + ' ' + (y.no || ''), cost: y.total, unit: 'total' }, l: { id: uid(), desc: y.vendor + (y.scope ? ': ' + y.scope : ''), kind: y.lines.every(l => l.cat === 'Frames') ? 'Frame' : y.lines.every(l => l.cat === 'Glass') ? 'Glass' : 'Other', cost: y.total, ref: ref + ', ' + day(y.date) } });
      y.lines.forEach(l => add('Quotes for this job', l.desc, l.cat, l.unit, l.price, { sub: y.vendor + ', ' + ref + late(y.expires), source: 'Vendor quote', vendor: y.vendor, ref, date: y.date, expires: y.expires })); });
    B.vendors().forEach(v => (v.data.products || []).filter(p => p.active !== false).forEach(p => { const b = C.bestPrice(p.prices, B.today(), B.home().settings.priceDays); if (b) add('Vendor prices', p.name, p.cat, p.unit, b.price, { sub: v.title + ', ' + C.priceState(b, B.today(), B.home().settings.priceDays).label + ', ' + day(b.date), source: b.source, vendor: v.title, ref: b.ref, date: b.date, expires: b.expires }); }));
    B.quotes().filter(x => A.norm(x.project) !== A.norm(j.name)).forEach(x => x.data.lines.forEach(l => add('Quotes for other jobs', l.desc, l.cat, l.unit, l.price, { sub: x.data.vendor + ', ' + (x.project || 'no job') + late(x.data.expires), source: 'Vendor quote', vendor: x.data.vendor, ref: x.data.no ? 'quote ' + x.data.no : 'quote', date: x.data.date, expires: x.data.expires })));
    ((data.list && data.list.items) || []).forEach(p => add('Team price list', p.name, { Glass: 'Glass', Door: 'Doors', Frame: 'Frames' }[p.kind], p.unit, p.cost, { sub: p.note || data.list.title, source: 'Catalog', vendor: 'Team price list', ref: '', date: data.list.date, w: p.w ?? undefined, h: p.h ?? undefined }));
    const seen = {}; data.sheets.slice().sort((a, b) => String(b.modified).localeCompare(String(a.modified))).forEach(s => (s.rates || []).forEach(r => { const k = [r.kind, A.norm(r.name), r.cost, r.unit].join('|'); if (seen[k]) { seen[k].n++; return; } const job = String(s.title || '').trim(); add('Used on other jobs\' Google sheets', r.name, { Glass: 'Glass', Door: 'Doors', Frame: 'Frames' }[r.kind], r.unit, r.cost, { sub: job, source: 'Past ABCO price', ref: job, w: r.w ?? undefined, h: r.h ?? undefined }); const it = items[items.length - 1]; if (it && it.r.name === r.name) { it.n = 1; seen[k] = it; } }));
    return items;
  }
  /** The first price that fits each kind: a quote for this job, then a vendor price still in date, then the one used most on past job sheets. */
  function suggest(j) {
    const out = {}, all = choices(j).filter(i => !i.whole && !(i.r.expires && i.r.expires < B.today()) && i.r.unit === { Frame: 'LF', Glass: 'SF', Door: 'EA' }[i.r.kind] && !/^(frame|glass|door) at /i.test(i.r.name) && !/mirror|spandrel|film/i.test(i.r.name)), old = B.today() && new Date(Date.now() - ((B.home().settings || {}).priceDays || 90) * 864e5).toISOString().slice(0, 10);
    ['Frame', 'Glass', 'Door'].forEach(k => { const l = all.filter(i => i.r.kind === k), past = l.filter(i => i.n).sort((a, b) => b.n - a.n)[0]; out[k] = l.find(i => i.sec === 'Quotes for this job') || l.find(i => i.sec === 'Vendor prices' && i.r.date >= old) || past || null; });
    return out;
  }
  /** A request for prices, written from the openings. It never holds a price, and a person sends it. */
  function askVendors(j, d) {
    const feet = v => { const t = Math.round(v * 12 * 16) / 16, f = Math.floor(t / 12), i = t - f * 12, w = Math.floor(i), x = Math.round((i - w) * 16); let n = x, m = 16; while (n && n % 2 === 0) { n /= 2; m /= 2; } return `${f}'-${w}${n ? ' ' + n + '/' + m : ''}"`; };
    const safe = id => { const r = d.rates.find(y => y.id === id); return r && r.name && !/^(frame|glass|door) at [\d.]+$/i.test(r.name) ? r.name.replace(/\s*\$\s*[\d.,]+/g, '').trim() : ''; };
    const write = what => {
      const out = [], glass = what !== 'Frames and doors', frame = what !== 'Glass';
      d.groups.forEach(g => { const l = g.rows.filter(r => r.w && r.h && r.qty && (what === 'Everything' || (glass ? r.glass : r.frame || r.door))); if (!l.length) return; if (g.name) out.push('', g.name); l.forEach(r => out.push(`${r.type || 'Opening'}: ${feet(r.w)} x ${feet(r.h)}, quantity ${r.qty}` + [glass && safe(r.glass) && 'glass ' + safe(r.glass), frame && safe(r.frame) && 'frame ' + safe(r.frame), frame && safe(r.door) && 'door ' + safe(r.door)].filter(Boolean).map(y => ', ' + y).join(''))); });
      return `Hello,\n\nPlease send us your price for ${j.name}.\n\nSizes are opening sizes, width x height.\n${out.join('\n').trim() || '(No openings with a size yet)'}\n\nPlease include fabrication, delivery and tax as separate lines, your lead time, and how long the price is good for.\n${j.location ? 'Delivery address: ' + j.location : 'Delivery address: '}\n\nThank you`;
    };
    const vs = B.vendors().filter(v => v.status !== 'Inactive'), m = A.modal('Ask vendors for a price', `<div class="bz-form vp-ask"><label>Ask for<select data-w>${['Glass', 'Frames and doors', 'Everything'].map(o => `<option>${o}</option>`).join('')}</select></label><label>Vendor<select data-v><option value="">Choose in the email</option>${vs.map((v, i) => `<option value="${i}">${esc(v.title)}${v.data.email ? '' : ' (no email saved)'}</option>`).join('')}</select></label><label class="wide">Message<textarea data-t rows="14"></textarea></label><label class="wide vp-check"><input type="checkbox" data-wait checked/> Add this vendor to the list of prices we are waiting for</label><p class="bz-hint wide">No prices are in this message. Check it first. Nothing is sent from here: you send it from your own email.</p></div><div class="modal-actions"><button type="button" data-c>Copy</button><button type="button" class="btn-primary" data-o>Open in Gmail</button></div>`, { wide: true });
    const box = $('[data-t]', m.el), set = () => { box.value = write($('[data-w]', m.el).value); }, who = () => vs[$('[data-v]', m.el).value] || null, asked = new Set(), wait = () => { const v = who(), what = { 'Glass': 'Glass', 'Frames and doors': 'Frames', 'Everything': 'Glass and frames' }[$('[data-w]', m.el).value]; if (!v || !$('[data-wait]', m.el).checked || asked.has(v.id + what)) return; asked.add(v.id + what); A.apiPost('vendorReqAdd', { board: 'Estimation', project: j.name, vendors: [v.title], what }).catch(() => { /* it is on the list already */ }); }, copy = async () => { try { await navigator.clipboard.writeText(box.value); return true; } catch (e) { box.select(); return document.execCommand('copy'); } }; set(); $('[data-w]', m.el).addEventListener('change', set);
    $('[data-c]', m.el).addEventListener('click', async () => { wait(); toast((await copy()) ? 'Copied' : 'Select the text and copy it', false); });
    $('[data-o]', m.el).addEventListener('click', async () => {
      const w = $('[data-w]', m.el).value, v = who(), url = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encodeURIComponent((v && v.data.email) || '') + '&su=' + encodeURIComponent('RFQ ' + (w === 'Everything' ? '' : w + ' ') + '- ' + j.name + (v ? ' (' + v.title + ')' : '')), full = url + '&body=' + encodeURIComponent(box.value), long = full.length > 7000;
      wait(); window.open(long ? url : full, '_blank', 'noopener'); if (long) { const c = await copy(); toast(c ? 'The message is long, so it was copied. Paste it into the email.' : 'The message is long. Copy it and paste it into the email.', false, 9000); }
    });
  }
  function pick(j, use, lump) {
    const items = choices(j), m = A.modal('Pick a price', `<input type="text" data-q placeholder="Search a glass, frame, door or vendor…" aria-label="Search prices"/><div class="vp-pick" data-l></div>`, { wide: true });
    const draw = () => {
      const w = A.norm($('[data-q]', m.el).value).split(' ').filter(Boolean), hit = items.map((i, n) => ({ ...i, n0: n })).filter(i => w.every(y => A.norm([i.r.name, i.sub, i.r.kind].join(' ')).includes(y))), secs = [...new Set(hit.map(i => i.sec))];
      $('[data-l]', m.el).innerHTML = secs.map(s => { const l = hit.filter(i => i.sec === s); return `<h4 class="section-title">${esc(s)}</h4>${l.slice(0, 40).map(i => `<button type="button" class="vp-item" data-n="${i.n0}"><span><b>${esc(i.r.name)}</b><small>${esc(i.sub || '')}${i.n > 1 ? ' and ' + (i.n - 1) + ' more' : ''}</small></span><span class="r"><b>${usd(i.r.cost)}</b><small>${i.whole ? 'one price' : 'per ' + i.r.unit}</small></span></button>`).join('')}${l.length > 40 ? '<p class="bz-hint">Search to see more.</p>' : ''}`; }).join('') || empty('No prices found', 'Add a quote for this job, or type the price in the list.');
    };
    $('[data-q]', m.el).addEventListener('input', draw); draw();
    $('[data-l]', m.el).addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b) return; const i = items[+b.dataset.n]; if (i.whole) lump(i.l); else use({ ...i.r, id: uid() }); m.close(); toast('Added'); });
  }
  return { list, proposals: async box => { view = null; await load(); onList = () => { if (box.isConnected) pr.draw(box); }; return pr.all(box); }, openByName: async (name, proposal) => { await load(); const j = data.jobs.find(x => A.norm(x.name) === A.norm(name)); if (j && proposal) { try { await pr.open(j, proposal); return true; } catch (e) { toast(e.message, true, 8000); } } if (j) openJob(j); return !!j; }, update, reset: () => { data = null; } };
};
