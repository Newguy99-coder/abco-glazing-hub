// BEAMER — measuring and formulas. Pure arithmetic: no screen, no storage. Points are 0–1 of the page; page sizes are in page units (100 = 1 inch of paper).
window.BeamerMeasure = (() => {
  const CLOSED = ['perimeter', 'polygon', 'volume'], MULTI = ['polylength', 'angle', ...CLOSED];     // drawn click by click
  const SCALED = ['length', 'area', 'polylength', ...CLOSED];                                       // mean nothing without a scale
  const PRECISIONS = [['1', 'Nearest inch'], ['2', '1/2 inch'], ['4', '1/4 inch'], ['8', '1/8 inch'], ['16', '1/16 inch'], ['dec', 'Decimal feet']];

  /** 12.53 → 12'-6", 12'-6 3/8" or 12.53', by the precision chosen for the takeoff */
  function feet(n, precision = '1') {
    if (!isFinite(n)) return '';
    if (precision === 'dec') return n.toFixed(2) + "'";
    const d = +precision || 1, t = Math.round(Math.abs(n) * 12 * d), ft = Math.floor(t / (12 * d)), rest = t - ft * 12 * d, inch = Math.floor(rest / d);
    let a = rest - inch * d, b = d; while (a && a % 2 === 0) { a /= 2; b /= 2; }
    return `${n < 0 && t ? '-' : ''}${ft}'-${inch}${a ? ` ${a}/${b}` : ''}"`;
  }

  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const along = p => p.reduce((n, q, i) => i ? n + dist(p[i - 1], q) : 0, 0);
  const shoelace = p => Math.abs(p.reduce((n, a, i) => { const b = p[(i + 1) % p.length]; return n + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
  /** True when an outline crosses itself: its area would be wrong */
  function crosses(p) {
    const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])), n = p.length;
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const a = p[i], b = p[i + 1], c = p[j], d = p[(j + 1) % n];
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
    }
    return false;
  }

  /** The scale at a point: the smallest scale area around it, or the sheet's own scale */
  function scaleAt(calibrations, sheet_id, [u, v]) {
    const here = calibrations.filter(c => c.sheet_id === sheet_id), size = c => (c.box[2] - c.box[0]) * (c.box[3] - c.box[1]);
    return here.filter(c => c.box && u >= c.box[0] && u <= c.box[2] && v >= c.box[1] && v <= c.box[3]).sort((a, b) => size(a) - size(b))[0] || here.find(c => !c.box) || null;
  }

  /** Everything measurable about a markup: { length, area, perimeter, volume (cubic feet), angle, width, height } in feet, or { problem } */
  function values(m, page, calibrations) {
    const uv = m.geometry_json.points, p = uv.map(q => [q[0] * page.w, q[1] * page.h]), t = m.markup_type;
    if (t === 'angle') {
      if (p.length < 3) return {};
      const a = Math.atan2(p[0][1] - p[1][1], p[0][0] - p[1][0]), b = Math.atan2(p[2][1] - p[1][1], p[2][0] - p[1][0]), d = Math.abs(a - b) * 180 / Math.PI;
      return { angle: d > 180 ? 360 - d : d };
    }
    if (!SCALED.includes(t)) return {};
    const c = scaleAt(calibrations, m.sheet_id, uv[0]);
    if (!uv.every(q => (scaleAt(calibrations, m.sheet_id, q) || {}).id === (c || {}).id)) return { problem: 'Crosses two scales' };
    if (!c) return { problem: 'Set the scale first' };
    const k = c.scale_ratio;
    if (t === 'length' || t === 'polylength') return { length: along(p) * k };
    if (t === 'area') { const width = Math.abs(p[1][0] - p[0][0]) * k, height = Math.abs(p[1][1] - p[0][1]) * k; return { width, height, area: width * height, perimeter: 2 * (width + height) }; }
    if (p.length > 2 && crosses(p)) return { problem: 'The outline crosses itself' };
    const area = shoelace(p) * k * k, perimeter = (along(p) + dist(p[p.length - 1], p[0])) * k;
    return t === 'volume' ? { area, perimeter, volume: area * (m.depth || 0) } : { area, perimeter };
  }

  /* ---------- formulas for custom columns: numbers, [Column names], + - * / ( ), round, roundup, rounddown, min, max. Read by hand, never run as code. ---------- */
  const FUNCS = { round: (x, d = 0) => { const k = 10 ** d; return Math.round((x + Number.EPSILON) * k) / k; }, roundup: (x, d = 0) => { const k = 10 ** d; return Math.ceil(+(x * k).toFixed(9)) / k; }, rounddown: (x, d = 0) => { const k = 10 ** d; return Math.floor(+(x * k).toFixed(9)) / k; }, min: Math.min, max: Math.max };
  function parse(text) {
    const src = String(text).replace(/^\s*=/, ''), tokens = []; let m, at = 0;
    const re = /\s*(?:(\d+\.?\d*|\.\d+)|\[([^\]]+)\]|([a-z_]\w*)|([-+*/(),]))/iy;
    while (src.slice(at).trim()) { re.lastIndex = at; m = re.exec(src); if (!m) throw new Error(`Can't read "${src.slice(at).trim().slice(0, 12)}"`); at = re.lastIndex; tokens.push(m[1] ? { n: +m[1] } : m[2] ? { ref: m[2].trim() } : m[3] ? { word: m[3] } : { op: m[4] }); }
    let i = 0; const is = op => tokens[i] && tokens[i].op === op, eat = op => { if (!is(op)) throw new Error(`Missing "${op}"`); i++; };
    const sum = () => { let a = product(); while (is('+') || is('-')) { const op = tokens[i++].op, b = product(), l = a; a = op === '+' ? g => l(g) + b(g) : g => l(g) - b(g); } return a; };
    const product = () => { let a = unary(); while (is('*') || is('/')) { const op = tokens[i++].op, b = unary(), l = a; a = op === '*' ? g => l(g) * b(g) : g => l(g) / b(g); } return a; };
    const unary = () => { if (is('-')) { i++; const a = unary(); return g => -a(g); } if (is('+')) { i++; return unary(); } return atom(); };
    const refs = [];
    const atom = () => {
      const t = tokens[i++]; if (!t) throw new Error('The formula is not finished');
      if (t.n != null) return () => t.n;
      if (t.op === '(') { const a = sum(); eat(')'); return a; }
      if (t.word && is('(')) { const f = FUNCS[t.word.toLowerCase()]; if (!f) throw new Error(`No function called ${t.word}`); i++; const args = [sum()]; while (is(',')) { i++; args.push(sum()); } eat(')'); return g => f(...args.map(a => a(g))); }
      const name = t.ref || t.word; if (!name) throw new Error(`"${t.op}" is in the wrong place`);
      refs.push(name); return g => g(name);
    };
    const run = sum(); if (i < tokens.length) throw new Error('Something is left over at the end');
    return { run, refs };
  }
  /** '' when the formula can be used, otherwise what is wrong with it */
  function check(text, names) { try { const f = parse(text), known = new Set(names.map(n => n.toLowerCase())), bad = f.refs.find(r => !known.has(r.toLowerCase())); return bad ? `No column called "${bad}"` : ''; } catch (e) { return e.message; } }

  /** One row of the markup register: built-in numbers plus the takeoff's own columns, by name */
  function cells(m, page, calibrations, item, columns) {
    const v = values(m, page, calibrations), base = { Length: v.length, Area: v.area, Perimeter: v.perimeter, Volume: v.volume, Angle: v.angle, Depth: m.depth, Count: m.markup_type === 'count' ? 1 : undefined, Width: item ? +item.width : undefined, Height: item ? +item.height : undefined, Quantity: item ? +item.quantity : undefined };
    const byName = new Map(columns.map(c => [c.name.toLowerCase(), c])), fixed = new Map(Object.entries(base).map(([k, x]) => [k.toLowerCase(), x])), out = {}, busy = new Set();
    const get = name => { const k = name.toLowerCase(); if (fixed.has(k)) { const x = fixed.get(k); return x == null ? NaN : x; } const c = byName.get(k); if (!c) return NaN; const x = cell(c); return x === '' || x == null ? NaN : +x; };
    const cell = c => {
      if (c.type !== 'formula') { const x = (m.custom || {})[c.id]; return c.type === 'number' ? (x === '' || x == null ? '' : +x) : x || ''; }
      if (c.id in out) return out[c.id]; if (busy.has(c.id)) return NaN;           // a formula that ends up using itself has no answer
      busy.add(c.id); let x; try { x = parse(c.formula).run(get); } catch (e) { x = NaN; } busy.delete(c.id);
      return out[c.id] = isFinite(x) ? x : '';
    };
    return { ...v, custom: Object.fromEntries(columns.map(c => [c.id, cell(c)])) };
  }
  const NAMES = ['Length', 'Area', 'Perimeter', 'Volume', 'Angle', 'Depth', 'Count', 'Width', 'Height', 'Quantity'];

  return { CLOSED, MULTI, SCALED, PRECISIONS, NAMES, feet, values, scaleAt, check, cells };
})();
