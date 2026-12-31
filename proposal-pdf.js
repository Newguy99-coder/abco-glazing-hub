// ABCO Hub: draws a customer proposal in ABCO's estimate layout. One layout is worked out once and then drawn twice, as the preview on the page (SVG)
// and as the PDF (pdf-lib, already part of the site as beamer-pdflib.js), so both always look the same.
// The company's own wording and logo are not in this file. They come from the script, after sign-in.
window.ABCO_PROPOSAL_PDF = (() => {
  const H = 792, INK = [.224, .228, .239], BLUE = [0, .467, .773], BAND = [.922, .957, .98], LINE = [.89, .898, .91], MARK = [.945, .945, .945], BLACK = [0, 0, 0], END = 784, TOP = 24;
  let lib = null;
  /** The PDF library is big, so it is only fetched when a proposal is opened. */
  const load = () => lib || (lib = new Promise((ok, no) => { if (window.PDFLib) return ok(window.PDFLib); const s = document.createElement('script'); s.src = 'beamer-pdflib.js'; s.onload = () => (window.PDFLib ? ok(window.PDFLib) : no(new Error('The PDF tool did not load'))); s.onerror = () => { lib = null; no(new Error('The PDF tool did not load. Check the connection and try again.')); }; document.head.append(s); }));
  const clean = s => String(s === undefined || s === null ? '' : s).replace(/[\t\u00a0\u2000-\u200a\u202f]/g, ' ').replace(/[″‟]/g, '”').replace(/′/g, '’').replace(/[‐‑−]/g, '-').replace(/ﬀ/g, 'ff').replace(/ﬁ/g, 'fi').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/⅛/g, '1/8').replace(/⅜/g, '3/8').replace(/⅝/g, '5/8').replace(/⅞/g, '7/8').replace(/[^\x20-\x7e\u00a1-\u00ff‘’“”–—•…€™]/g, '');
  let rulers = null;
  async function ruler() { if (rulers) return rulers; const L = await load(), doc = await L.PDFDocument.create(), R = await doc.embedFont('Helvetica'), B = await doc.embedFont('Helvetica-Bold'); return (rulers = (t, size, bold) => (bold ? B : R).widthOfTextAtSize(t, size)); }

  /** d: { office: [], email, phone, billTo: [], date, job: [], sections: [{ name, amount, openings: [[lines]], specs: [[lines]] }], included, notIncluded, alternates, note: [], total, pay: [], parties: { title, text: [] } } */
  function layout(d, terms, wide) {
    const pages = []; let p, y;
    const page = () => { p = []; pages.push(p); }, box = (x, top, x1, bottom, color) => p.push({ k: 'box', x, y: top, w: x1 - x, h: bottom - top, color });
    const at = (s, x, top, size, o = {}) => { const t = clean(s), w = wide(t, size, o.bold); if (o.right) x -= w; if (o.mark) p.push({ k: 'box', x: x - .3, y: top - size * .2, w: (o.to || x + w) - x + .6, h: size * 1.28, color: o.shade || MARK }); if (t) p.push({ k: 'text', t, x, y: top + size * .8, w, size, bold: !!o.bold, color: o.color || INK }); return x + w; };
    const wrap = (s, w, size) => { const out = []; let l = ''; clean(s).split(' ').forEach(k => { while (wide(k, size) > w) { let n = k.length - 1; while (n > 1 && wide(k.slice(0, n), size) > w) n--; if (l) { out.push(l); l = ''; } out.push(k.slice(0, n)); k = k.slice(n); } const n = l ? l + ' ' + k : k; if (l && wide(n, size) > w) { out.push(l); l = k; } else l = n; }); out.push(l); return out; };
    page();
    at('ESTIMATE', 32.2, 32.2, 12, { bold: true, color: BLUE }); at('ABCO GLAZING LLC', 32.2, 46.9, 7.5, { bold: true }); d.office.forEach((s, i) => at(s, 32.2, 58.4 + i * 11.6, 7.5)); at(d.email, 174.4, 46.6, 7.5); at(d.phone, 174.4, 57.8, 7.5); p.push({ k: 'logo', x: 477, y: 22.5, w: 90, h: 90 });
    // The blue band grows with a long customer or job address, and everything under it moves down with it.
    const bill = d.billTo.flatMap(s => wrap(s, 340, 9)), job = d.job.flatMap(s => wrap(s, 340, 9)), a = Math.max(0, bill.length - 4) * 13.5, b = a + Math.max(0, job.length - 3) * 15.2;
    box(0, 127.5, 612, 292.5 + b, BAND); at('Bill to', 32.3, 142, 7.5, { bold: true }); bill.forEach((s, i) => at(s, 32.3, 153.3 + i * 13.5, 9));
    for (let x = 32.3; x < 575; x += 3.757) box(x, 213 + a, x + 2.25, 213.75 + a, [.831, .843, .863]);
    at('Estimate details', 32.2, 237.4 + a, 9, { bold: true }); at('Estimate date: ' + d.date, 32.2, 252.4 + a, 9); job.forEach((s, i) => at(s, 214.7, 238 + a + i * 15.2, 9));
    at('Furnish & Install:', 45.7, 315.4 + b, 9, { mark: true, to: 566.4, color: BLACK }); at('Amount', 566.2, 315.4 + b, 9, { right: true, color: BLACK }); box(45, 334.5 + b, 567, 335.25 + b, LINE);
    // The body flows: a line is 12 points, a rule sits 17.6 under the last line and the next text 10.1 under the rule. Nothing has a fixed place.
    y = 344.1 + b; const S = 8, W = 372, room = n => { if (y > TOP && y + n > END) { page(); y = TOP; } }, gap = () => { if (y > TOP) y += 12; }, line = (s, o) => { room(8); const e = at(s, 45, y, S, o); y += 12; return e; }, tall = l => l.reduce((n, s) => n + wrap(s, W, S).length, 0) * 12 - 4;
    const rule = () => { if (y === TOP) return; y += 5.6; if (y < 787) box(45, y, 567, y + .75, LINE); y += 10.1; };
    /** A short block is never cut in two. A block longer than most of a page runs on. */
    const block = l => { const h = tall(l); room(h > 400 ? 44 : h); l.flatMap(s => wrap(s, W, S)).forEach(s => line(s)); }, blocks = l => l.forEach((x, i) => { if (i) gap(); block(x); }), first = l => (l.length ? Math.min(tall(l[0]), 400) + 24 : 8);
    d.sections.forEach(s => {
      room(first(s.openings)); const top = y; line(s.name, { mark: true }); if (s.amount) at(s.amount, 567, top, S, { right: true });
      if (s.openings.length) { gap(); blocks(s.openings); } rule();
      if (s.specs.length) { room(first(s.specs)); line('SPECS:', { mark: true }); gap(); blocks(s.specs); rule(); }
    });
    const parts = [['INCLUDED:', d.included], ['NOT INCLUDED:', d.notIncluded], ['ADD / ALTERNATE:', d.alternates]].filter(x => x[1].length);
    parts.forEach((x, i) => { if (i) gap(); const h = tall(x[1]) + 24; room(h > 400 ? 60 : h); line(x[0], { mark: true }); gap(); x[1].forEach(s => { room(tall([s])); wrap(s, W, S).forEach(l => line(l)); }); }); if (parts.length) rule();
    if (d.note.length) { room(tall(['Note: ' + d.note[0], ...d.note.slice(1)])); box(44.7, y - 1.6, 45.3 + wide('Note:', S), y + 8.6, MARK); ['Note: ' + d.note[0], ...d.note.slice(1)].flatMap(s => wrap(s, W, S)).forEach(s => line(s)); rule(); }
    // The total, the payment terms and the accepted line stay together.
    room(140); y += 1.4; at('Total', 371.8, y, S, { bold: true }); at(d.total, 567, y - 1, 12, { bold: true, right: true }); y += 15; at('PAYMENT TERMS:', 45, y, S); d.pay.forEach((s, i) => at(s, 45, y + 9.75 * (i + 1), S)); y += 92.4;
    box(45.4, y, 568, y + .75, LINE); at('Accepted date', 45, y + 14, S, { bold: true }); at('Accepted by', 231.6, y + 14, S, { bold: true });
    // The standard pages, line for line, and the signature lines on the last one.
    terms.forEach(t => { page(); t.forEach(l => at(l[1], 21.8, l[0] - .4, 9.85, /^STOREFRONT INSTALLATION$/.test(l[1]) ? { mark: true, shade: [.898, .898, .898], color: BLACK } : { color: BLACK })); });
    // The contract section follows the last standard line, and the signature lines follow the section. When it is long, they go to the next page together.
    let low = (terms.length ? terms[terms.length - 1].slice(-1)[0][0] : TOP) + 10; const Q = 9.85, G = 15.5;
    if (d.parties) {
      y = low + 23.4; const w = d.parties.text.map(s => wrap(s, 541, Q)), need = 25 + w.reduce((n, l) => n + l.length * G + 1.1, 0); if (y + need > END) { page(); y = TOP + 15; }
      const names = (d.parties.blanks || []).slice(); at(d.parties.title, 22.2, y - .4, Q, { bold: true, color: BLACK }); y += 25; w.forEach(l => { l.forEach(s => { if (y + 10 > END) { page(); y = TOP + 15; } at(s, 22.2, y - .4, Q, { color: BLACK });
        // a small word under each empty line says what goes there
        for (const m of s.matchAll(/_{6,}/g)) { const n = names.shift(), x = 22.2 + wide(s.slice(0, m.index), Q); if (n) at(n, x + (wide(m[0], Q) - wide(n, 5.2)) / 2, y + 9.6, 5.2); } y += G; }); y += 1.1; }); low = y - 5;
    }
    let sign = d.parties ? Math.max(low + 60, 648) : low + 70.6; if (sign + 63 > END + 8) { if (low + 45 + 63 <= END + 8) sign = END + 8 - 63; else { page(); sign = TOP + 60; } }
    [['Signature', sign], ['Counter Signature', sign + 48.3]].forEach(s => { box(74.8, s[1], 297, s[1] + .7, BLACK); box(313.8, s[1], 541.5, s[1] + .7, BLACK); at(s[0], 74.8, s[1] + 2.9, 10.6, { color: BLACK }); at('Print Name & Date', 312.3, s[1] + 2.9, 10.6, { color: BLACK }); });
    return pages;
  }
  const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0)), n2 = v => Math.round(v * 100) / 100, hex = c => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''), esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return {
    warm: () => { load().catch(() => { /* asked again when it is needed */ }); },
    pages: async (d, terms) => layout(d, terms, await ruler()),
    svg: (page, logo) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 612 ${H}" role="img" font-family="Helvetica, Arial, sans-serif"><rect width="612" height="${H}" fill="#fff"/>${page.map(o => (o.k === 'box' ? `<rect x="${n2(o.x)}" y="${n2(o.y)}" width="${n2(o.w)}" height="${n2(o.h)}" fill="${hex(o.color)}"/>` : o.k === 'logo' ? `<image x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" href="data:image/jpeg;base64,${logo}"/>` : `<text x="${n2(o.x)}" y="${n2(o.y)}" font-size="${o.size}" ${o.bold ? 'font-weight="700"' : ''} fill="${hex(o.color)}" textLength="${n2(o.w)}" lengthAdjust="spacingAndGlyphs" xml:space="preserve">${esc(o.t)}</text>`)).join('')}</svg>`,
    pdf: async (d, terms, logo, title) => {
      const L = await load(), doc = await L.PDFDocument.create(), R = await doc.embedFont('Helvetica'), B = await doc.embedFont('Helvetica-Bold'), img = await doc.embedJpg(bytes(logo)); doc.setTitle(title || 'Proposal'); doc.setAuthor('ABCO GLAZING LLC');
      layout(d, terms, await ruler()).forEach(ops => { const p = doc.addPage([612, H]); ops.forEach(o => { const color = o.color && L.rgb(...o.color); if (o.k === 'box') p.drawRectangle({ x: o.x, y: H - o.y - o.h, width: o.w, height: o.h, color }); else if (o.k === 'logo') p.drawImage(img, { x: o.x, y: H - o.y - o.h, width: o.w, height: o.h }); else p.drawText(o.t, { x: o.x, y: H - o.y, size: o.size, font: o.bold ? B : R, color }); }); });
      return doc.saveAsBase64();
    },
  };
})();
