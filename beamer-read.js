// BEAMER — reading the text that is in a PDF: word search across a drawing set, and sheet names from title blocks.
// Works in the browser only. Nothing is sent anywhere and no AI is used. Scanned pages are pictures and have no text to read.
window.BeamerRead = (() => {
  const UNIT = 100 / 72, kept = new Map();      // "file id|page" → { lines }, for as long as this page is open
  const tidy = s => String(s).normalize('NFKC').replace(/[’′]/g, "'").replace(/[“”″]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ');
  const fold = s => tidy(s).toLowerCase();

  /** The text of one page as lines: { t, box: [left, top, right, bottom] as 0-1 of the shown page, h: letter height as 0-1 of the page's height, up: runs sideways } */
  async function page(doc, n) {
    const key = doc.id + '|' + n; if (kept.has(key)) return kept.get(key);
    let got, p; for (let go = 0; ; go++) { try { p = await doc.page(n); got = await p.getTextContent(); break; } catch (e) { if (go || doc.error) throw doc.error || e; } }      // the file may have been put to sleep meanwhile
    const g = await doc.geometry(n), v = p.getViewport({ scale: 1 }), at = (x, y) => { const q = v.convertToViewportPoint(x, y); return [q[0] * UNIT, q[1] * UNIT]; }, lines = []; let cur = null;
    for (const i of got.items) {
      if (i.str && i.str.trim()) {
        const [a, b, c, d, e, f] = i.transform, l = Math.hypot(a, b) || 1, k = Math.hypot(c, d) || 1, w = i.width, h = i.height || k, q = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => at(e + a / l * x + c / k * y, f + b / l * x + d / k * y));
        const box = [Math.min(...q.map(z => z[0])), Math.min(...q.map(z => z[1])), Math.max(...q.map(z => z[0])), Math.max(...q.map(z => z[1]))], o = q[0], r = q[1], far = Math.hypot(r[0] - o[0], r[1] - o[1]) || 1, dir = [(r[0] - o[0]) / far, (r[1] - o[1]) / far], tall = Math.hypot(q[2][0] - o[0], q[2][1] - o[1]);
        const along = cur && (o[0] - cur.end[0]) * cur.dir[0] + (o[1] - cur.end[1]) * cur.dir[1], off = cur && Math.abs((o[0] - cur.end[0]) * cur.dir[1] - (o[1] - cur.end[1]) * cur.dir[0]);
        if (cur && !cur.done && dir[0] * cur.dir[0] + dir[1] * cur.dir[1] > 0.99 && off < cur.tall * 0.5 && along > -cur.tall && along < cur.tall * 1.6) {      // the same line goes on
          cur.t += (along > cur.tall * 0.18 && !/\s$/.test(cur.t) ? ' ' : '') + i.str; cur.end = r; cur.tall = Math.max(cur.tall, tall); cur.b = [Math.min(cur.b[0], box[0]), Math.min(cur.b[1], box[1]), Math.max(cur.b[2], box[2]), Math.max(cur.b[3], box[3])];
        } else lines.push(cur = { t: i.str, b: box, end: r, dir, tall });
      } else if (i.str && cur) cur.t += ' ';
      if (i.hasEOL && cur) cur.done = true;
    }
    const out = { lines: lines.map(x => ({ t: tidy(x.t).trim(), box: [x.b[0] / g.w, x.b[1] / g.h, x.b[2] / g.w, x.b[3] / g.h], h: x.tall / g.h, up: Math.abs(x.dir[1]) > 0.7 })) };
    kept.set(key, out); return out;
  }

  /** Where the words are on one page, best first. The exact phrase wins, also when it runs over a line end; without it, lines near each other that have every word. */
  function find(lines, query, most = 20) {
    const q = fold(query).trim(), words = [...new Set(q.split(' '))]; if (!q) return [];
    const low = lines.map(l => fold(l.t)), join = (i, j) => ({ box: lines.slice(i, j + 1).reduce((b, l) => [Math.min(b[0], l.box[0]), Math.min(b[1], l.box[1]), Math.max(b[2], l.box[2]), Math.max(b[3], l.box[3])], [1, 1, 0, 0]), text: lines.slice(i, j + 1).map(l => l.t).join(' ') });
    const close = (i, j) => Math.abs(lines[i].box[0] - lines[j].box[0]) < 0.08 && Math.abs(lines[i].box[1] - lines[j].box[1]) < 0.05;
    const hits = []; low.forEach((t, i) => { if (t.includes(q)) hits.push({ ...join(i, i), exact: true }); else if (i + 1 < low.length && !low[i + 1].includes(q) && close(i, i + 1) && (t + ' ' + low[i + 1]).includes(q)) hits.push({ ...join(i, i + 1), exact: true }); });
    if (!hits.length && words.length > 1) low.forEach((t, i) => { if (!words.some(w => t.includes(w))) return; let j = i, all = t; while (j + 1 < low.length && j < i + 3 && !words.every(w => all.includes(w)) && close(i, j + 1)) all += ' ' + low[++j]; if (words.every(w => all.includes(w))) hits.push({ ...join(i, j), exact: false }); });
    return hits.slice(0, most);
  }

  /**
   * Sheet number and title from each page's title block. pages: [{ n, lines }] → { n: { number, title } }.
   * The number is the largest text shaped like one along the right or bottom edge. Text repeated on most sheets (company, project, address) is never a title.
   */
  const NUMBER = /^([A-Z]{1,3})[- .]?(\d{1,4}(?:[.-]\d{1,3}){0,2}[A-Z]?)$/, LABEL = /^(sheet|drawing|dwg|project|job|scale|date|drawn|checked|approved|rev|revision|revisions|no|number|title|name|issue|issued|client|owner|architect|seal|phase|file|by|as noted|key plan|description)\b[^a-z]*(no|number|title|name|by|date|for|set|size)?[.: #]*$/i;
  function titles(pages) {
    const edge = l => { const x = (l.box[0] + l.box[2]) / 2, y = (l.box[1] + l.box[3]) / 2; return x > 0.8 || y > 0.86; }, seen = new Map(), out = {};
    pages.forEach(p => new Set(p.lines.filter(edge).map(l => fold(l.t))).forEach(t => seen.set(t, (seen.get(t) || 0) + 1)));
    const common = t => pages.length > 3 && seen.get(fold(t)) > pages.length * 0.5;
    pages.forEach(p => {
      const block = p.lines.filter(edge), corner = l => Math.hypot(1 - l.box[2], 1 - l.box[3]);
      const nums = block.filter(l => NUMBER.test(l.t.toUpperCase()) && !/^(REV|NO|PG|FT|IN|PH)/i.test(l.t) && !common(l.t)).sort((a, b) => b.h - a.h || corner(a) - corner(b)); if (!nums.length) return;
      const top = nums.filter(l => l.h > nums[0].h * 0.9).sort((a, b) => corner(a) - corner(b))[0], usual = block.map(l => l.h).sort((a, b) => a - b)[Math.floor(block.length / 2)] || 0; if (nums.length > 1 && top.h < usual * 1.15) return;      // a list of sheets, not a title block
      const m = top.t.toUpperCase().match(NUMBER), words = block.filter(l => l !== top && l.up === top.up && /[a-z]{3}/i.test(l.t) && l.t.length < 70 && !LABEL.test(l.t) && !common(l.t) && !/\d{5}|@|www\.|\d{3}[-. )]+\d{4}/i.test(l.t));
      const label = block.find(l => /^(sheet|drawing|dwg\.?) (title|name)/i.test(l.t)), mid = l => [(l.box[0] + l.box[2]) / 2, (l.box[1] + l.box[3]) / 2], gap = (a, b) => Math.hypot(mid(a)[0] - mid(b)[0], mid(a)[1] - mid(b)[1]);
      const best = label ? words.filter(l => l.box[1] > label.box[1] - 0.005).sort((a, b) => gap(a, label) - gap(b, label))[0] : words.sort((a, b) => b.h / (0.12 + gap(b, top)) - a.h / (0.12 + gap(a, top)))[0];
      let title = ''; if (best) {      // a title can take two or three lines of the same size
        const same = words.filter(l => Math.abs(l.h - best.h) < best.h * 0.12 && (best.up ? Math.abs(mid(l)[1] - mid(best)[1]) : Math.abs(mid(l)[0] - mid(best)[0])) < 0.06).sort((a, b) => best.up ? a.box[0] - b.box[0] : a.box[1] - b.box[1]), i = same.indexOf(best), near = (a, b) => (best.up ? b.box[0] - a.box[2] : b.box[1] - a.box[3]) < best.h * (best.up ? 0.9 : 1.2);
        let a = i, b = i; while (a > 0 && near(same[a - 1], same[a])) a--; while (b < same.length - 1 && near(same[b], same[b + 1])) b++; title = same.slice(a, b + 1).slice(0, 4).map(l => l.t).join(' ');
      }
      out[p.n] = { number: `${m[1]}-${m[2]}`.replace(/--/, '-'), title };
      if (!/[- ]/.test(top.t) ) out[p.n].number = top.t.toUpperCase();
    });
    const twice = {}; Object.values(out).forEach(x => { twice[x.number] = (twice[x.number] || 0) + 1; }); Object.values(out).forEach(x => { x.sure = twice[x.number] === 1; });
    return out;
  }
  return { page, find, titles };
})();
