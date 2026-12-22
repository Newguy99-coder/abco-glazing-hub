// BEAMER — real PDFs with Smart Loading. Uses PDF.js (Apache 2.0) and never changes a PDF.
// Opens the page index first, draws the chosen page first, then sharpens only the part on screen, in tiles.
// The rest of BEAMER sees page units only: 100 units = 1 inch of paper. Markups and scales never depend on what is drawn here.
window.BeamerPdf = (() => {
  let LIB = new URL('.', document.baseURI).href; const VERSION = 'pdfjs-6.5.438/2';   // VERSION is part of every cache key: change it when drawing changes
  const UNIT = 100 / 72;                 // PDF points to page units
  const PAGE_PX = 2200, TILE = 1024;     // longest side of a whole-page picture; size of one sharp tile
  const MAX_DENSITY = 12;                // most pixels per page unit (1,200 dots per inch)
  const LIMIT = { pages: 100e6, tiles: 200e6, thumbs: 600, read: 400e6, warm: 2, awake: 2 };   // bytes, bytes, pictures, bytes read before the engine is restarted, pages kept ready, files kept open
  const CHUNK = 256 * 1024;

  let lib = null;
  /** The PDF.js files sit next to this page. When they are not there, they are in the folder pdfjs. */
  const load = () => import(LIB + 'pdf.min.mjs').catch(e => { const folder = new URL('pdfjs/', document.baseURI).href; if (LIB === folder) throw e; return import(folder + 'pdf.min.mjs').then(m => { LIB = folder; return m; }); });
  const part = dir => LIB.endsWith('/pdfjs/') ? LIB + dir : LIB;      // next to this page everything is in one place; in the folder, by kind
  const engine = () => lib || (lib = load().then(m => { m.GlobalWorkerOptions.workerSrc = LIB + 'pdf.worker.min.mjs'; m.GlobalWorkerOptions.rendererSrc = LIB + 'pdf.renderer.min.mjs'; return m; }).catch(e => { lib = null; throw new Error('The PDF viewer did not load. Check the connection and try again. (' + e.message + ')'); }));

  addEventListener('unhandledrejection', e => { if (e.reason && e.reason.name === 'AbortException') e.preventDefault(); });      // PDF.js reports reads that were under way when a file was closed

  /* ---------- PdfCacheService: three separate caches, each with a limit, oldest use out first ---------- */
  class Cache {
    constructor(limit, drop, busy = () => false) { Object.assign(this, { limit, drop, busy, map: new Map(), size: 0, hits: 0 }); }
    get(k) { const v = this.map.get(k); if (v) { this.map.delete(k); this.map.set(k, v); this.hits++; } return v && v.item; }
    has(k) { return this.map.has(k); }
    set(k, item, size) {
      this.delete(k); this.map.set(k, { item, size }); this.size += size;
      for (const [key, v] of this.map) { if (this.size <= this.limit) break; if (key !== k && !this.busy(key, v.item)) this.delete(key); }
    }
    delete(k) { const v = this.map.get(k); if (!v) return; this.map.delete(k); this.size -= v.size; this.drop(v.item); }
    clear(prefix) { for (const k of [...this.map.keys()]) if (k.startsWith(prefix)) this.delete(k); }
  }
  const free = c => { c.remove(); c.width = c.height = 0; };      // gives the picture's memory back at once
  let wanted = new Set();                                         // what the open page needs on screen now; never dropped
  const pages = new Cache(LIMIT.pages, free, k => wanted.has(k)), tiles = new Cache(LIMIT.tiles, free, k => wanted.has(k)), thumbs = new Cache(LIMIT.thumbs, url => URL.revokeObjectURL(url));

  /* ---------- PdfRenderService: one list of work, most urgent first; work nobody needs any more is cancelled ---------- */
  const URGENT = { page: 0, tile: 1, near: 2, thumb: 3, next: 4, inspect: 5 };
  const jobs = new Map(); let running = 0, order = 0;
  function want(key, pri, run) {
    const j = jobs.get(key);
    if (j) { if (pri < j.pri) j.pri = pri; return j.done; }
    const job = { key, pri, run, at: order++, on: false };
    job.done = new Promise((ok, no) => { job.ok = ok; job.no = no; }); job.done.catch(() => {});
    jobs.set(key, job);
    if (pri <= URGENT.near) for (const o of jobs.values()) if (o.on && o.pri >= URGENT.next && o.task) { o.again = true; o.task.cancel(); }
    queueMicrotask(pump); return job.done;
  }
  function drop(test) { for (const j of [...jobs.values()]) if (test(j)) { if (j.on) { j.gone = true; if (j.task) j.task.cancel(); } else jobs.delete(j.key); } }
  function pump() {
    while (running < 2) {
      let next = null; for (const j of jobs.values()) if (!j.on && (!next || j.pri < next.pri || (j.pri === next.pri && j.at < next.at))) next = j;
      if (!next || (running && next.pri >= URGENT.thumb)) return;      // quiet work runs alone and never beside urgent work
      const j = next; j.on = true; running++;
      Promise.resolve().then(() => j.run(j)).then(v => { jobs.delete(j.key); j.ok(v); }, e => {
        if (e && e.name === 'RenderingCancelledException') { if (j.again && !j.gone) { j.on = j.again = false; j.task = null; } else jobs.delete(j.key); }
        else { jobs.delete(j.key); j.no(e); }
      }).finally(() => { running--; pump(); });
    }
  }

  /* ---------- PdfDeliveryService: a source is { name, size, read(begin, end) }. A file on this computer, or one in Google Drive read through the Hub (beamer-share.js) ---------- */
  const fromFile = file => ({ name: file.name, size: file.size, read: (a, b) => file.slice(a, b).arrayBuffer() });

  /* ---------- PdfDocumentService ---------- */
  const awake = new Set();        // open files, least recently used first; the others sleep until a page of theirs is wanted
  class Doc {
    constructor(source, ask) { Object.assign(this, { source, ask, read: 0, total: 0, requests: 0, warm: new Map(), sizes: new Map(), error: null, onFail: null }); }
    async start() {
      const m = await engine(), src = this.source, doc = this;
      let range;
      const failed = new Promise((_, no) => {
        class Range extends m.PDFDataRangeTransport {
          requestDataRange(a, b) {
            if (!doc.task || doc.range !== this) return;
            doc.requests++;
            src.read(a, b).then(buf => { if (doc.range !== this) return; doc.read += buf.byteLength; doc.total += buf.byteLength; this.onDataRange(a, new Uint8Array(buf)); }).catch(why => { if (doc.range === this) { const e = why && why.said ? why : new Error(`${src.name} can't be read any more. It may have been moved, renamed or changed.`); doc.fail(e); no(e); } });
          }
        }
        range = new Range(src.size, null);
      });
      failed.catch(() => {});
      this.range = range; this.read = 0; this.warm.clear();
      this.task = m.getDocument({ range, rangeChunkSize: CHUNK, disableAutoFetch: true, disableStream: true, password: this.password, wasmUrl: part('wasm/'), standardFontDataUrl: part('standard_fonts/'), iccUrl: part('iccs/'), verbosity: 0 });
      this.task.onPassword = async (give, why) => { const p = this.ask ? await this.ask(why === m.PasswordResponses.INCORRECT_PASSWORD) : null; if (p == null) { this.task.destroy(); return; } this.password = p; give(p); };
      try { this.pdf = await Promise.race([this.task.promise, failed]); }
      catch (e) { const t = this.task; this.task = this.range = null; if (t) t.destroy().catch(() => {}); throw e.name === 'InvalidPDFException' ? new Error(`${src.name} is not a readable PDF.`) : e.name === 'PasswordException' || /destroyed/i.test(e.message) ? new Error(`${src.name} needs its password to open.`) : e; }
      this.pages = this.pdf.numPages; this.id = this.pdf.fingerprints.filter(Boolean).join('-') + '-' + src.size;   // the PDF's own ids and its size: a new version of a drawing gets new ones
      return this;
    }
    fail(e) { this.error = e; this.sleep(); drop(j => j.key.startsWith(this.id + '|')); if (this.onFail) this.onFail(e); }
    key(n, ...more) { return [this.id, n, VERSION + (this.bare ? 'b' : ''), ...more].join('|'); }      // bare: without the PDF's own markups, which BEAMER draws itself
    async page(n) {
      if (this.error) throw this.error;
      if (this.read > LIMIT.read && !running2(this)) this.restart();
      if (!this.pdf && !this.opening) this.opening = this.start();
      if (this.opening) { try { await this.opening; } finally { this.opening = null; } }
      awake.delete(this); awake.add(this);
      for (const d of awake) { if (awake.size <= LIMIT.awake) break; if (d !== this && d !== view.doc && !running2(d, 0)) d.sleep(); }
      let p = this.warm.get(n);
      if (!p) p = await this.pdf.getPage(n);
      this.warm.delete(n); this.warm.set(n, p);
      for (const [k, q] of this.warm) { if (this.warm.size <= LIMIT.warm) break; if (k !== n && q.cleanup()) this.warm.delete(k); else if (k === n) break; }
      return p;
    }
    /** PDF.js keeps every piece it has read. After a lot of browsing the engine is reopened, which empties it. Pictures already drawn stay. */
    restart() { this.restarts = (this.restarts || 0) + 1; this.sleep(); }
    sleep() { const t = this.task; this.task = this.range = this.pdf = null; this.warm.clear(); awake.delete(this); if (t) t.destroy().catch(() => {}); }
    /** Lets go of a page's decoded pictures (a scan can be 140 MB) unless it is the one on screen */
    release(n) { const p = this.warm.get(n); if (p && !(view.doc === this && view.n === n) && p.cleanup()) this.warm.delete(n); }
    /** Size and geometry of a page, from the PDF itself: crop box, rotation and unit. This is what markups and scales are tied to. */
    async geometry(n) {
      if (!this.sizes.has(n)) { const p = await this.page(n), v = p.getViewport({ scale: 1 }); this.sizes.set(n, { w: +(v.width * UNIT).toFixed(3), h: +(v.height * UNIT).toFixed(3), box: p.view.map(x => +x.toFixed(3)), rotate: p.rotate, unit: p.userUnit || 1 }); }
      return this.sizes.get(n);
    }
    /** Sheet names already in the file: its bookmarks, then its page labels. Suggestions only. */
    async names() {
      await this.page(1); const out = {}, pdf = this.pdf;
      try { const l = await pdf.getPageLabels(); if (l) l.forEach((x, i) => { if (/[a-z]/i.test(x) && /\d/.test(x)) out[i + 1] = x; }); } catch (e) { /* no labels */ }
      try {
        const flat = [], walk = l => (l || []).forEach(o => { if (flat.length < 3000) { flat.push(o); walk(o.items); } }); walk(await pdf.getOutline());
        for (const o of flat) { const d = typeof o.dest === 'string' ? await pdf.getDestination(o.dest) : o.dest; if (!d || d[0] == null) continue; const n = typeof d[0] === 'number' ? d[0] + 1 : await pdf.getPageIndex(d[0]) + 1; if (!out[n] || !out[n].includes(' ')) out[n] = o.title.trim(); }
      } catch (e) { /* no bookmarks */ }
      return out;
    }
    close() { drop(j => j.key.startsWith(this.id + '|')); this.sleep(); }
  }
  const running2 = (doc, most = 1) => { let n = 0; for (const j of jobs.values()) if (j.on && j.key.startsWith(doc.id + '|')) n++; return n > most; };   // more than the job that is asking
  async function open(source, ask) { return new Doc(source, ask).start(); }

  /** Draws part of a page: density in pixels per page unit, area in page units */
  async function paint(doc, n, density, area, job, canvas = document.createElement('canvas')) {
    const p = await doc.page(n); if (job && (job.gone || job.again)) throw Object.assign(new Error('cancelled'), { name: 'RenderingCancelledException' });
    canvas.width = Math.max(1, Math.round(area.w * density)); canvas.height = Math.max(1, Math.round(area.h * density));
    const g = doc.sizes.get(n) || await doc.geometry(n), whole = area.w >= g.w && area.h >= g.h, seen = p.recordedBBoxes;
    const box = [area.x / g.w, area.y / g.h, (area.x + area.w) / g.w, (area.y + area.h) / g.h];
    const task = p.render({ canvas, viewport: p.getViewport({ scale: density * UNIT, offsetX: -area.x * density, offsetY: -area.y * density }), background: '#fff', annotationMode: doc.bare ? 0 : 1, recordOperations: whole,
      operationsFilter: whole || !seen ? null : i => !seen.isEmpty(i) && seen.minX(i) <= box[2] && seen.maxX(i) >= box[0] && seen.minY(i) <= box[3] && seen.maxY(i) >= box[1] });   // a tile skips everything drawn elsewhere on the page
    if (job) job.task = task;
    try { await task.promise; } catch (e) { free(canvas); throw e; }
    return canvas;
  }
  const bytes = c => c.width * c.height * 4;
  const pageDensity = g => PAGE_PX / Math.max(g.w, g.h);
  function wholePage(doc, n, pri, live) {
    const key = doc.key(n, 'page'), hit = pages.get(key); if (hit) return Promise.resolve(hit);
    return want(key, pri, async job => { const g = await doc.geometry(n), c = document.createElement('canvas'); if (live) live(c); await paint(doc, n, pageDensity(g), { x: 0, y: 0, w: g.w, h: g.h }, job, c); pages.set(key, c, bytes(c)); doc.release(n); return c; });
  }

  /* ---------- PdfPreviewService: thumbnails, kept in memory only so private drawings are not left on a shared computer ---------- */
  function thumb(doc, n) {
    const key = doc.key(n, 'thumb'), hit = thumbs.get(key); if (hit) return Promise.resolve(hit);
    return want(key, URGENT.thumb, async job => {
      const g = await doc.geometry(n), big = pages.get(doc.key(n, 'page')), d = 330 / Math.max(g.w, g.h); let c;
      if (big) { c = document.createElement('canvas'); c.width = Math.round(g.w * d); c.height = Math.round(g.h * d); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(big, 0, 0, c.width, c.height); }
      else c = await paint(doc, n, d, { x: 0, y: 0, w: g.w, h: g.h }, job);
      const url = URL.createObjectURL(await new Promise(r => c.toBlob(r, 'image/webp', 0.8))); free(c); thumbs.set(key, url, 1); doc.release(n); return url;
    });
  }
  const cachedThumb = (doc, n) => thumbs.get(doc.key(n, 'thumb')) || '';
  const dropThumbs = () => drop(j => j.pri === URGENT.thumb && !j.on);

  /* ---------- PdfInspectionService: a hint about the page, never a reason to change it ---------- */
  function inspect(doc, n) {
    return want(doc.key(n, 'inspect'), URGENT.inspect, async () => {
      const m = await engine(), O = m.OPS, l = await (await doc.page(n)).getOperatorList(), pic = new Set([O.paintImageXObject, O.paintInlineImageXObject, O.paintImageMaskXObject, O.paintImageXObjectRepeat, O.paintImageMaskXObjectGroup, O.paintInlineImageXObjectGroup]);
      let images = 0, lines = 0; for (const f of l.fnArray) if (pic.has(f)) images++; else if (f === O.constructPath) lines++;
      return images ? (lines < 20 ? 'Scanned' : 'Mixed') : 'Vector';
    });
  }

  /* ---------- TakeoffGeometryService: page units to the turned sheet on screen, and back ---------- */
  const geometry = {
    size: (g, rot) => rot % 180 ? { w: g.h, h: g.w } : { w: g.w, h: g.h },
    transform: (g, rot) => ({ 0: '', 90: `translate(${g.h} 0) rotate(90)`, 180: `translate(${g.w} ${g.h}) rotate(180)`, 270: `translate(0 ${g.w}) rotate(270)` })[rot],
    toPage: (g, rot, [X, Y]) => ({ 0: [X, Y], 90: [Y, g.h - X], 180: [g.w - X, g.h - Y], 270: [g.w - Y, X] })[rot],
  };

  /* ---------- the picture under the markups: whole page first, then sharp tiles for the visible part ---------- */
  const el = document.createElement('div'), world = document.createElement('div'); el.className = 'bm-pdf'; world.className = 'bm-world'; el.append(world);
  const view = { el, doc: null, n: 0, state: '', error: null, onstate: null, onready: null };
  let g = null, rot = 0, cam = null, timer = 0, stamp = 0, baseKey = '';
  const setState = (s, e = null) => { if (view.state === s && !e) return; view.state = s; view.error = e; if (view.onstate) view.onstate(s, e); };
  const place = (c, a) => { c.style.cssText = `left:${a.x}px;top:${a.y}px;width:${a.w}px;height:${a.h}px`; };
  view.clear = () => { stamp++; clearTimeout(timer); view.doc = null; view.n = 0; g = null; wanted = new Set(); drop(j => j.pri !== URGENT.thumb); world.replaceChildren(); setState(''); };
  view.show = async (doc, n, turn = 0) => {
    rot = turn;
    if (view.doc === doc && view.n === n) { if (cam) view.move(cam.vb, cam.W); return; }
    const me = ++stamp; clearTimeout(timer); view.doc = doc; view.n = n; g = null; cam = null; view.kind = '';
    drop(j => j.pri !== URGENT.thumb && j.key !== doc.key(n, 'page')); world.replaceChildren(); baseKey = doc.key(n, 'page'); wanted = new Set([baseKey]); setState('loading');
    try {
      const size = await doc.geometry(n); if (me !== stamp) return;
      g = size; if (cam) view.move(cam.vb, cam.W); if (view.onready) view.onready(doc, n, size);
      const full = { x: 0, y: 0, w: g.w, h: g.h }, small = cachedThumb(doc, n);
      if (small && !pages.has(baseKey)) { const i = new Image(); i.src = small; place(i, full); world.append(i); }
      const put = c => { if (me !== stamp || c.parentNode === world) return; place(c, full); world.prepend(c); };
      const c = await wholePage(doc, n, URGENT.page, put); if (me !== stamp) return;
      put(c); world.querySelectorAll('img').forEach(i => i.remove()); tilesNow();
      timer = setTimeout(() => { if (me !== stamp) return; [n + 1, n - 1].filter(k => k > 0 && k <= doc.pages).forEach(k => wholePage(doc, k, URGENT.next).catch(() => {})); inspect(doc, n).then(k => { if (me === stamp) { view.kind = k; if (view.onstate) view.onstate(view.state, null); } }).catch(() => {}); }, 400);
    } catch (e) { if (me === stamp) setState('failed', e); }
  };
  view.retry = () => { const { doc, n } = view; view.n = 0; if (doc) view.show(doc, n, rot); };
  /** vb: the visible part of the turned sheet in page units; W: its width on screen in pixels */
  view.move = (vb, W) => {
    cam = { vb: { ...vb }, W }; if (!g) return;
    const k = W / vb.w; world.style.width = g.w + 'px'; world.style.height = g.h + 'px';
    const t = { 0: '', 90: `translate(${g.h}px,0) rotate(90deg)`, 180: `translate(${g.w}px,${g.h}px) rotate(180deg)`, 270: `translate(0,${g.w}px) rotate(270deg)` }[rot];
    world.style.transform = `scale(${k}) translate(${-vb.x}px,${-vb.y}px) ${t}`;
    clearTimeout(view.soon); view.soon = setTimeout(tilesNow, 60);
  };
  function tilesNow() {
    if (!g || !cam || !pages.has(baseKey)) return;
    const { doc, n } = view, me = stamp, need = cam.W / cam.vb.w * (window.devicePixelRatio || 1), base = pageDensity(g);
    if (need <= base * 1.05) { wanted = new Set([baseKey]); drop(j => j.pri === URGENT.tile || j.pri === URGENT.near); world.querySelectorAll('[data-k]').forEach(t => t.remove()); setState('sharp'); return; }
    const level = Math.min(MAX_DENSITY, 2 ** (Math.ceil(Math.log2(need) * 2 - 0.05) / 2)), size = TILE / level;
    const a = geometry.toPage(g, rot, [cam.vb.x, cam.vb.y]), b = geometry.toPage(g, rot, [cam.vb.x + cam.vb.w, cam.vb.y + cam.vb.h]);
    const see = { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), X: Math.max(a[0], b[0]), Y: Math.max(a[1], b[1]) }, mid = [(see.x + see.X) / 2, (see.y + see.Y) / 2], list = [];
    const pad = size / 2, c0 = Math.max(0, Math.floor((see.x - pad) / size)), c1 = Math.min(Math.ceil(g.w / size) - 1, Math.floor((see.X + pad) / size)), r0 = Math.max(0, Math.floor((see.y - pad) / size)), r1 = Math.min(Math.ceil(g.h / size) - 1, Math.floor((see.Y + pad) / size));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const area = { x: c * size, y: r * size, w: Math.min(size, g.w - c * size), h: Math.min(size, g.h - r * size) }, on = area.x < see.X && area.x + area.w > see.x && area.y < see.Y && area.y + area.h > see.y; list.push({ key: doc.key(n, 'tile', level.toFixed(4), c, r), area, on, far: Math.hypot(area.x + area.w / 2 - mid[0], area.y + area.h / 2 - mid[1]) }); }
    list.sort((p, q) => q.on - p.on || p.far - q.far);
    wanted = new Set([baseKey, ...list.map(t => t.key)]);
    drop(j => (j.pri === URGENT.tile || j.pri === URGENT.near) && !wanted.has(j.key));       // scrolled past: stop drawing it
    let left = 0;
    const show = (t, c) => { if (me !== stamp || !wanted.has(t.key)) return; if (c.parentNode !== world) { place(c, t.area); c.dataset.k = t.key; world.append(c); } };
    const settle = () => { if (left || me !== stamp) return; world.querySelectorAll('[data-k]').forEach(c => { if (!wanted.has(c.dataset.k)) c.remove(); }); setState('sharp'); };
    list.forEach(t => {
      const hit = tiles.get(t.key); if (hit) return show(t, hit);
      if (t.on) left++;
      want(t.key, t.on ? URGENT.tile : URGENT.near, async job => { const c = await paint(doc, n, level, t.area, job); tiles.set(t.key, c, bytes(c)); return c; })
        .then(c => { show(t, c); if (t.on) { left--; settle(); } }, e => { if (me === stamp && wanted.has(t.key) && t.on) setState('failed', e); });
    });
    if (left) setState('refining'); else settle();
  }

  /** A page as a picture for printing, at a safe size. The PDF itself is not touched. */
  async function picture(doc, n, px = 4400) { const s = await doc.geometry(n), c = await paint(doc, n, px / Math.max(s.w, s.h), { x: 0, y: 0, w: s.w, h: s.h }); const url = URL.createObjectURL(await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9))); free(c); doc.release(n); return url; }

  /* ---------- choosing files. Where the browser allows it, BEAMER remembers which file it was (not a copy of it) ---------- */
  const store = (mode, fn) => new Promise((ok, no) => { const r = indexedDB.open('abco_beamer', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onerror = () => no(r.error); r.onsuccess = () => { const t = r.result.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = () => { r.result.close(); ok(q.result); }; t.onerror = () => no(t.error); }; });
  const remember = (key, handle) => handle ? store('readwrite', s => s.put(handle, key)).catch(() => {}) : Promise.resolve();
  const recall = key => store('readonly', s => s.get(key)).catch(() => null);
  function pick() {
    if (window.showOpenFilePicker) return window.showOpenFilePicker({ id: 'beamer', types: [{ description: 'PDF drawings', accept: { 'application/pdf': ['.pdf'] } }] }).then(async ([h]) => ({ file: await h.getFile(), handle: h }), e => { if (e.name === 'AbortError') return null; throw e; });
    return new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.pdf,application/pdf'; i.addEventListener('change', () => ok(i.files[0] ? { file: i.files[0] } : null)); i.addEventListener('cancel', () => ok(null)); i.click(); });
  }

  /** The sheet on screen, for Robo Amir. It is made and sent only when someone asks him to read it. */
  Object.defineProperty(window, 'ABCO_SHEET', { configurable: true, get: () => (!view.doc || !view.n ? null : { name: view.doc.source.name + ', page ' + view.n, read: async () => {
    const doc = view.doc, n = view.n, url = await picture(doc, n, 2576);
    try {
      const blob = await (await fetch(url)).blob(), data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
      const text = await (await doc.page(n)).getTextContent().then(t => t.items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join('').slice(0, 30000), () => '');
      return { mime: 'image/jpeg', data, text };
    } finally { URL.revokeObjectURL(url); }
  } }) });

  return { open, fromFile, thumb, cachedThumb, dropThumbs, picture, geometry, view, pick, remember, recall,
    stats: () => ({ pages: pages.size, tiles: tiles.size, thumbs: thumbs.size, hits: pages.hits + tiles.hits, jobs: jobs.size, running, tileCount: tiles.map.size, pageCount: pages.map.size }), LIMIT };
})();
