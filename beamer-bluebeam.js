// BEAMER — markups to and from PDF, so they can be edited in Bluebeam and in BEAMER.
// Writing makes a separate copy of the drawing: the original's bytes come first, unchanged, and the markups are added after them.
// Uses pdf-lib (beamer-pdflib.js, MIT), loaded only when it is needed. No screen, no storage: beamer.js passes in what it has.
window.BeamerBluebeam = (() => {
  const LIMIT = 200e6;                                    // the whole file has to be in memory for this
  let lib = null;
  const engine = () => lib || (lib = new Promise((ok, no) => { if (window.PDFLib) return ok(window.PDFLib); const s = document.createElement('script'); s.src = 'beamer-pdflib.js?v=1'; s.onload = () => ok(window.PDFLib); s.onerror = () => { lib = null; no(new Error('The PDF writer did not load. Check the connection and try again.')); }; document.head.append(s); }));
  async function load(source, forWriting) {
    if (source.size > LIMIT) throw new Error(`${source.name} is too large for this (${Math.round(source.size / 1e6)} MB). The limit is ${LIMIT / 1e6} MB.`);
    const L = await engine(), bytes = new Uint8Array(await source.read(0, source.size));
    let doc; try { doc = await L.PDFDocument.load(bytes, { forIncrementalUpdate: forWriting, updateMetadata: false, throwOnInvalidObject: false }); }
    catch (e) { throw new Error(/encrypt/i.test(e.message) ? `${source.name} is protected, so its markups cannot be read or written.` : `${source.name} could not be read for markups.`); }
    return { L, doc, bytes };
  }

  /* ---------- positions: 0–1 of the page as BEAMER shows it, to PDF points and back. page = { box, rotate, unit } from beamer-pdf.js ---------- */
  const toPdf = (g, [u, v]) => { const [a, b, c, d] = g.box, W = c - a, H = d - b; return ({ 0: [a + u * W, d - v * H], 90: [a + v * W, b + u * H], 180: [c - u * W, b + v * H], 270: [c - v * W, d - u * H] })[g.rotate || 0]; };
  const toPage = (g, [x, y]) => { const [a, b, c, d] = g.box, W = c - a, H = d - b; return ({ 0: [(x - a) / W, (d - y) / H], 90: [(y - b) / H, (x - a) / W], 180: [(c - x) / W, (y - b) / H], 270: [(d - y) / H, (c - x) / W] })[g.rotate || 0]; };

  const feetText = n => { const all = Math.round(n * 12 * 100) / 100, f = Math.floor(all / 12), i = +(all - f * 12).toFixed(2); return `${f}'-${i}"`; };
  const subjectOf = it => `${it.mark_tag} (${feetText(+it.width || 0)} x ${feetText(+it.height || 0)})`;
  const side = `(\\d+(?:\\.\\d+)?)\\s*['’′]\\s*-?\\s*(?:(\\d+(?:\\.\\d+)?)(?:\\s+(\\d+)\\/(\\d+))?\\s*["”″])?`, SUBJECT = new RegExp(`^\\s*(\\S.{0,30}?)\\s*\\(\\s*${side}\\s*[xX×]\\s*${side}\\s*\\)`);
  /** W1A1 (17'-0" x 5'-0") → { mark, width, height } in feet */
  function readSubject(s) { const m = SUBJECT.exec(s || ''); if (!m) return null; const ft = i => +m[i] + ((+m[i + 1] || 0) + (m[i + 3] ? m[i + 2] / m[i + 3] : 0)) / 12; return { mark: m[1], width: ft(2), height: ft(6) }; }
  const rgb = c => { const n = parseInt(String(c).slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => +(v / 255).toFixed(4)); };
  const n2 = v => +v.toFixed(3);
  /** Letters a standard PDF font has; anything else becomes "?" in the picture only */
  const plain = t => String(t).replace(/[’′]/g, "'").replace(/[“”″]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7e]/g, '?').replace(/([\\()])/g, '\\$1');

  /* ---------- writing ---------- */
  /**
   * sheets: [{ index, page, marks: [{ m, color, text, item, per }], legend: { at, rows: [{ color, text }] } | null }]
   *   index: page number from 0; text: the measurement or words; item: the takeoff line; per: feet in one inch of paper
   * Returns the copy.
   */
  async function write(source, sheets, author) {
    const { L, doc, bytes } = await load(source, true), { PDFName: N, PDFHexString: H, PDFArray } = L, cx = doc.context, snap = doc.takeSnapshot();
    const font = cx.register(cx.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica-Bold', Encoding: 'WinAnsiEncoding' })), stamp = L.PDFString.fromDate(new Date()), pages = doc.getPages();
    for (const s of sheets) {
      const page = pages[s.index], g = s.page, k = 1 / (g.unit || 1), node = page.node; snap.markRefForSave(page.ref);
      const z = Math.max(g.w, g.h) / 3600, pt = v => v * z * 0.72 * k;        // the screen's line widths, in points
      const gone = new Set(s.marks.map(x => x.m.pdf_ref).filter(Boolean)), names = new Set(s.marks.flatMap(x => ['beamer-' + x.m.id, x.m.pdf_nm]).filter(Boolean)), have = node.Annots();
      const list = cx.obj([]); if (have) for (let i = 0; i < have.size(); i++) { const d = have.lookup(i), nm = d instanceof L.PDFDict && d.lookup(N.of('NM')), id = nm && nm.decodeText ? nm.decodeText() : ''; if (!gone.has(String(have.get(i))) && !/^beamer-legend/.test(id) && !names.has(id)) list.push(have.get(i)); }      // one written earlier is replaced, not doubled
      const add = (type, points, o, draw, fields) => {
        const xs = points.map(p => p[0]), ys = points.map(p => p[1]), pad = o.pad || pt(12), box = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad].map(n2), al = o.fill || 0;
        const ap = cx.register(cx.flateStream(draw, { Type: 'XObject', Subtype: 'Form', BBox: box, Resources: { Font: { F: font }, ExtGState: { A: { ca: al || 1 }, S: { ca: 1 } } } }));
        const d = cx.obj({ Type: 'Annot', Subtype: type, Rect: box, F: 4, C: o.rgb, Border: [0, 0, n2(o.line || pt(6))], BS: { W: n2(o.line || pt(6)) }, P: page.ref, AP: { N: ap }, ...fields });
        if (al) { d.set(N.of('IC'), cx.obj(o.rgb)); d.set(N.of('FillOpacity'), cx.obj(al)); }
        d.set(N.of('NM'), H.fromText(o.id)); d.set(N.of('T'), H.fromText(o.by || author || '')); d.set(N.of('M'), stamp); d.set(N.of('CreationDate'), stamp); d.set(N.of('Subj'), H.fromText(o.subject)); d.set(N.of('Contents'), H.fromText(o.words || ''));
        if (o.data) d.set(N.of('BeamerData'), H.fromText(JSON.stringify({ ...o.data, rect: box })));
        list.push(cx.register(d));
      };
      const turn = g.rotate || 0, cos = [1, 0, -1, 0][turn / 90], sin = [0, 1, 0, -1][turn / 90];
      const words = (t, [x, y], size, c, mid) => { t = plain(t); const w = t.replace(/\\(.)/g, '$1').length * size * 0.56, sx = mid ? x - w / 2 * cos : x, sy = mid ? y - w / 2 * sin : y; return `/S gs ${c.join(' ')} rg BT /F ${n2(size)} Tf ${cos} ${sin} ${-sin} ${cos} ${n2(sx)} ${n2(sy)} Tm (${t}) Tj ET\n`; };
      for (const { m, color, text, item, per } of s.marks) {
        const c = rgb(color), p = m.geometry_json.points.map(q => toPdf(g, q)), type = m.markup_type, set = `${c.join(' ')} RG ${c.join(' ')} rg `, line = pt(6);
        const path = (q, shut) => q.map((v, i) => `${n2(v[0])} ${n2(v[1])} ${i ? 'l' : 'm'} `).join('') + (shut ? 'h ' : ''), mid = q => [q.reduce((n, v) => n + v[0], 0) / q.length, q.reduce((n, v) => n + v[1], 0) / q.length];
        const [a, b] = m.geometry_json.points, corners = b && [a, [b[0], a[1]], b, [a[0], b[1]]].map(q => toPdf(g, q)), size = pt(38);
        const o = { id: 'beamer-' + m.id, by: m.created_by, rgb: c, line, words: text || m.label || '', data: { v: 1, type, label: m.label || '', depth: m.depth || 0, layer: m.layer_id || '', mark: item ? item.mark_tag : '', color: m.color || '', subject: m.subject || '', points: m.geometry_json.points } };
        const flat = q => q.flat().map(n2), measure = per ? { Measure: { Type: 'Measure', Subtype: 'RL', R: L.PDFString.of(`1 in = ${n2(per)} ft`), X: [{ U: L.PDFString.of('ft'), C: per / 72, D: 100, F: 'D' }], D: [{ U: L.PDFString.of('ft'), C: 1, D: 100, F: 'D' }], A: [{ U: L.PDFString.of('sf'), C: 1, D: 100, F: 'D' }] } } : {};
        const outline = (q, fill, name, more, tag) => add('Polygon', q, { ...o, fill, pad: Math.max(pt(20), tag ? String(tag).length * size * 0.3 : 0), subject: name }, `${set}${n2(line)} w 1 j ${fill ? `/A gs ${path(q, 1)}f /S gs ` : ''}${path(q, 1)}S\n${tag ? words(tag, mid(q), size, c, true) : ''}`, { Vertices: flat(q), ...more });
        if (type === 'count') { const box = corners || [[-30, -30], [30, -30], [30, 30], [-30, 30]].map(([x, y]) => [p[0][0] + pt(x), p[0][1] + pt(y)]); outline(box, 0.24, item ? subjectOf(item) : m.label || 'Count', {}, m.label); }
        else if (type === 'area') outline(corners, 0.18, m.subject || 'Area Measurement', { IT: 'PolygonDimension', ...measure }, text);
        else if (['polygon', 'volume', 'perimeter'].includes(type)) outline(p, type === 'perimeter' ? 0.05 : 0.18, m.subject || { polygon: 'Area Measurement', volume: 'Volume Measurement', perimeter: 'Perimeter Measurement' }[type], { IT: 'PolygonDimension', ...measure }, text);
        else if (type === 'cloud') add('Polygon', corners, { ...o, pad: pt(45), subject: m.subject || 'Cloud' }, `${set}${n2(line)} w ${scallops(corners, pt(60))}S\n${m.label ? words(m.label, mid(corners), size, c, true) : ''}`, { Vertices: flat(corners), IT: 'PolygonCloud', BE: { S: 'C', I: 2 } });
        else if (type === 'length') add('Line', p, { ...o, pad: Math.max(pt(60), String(text).length * size * 0.3), subject: m.subject || 'Length Measurement' }, `${set}${n2(line)} w ${path(p)}S\n${text ? words(text, mid(p).map((v, i) => v + [-sin, cos][i] * pt(16)), size, c, true) : ''}`, { L: flat(p), IT: 'LineDimension', LE: ['Butt', 'Butt'], ...measure });
        else if (type === 'polylength' || type === 'angle') add('PolyLine', p, { ...o, pad: Math.max(pt(60), String(text).length * size * 0.6), subject: m.subject || (type === 'angle' ? 'Angle Measurement' : 'Polylength Measurement') }, `${set}${n2(line)} w 1 j ${path(p)}S\n${text ? words(text, p[Math.floor(p.length / 2)].map((v, i) => v + [-sin, cos][i] * pt(18)), size, c, true) : ''}`, { Vertices: flat(p), ...(type === 'angle' ? {} : { IT: 'PolyLineDimension', ...measure }) });
        else if (type === 'pen') add('Ink', p, { ...o, subject: m.subject || 'Pen' }, `${set}${n2(line)} w 1 J 1 j ${path(p)}S\n`, { InkList: [flat(p)] });
        else if (type === 'arrow') add('Line', p, { ...o, pad: pt(45), subject: m.subject || 'Arrow' }, `${set}${n2(line)} w ${path(p)}S ${arrow(p[0], p[1], pt(38))}f\n`, { L: flat(p), LE: ['None', 'ClosedArrow'], IC: c });
        else if (type === 'text' || type === 'callout') {
          const t = m.label || '', at = type === 'callout' ? p[1] : p[0], w = Math.max(size, plain(t).length * size * 0.6), low = type === 'callout' ? [-w / 2 - size * 0.3, -size * 0.75] : [-size * 0.1, -size * 0.3], hi = [low[0] + w + size * 0.6, low[1] + size * 1.5];
          const spin = ([x, y]) => [at[0] + x * cos - y * sin, at[1] + x * sin + y * cos], frame = [low, [hi[0], low[1]], hi, [low[0], hi[1]]].map(spin), all = type === 'callout' ? [...frame, p[0]] : frame, da = L.PDFString.of(`${c.join(' ')} rg /Helv ${n2(size)} Tf`);
          const fx = frame.map(q => q[0]), fy = frame.map(q => q[1]), ax = all.map(q => q[0]), ay = all.map(q => q[1]), pad = pt(20), RD = [Math.min(...fx) - Math.min(...ax) + pad, Math.min(...fy) - Math.min(...ay) + pad, Math.max(...ax) - Math.max(...fx) + pad, Math.max(...ay) - Math.max(...fy) + pad].map(n2);
          add('FreeText', all, { ...o, words: t, pad, line: type === 'callout' ? line * 0.8 : 0.01, subject: m.subject || (type === 'callout' ? 'Callout' : 'Text Box') }, `${type === 'callout' ? `${set}${n2(line * 0.8)} w ${path([at, p[0]])}S ${arrow(at, p[0], pt(38))}f 1 1 1 rg ${path(frame, 1)}B\n` : ''}${words(t, spin([low[0] + size * 0.3, low[1] + size * 0.4]), size, c)}`, { DA: da, Q: 0, Rotate: turn, RD, ...(type === 'callout' ? { IT: 'FreeTextCallout', CL: flat([p[0], at]), LE: 'ClosedArrow' } : {}) });
        }
      }
      if (s.legend && s.legend.rows.length) {
        const at = toPdf(g, s.legend.at), size = pt(26), rows = s.legend.rows, w = Math.max(pt(560), ...rows.map(r => r.text.length * size * 0.56 + pt(70))), h = pt(62 + rows.length * 40), spin = ([x, y]) => [at[0] + x * cos + y * sin, at[1] + x * sin - y * cos], frame = [[0, 0], [w, 0], [w, h], [0, h]].map(spin), ink = [0.11, 0.15, 0.16];
        add('FreeText', frame, { id: 'beamer-legend-' + s.index, rgb: [1, 0.953, 0.627], line: pt(2.5), pad: pt(3), subject: 'Legend', words: ['Legend', ...rows.map(r => r.text)].join('\n'), data: { v: 1, type: 'legend' } },
          `1 0.953 0.627 rg 0.11 0.15 0.16 RG ${n2(pt(2.5))} w ${frame.map((q, i) => `${n2(q[0])} ${n2(q[1])} ${i ? 'l' : 'm'}`).join(' ')} h B\n${words('Legend', spin([pt(22), pt(42)]), size, ink)}${rows.map((r, i) => `${rgb(r.color).join(' ')} rg ${[[22, 63], [44, 63], [44, 85], [22, 85]].map(([x, y], j) => { const q = spin([pt(x), pt(y + i * 40)]); return `${n2(q[0])} ${n2(q[1])} ${j ? 'l' : 'm'}`; }).join(' ')} h f\n${words(r.text, spin([pt(58), pt(83 + i * 40)]), size, ink)}`).join('')}`,
          { DA: L.PDFString.of(`0.11 0.15 0.16 rg /Helv ${n2(size)} Tf`), Rotate: turn });
      }
      node.set(N.of('Annots'), list);
    }
    return new Blob([bytes, await doc.saveIncremental(snap)], { type: 'application/pdf' });
  }
  /** A cloud's edge: half circles along each side, bulging outward */
  function scallops(q, step) {
    const cx = (q[0][0] + q[2][0]) / 2, cy = (q[0][1] + q[2][1]) / 2; let out = `${n2(q[0][0])} ${n2(q[0][1])} m `;
    q.forEach((a, i) => {
      const b = q[(i + 1) % 4], n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)), d = [(b[0] - a[0]) / n, (b[1] - a[1]) / n];
      let o = [d[1], -d[0]]; if (o[0] * ((a[0] + b[0]) / 2 - cx) + o[1] * ((a[1] + b[1]) / 2 - cy) < 0) o = [-o[0], -o[1]];
      for (let k = 0; k < n; k++) { const s = [a[0] + d[0] * k, a[1] + d[1] * k], e = [s[0] + d[0], s[1] + d[1]], h = 2 / 3; out += [s[0] + o[0] * h, s[1] + o[1] * h, e[0] + o[0] * h, e[1] + o[1] * h, e[0], e[1]].map(n2).join(' ') + ' c '; }
    });
    return out;
  }
  const arrow = (from, to, r) => { const a = Math.atan2(to[1] - from[1], to[0] - from[0]), q = d => [to[0] - r * Math.cos(a + d), to[1] - r * Math.sin(a + d)]; return [to, q(-0.42), q(0.42)].map((v, i) => `${n2(v[0])} ${n2(v[1])} ${i ? 'l' : 'm'} `).join('') + 'h '; };

  /* ---------- reading ---------- */
  /**
   * Returns { marks: [{ page, type, points, label, color, by, subject, opening, depth, layer, id, ref }], left: { kind: how many } }
   * id is set when the markup came from BEAMER. opening is { mark, width, height } when the subject names one.
   */
  /** The visible part of a page and how it is turned, worked out the way the viewer does it */
  function geometryOf(L, pg) {
    const box = b => [Math.min(b.x, b.x + b.width), Math.min(b.y, b.y + b.height), Math.max(b.x, b.x + b.width), Math.max(b.y, b.y + b.height)], m = box(pg.getMediaBox()), c = box(pg.getCropBox());
    const both = [Math.max(m[0], c[0]), Math.max(m[1], c[1]), Math.min(m[2], c[2]), Math.min(m[3], c[3])];
    return { box: both[2] > both[0] && both[3] > both[1] ? both : m, rotate: ((pg.getRotation().angle % 360) + 360) % 360 };
  }
  async function read(source) {
    const { L, doc } = await load(source, false), { PDFName: N, PDFArray, PDFDict, PDFNumber } = L, marks = [], left = {}, skip = k => { left[k] = (left[k] || 0) + 1; };
    const all = doc.getPages();
    all.forEach((pg, i) => {
      const list = pg.node.Annots(); if (!list) return; const g = geometryOf(L, pg);
      for (let j = 0; j < list.size(); j++) {
        const ref = list.get(j), d = list.lookup(j); if (!(d instanceof PDFDict)) continue;
        const get = k => d.lookup(N.of(k)), str = k => { const v = get(k); return v && v.decodeText ? v.decodeText() : ''; }, name = k => { const v = get(k); return v instanceof N ? v.decodeText() : ''; };
        const nums = v => { const o = []; if (v instanceof PDFArray) for (let q = 0; q < v.size(); q++) { const x = v.lookup(q); if (x instanceof PDFNumber) o.push(x.asNumber()); } return o; }, pairs = l => { const o = []; for (let q = 0; q + 1 < l.length; q += 2) o.push(toPage(g, [l[q], l[q + 1]])); return o; };
        const kind = name('Subtype'); if (['Popup', 'Link', 'Widget', 'PrinterMark', 'TrapNet', 'Watermark'].includes(kind) || get('IRT') || (get('F') instanceof PDFNumber && get('F').asNumber() & 2)) continue;
        const col = nums(get('C')), hex = c => '#' + c.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join(''), it = name('IT'), subject = str('Subj'), words = str('Contents');
        let own = null; try { own = JSON.parse(str('BeamerData') || 'null'); } catch (e) { /* not ours */ }
        if ((own && own.type === 'legend') || /^beamer-legend/.test(str('NM'))) continue;
        const color = col.length === 3 ? hex(col) : col.length === 1 ? hex([col[0], col[0], col[0]]) : '', opening = readSubject(subject), R = nums(get('Rect')), out = { page: i + 1, color, by: str('T'), subject, opening, label: '', depth: 0, layer: '', ref: String(ref), nm: str('NM'), id: (/^beamer-(\w+)$/.exec(str('NM')) || [])[1] || '' };
        const span = p => { const x = p.map(q => q[0]), y = p.map(q => q[1]); return [[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]]; }, isBox = p => { const [a, b] = span(p), e = 1e-4; return p.length === 4 && p.every(q => (Math.abs(q[0] - a[0]) < e || Math.abs(q[0] - b[0]) < e) && (Math.abs(q[1] - a[1]) < e || Math.abs(q[1] - b[1]) < e)); };
        const v = pairs(nums(get('Vertices'))), box = R.length === 4 ? span(pairs(R)) : null, inner = () => { const rd = nums(get('RD')); return R.length === 4 ? span(pairs(rd.length === 4 ? [R[0] + rd[0], R[1] + rd[1], R[2] - rd[2], R[3] - rd[3]] : R)) : null; };
        if (kind === 'Polygon' && v.length > 2) { const cloud = it === 'PolygonCloud' || !!get('BE'); Object.assign(out, opening ? { type: 'count', points: span(v), label: opening.mark } : cloud ? { type: 'cloud', points: span(v), label: words } : isBox(v) ? { type: 'area', points: span(v) } : { type: 'polygon', points: v }); }
        else if (kind === 'Square' && box) Object.assign(out, opening ? { type: 'count', points: inner(), label: opening.mark } : get('BE') ? { type: 'cloud', points: inner(), label: words } : { type: 'area', points: inner() });
        else if (kind === 'Circle' && box && opening) Object.assign(out, { type: 'count', points: inner(), label: opening.mark });
        else if (kind === 'PolyLine' && v.length > 1) Object.assign(out, { type: 'polylength', points: v });
        else if (kind === 'Line') { const p = pairs(nums(get('L'))), e = get('LE'), ends = e instanceof PDFArray ? [0, 1].map(q => { const x = e.size() > q && e.lookup(q); return x instanceof N && /Arrow/.test(x.decodeText()); }) : []; if (p.length !== 2) { skip('Line'); continue; } const isArrow = it !== 'LineDimension' && ends[0] !== ends[1]; Object.assign(out, { type: isArrow ? 'arrow' : 'length', points: isArrow && ends[0] ? [p[1], p[0]] : p }); }
        else if (kind === 'Ink') { const l = get('InkList'), all = []; if (l instanceof PDFArray) for (let q = 0; q < l.size(); q++) { const p = pairs(nums(l.lookup(q))); if (p.length > 1) all.push(p); } if (!all.length) { skip('Ink'); continue; } all.slice(1).forEach(points => marks.push({ ...out, type: 'pen', points, id: '' })); Object.assign(out, { type: 'pen', points: all[0] }); }
        else if (kind === 'FreeText' && box) { const b = inner(), cl = pairs(nums(get('CL'))), c = [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2]; Object.assign(out, cl.length ? { type: 'callout', points: [cl[0], c], label: words } : { type: 'text', points: [[b[0][0], b[1][1] - (b[1][1] - b[0][1]) * 0.2]], label: words }); }
        else { skip(kind || 'Other'); continue; }
        if (own && out.id && own.v === 1) {      // from BEAMER: what a PDF cannot say comes from here; a shape nobody moved keeps its exact position
          const was = own.points, now = out.points, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), e = 2e-5, corner = ['count', 'area', 'cloud'].includes(own.type) && was.length === 2;
          const still = own.type === 'count' && was.length === 1 ? far(was[0], [(now[0][0] + now[1][0]) / 2, (now[0][1] + now[1][1]) / 2]) < e : own.type === 'text' ? own.rect && R.every((x, n) => Math.abs(x - own.rect[n]) < 0.05) : corner ? now.length === 2 && span(was).every((q, n) => far(q, now[n]) < e) : was.length === now.length && was.every((q, n) => far(q, now[n]) < (own.type === 'callout' && n ? 2e-3 : e));
          Object.assign(out, { type: own.type, depth: own.depth || 0, layer: own.layer, subject: own.subject, color: own.color, mark: own.mark, points: still ? was : out.points, moved: !still });
          if (own.type === 'count' && was.length === 1 && !still) out.points = [[(now[0][0] + now[1][0]) / 2, (now[0][1] + now[1][1]) / 2]];
          if (!['text', 'callout', 'cloud'].includes(own.type)) out.label = opening ? opening.mark : own.label;
        }
        marks.push(out);
      }
    });
    return { marks, left, pages: all.length };
  }

  return { write, read, readSubject, subjectOf, toPdf, toPage, LIMIT };
})();
