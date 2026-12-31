// The math of a priced job. Business.gs holds the same text and works every total out again.
var JobCalc = (function () {
  var isNum = function (v) { return typeof v === 'number' && isFinite(v); }, n = function (v) { return isNum(v) ? v : 0; };
  var FACTOR = 1.8, KINDS = ['Frame', 'Glass', 'Door', 'Other'];
  /** One opening. Frame feet = horizontals x width + verticals x height, less the door's own sides. A typed LF or SF wins. */
  function row(r, rates, d) {
    var w = n(r.w), h = n(r.h), q = n(r.qty), area = w * h, fr = rates[r.frame], gl = rates[r.glass], dr = rates[r.door], dw = dr ? n(dr.w) : 0, dh = dr ? n(dr.h) : 0;
    var bars = n(r.horiz) * w + n(r.vert) * h, lf = isNum(r.lf) ? r.lf : Math.max(0, bars - (bars ? 2 * (dw + dh) : 0)), sf = isNum(r.sf) ? r.sf : Math.max(0, area - (d.doorOut ? dw * dh : 0));
    var size = function (x) { return !x ? 0 : x.unit === 'EA' ? 1 : x.unit === 'LF' ? lf : x.kind === 'Frame' ? area : sf; };
    var glass = gl ? size(gl) * n(gl.cost) * q : 0, frame = fr ? size(fr) * n(fr.cost) * q : 0, door = dr ? n(dr.cost) * q : 0, hw = n(r.hw) * q;
    return { lf: lf, sf: sf, glass: glass, frame: frame, door: door, hw: hw, cost: glass + frame + door + hw, tsf: sf * q };
  }
  function sell(g, cost, sf) { return g.method === 'install' ? (cost + n(g.install) * sf) * (1 + n(g.profit) / 100) : cost * (isNum(g.factor) ? g.factor : FACTOR); }
  /** Every figure of a job. d: {rates, groups: [{name, method, factor, install, profit, rows, lumps}], doorOut} */
  function job(d, today) {
    var rates = {}, used = {}, all = { glass: 0, frame: 0, door: 0, hw: 0, lump: 0, cost: 0, price: 0, sf: 0, openings: 0 }, warn = [], noFrame = [], noGlass = [], noSize = [], noQty = [];
    (d.rates || []).forEach(function (r) { rates[r.id] = r; });
    var groups = (d.groups || []).map(function (g) {
      var t = { glass: 0, frame: 0, door: 0, hw: 0, lump: 0, cost: 0, price: 0, sf: 0, rows: [] }, one = (g.lumps || []).some(function (l) { return l.kind === 'Frame' && n(l.cost); });
      (g.rows || []).forEach(function (r) {
        var x = row(r, rates, d), name = r.type || 'a line with no name'; x.price = sell(g, x.cost, x.tsf); t.rows.push(x);
        ['glass', 'frame', 'door', 'hw', 'cost', 'price'].forEach(function (k) { t[k] += x[k]; }); t.sf += x.tsf; all.openings += n(r.qty);
        [r.frame, r.glass, r.door].forEach(function (id) { if (id) used[id] = true; });
        if (!r.type && !isNum(r.w) && !isNum(r.h)) return;
        if (!n(r.w) || !n(r.h)) noSize.push(name); if (!n(r.qty)) noQty.push(name);
        var only = r.door && !r.glass && !r.frame, mirror = rates[r.glass] && /mirror/i.test(rates[r.glass].name);
        if (!r.glass && !only) noGlass.push(name); if (!r.frame && !one && !only && !mirror) noFrame.push(name);
      });
      (g.lumps || []).forEach(function (l) { t.lump += n(l.cost); t.cost += n(l.cost); t.price += sell({ method: g.method, factor: g.factor, profit: g.profit }, n(l.cost), 0); });
      ['glass', 'frame', 'door', 'hw', 'lump', 'cost', 'price', 'sf'].forEach(function (k) { all[k] += t[k]; });
      return t;
    });
    var few = function (a) { return a.slice(0, 5).join(', ') + (a.length > 5 ? ' and ' + (a.length - 5) + ' more' : ''); };
    if (noSize.length) warn.push('No size: ' + few(noSize) + '.'); if (noQty.length) warn.push('No quantity: ' + few(noQty) + '.');
    if (noFrame.length) warn.push('No frame price: ' + few(noFrame) + '.'); if (noGlass.length) warn.push('No glass price: ' + few(noGlass) + '.');
    var blank = (d.rates || []).filter(function (r) { return used[r.id] && !isNum(r.cost); }), old = (d.rates || []).filter(function (r) { return used[r.id] && today && r.expires && r.expires < today; });
    if (blank.length) warn.push('Used, but with no price yet: ' + few(blank.map(function (r) { return r.name || 'a price with no name'; })) + '.');
    if (old.length) warn.push('Expired quote: ' + few(old.map(function (r) { return r.name; })) + '.');
    (d.groups || []).forEach(function (g) { if (g.method === 'install' && !n(g.install)) warn.push((g.name || 'A group') + ': no installation price per SF.'); });
    ['cost', 'price'].forEach(function (k) { all[k] = Math.round(all[k] * 100) / 100; });
    return { groups: groups, all: all, warnings: warn };
  }
  /** The day in the name of a tab, such as "Gamco (12/11/2026)" or "Updated (18,12,2026)", or ''. */
  function tabDay(name) {
    var m = /(\d{1,2})[\/.,-](\d{1,2})[\/.,-](20\d\d)/.exec(String(name || '')); if (!m) return ''; var a = Number(m[1]), b = Number(m[2]); if (a > 12) { var t = a; a = b; b = t; }
    return a >= 1 && a <= 12 && b >= 1 && b <= 31 ? m[3] + '-' + ('0' + a).slice(-2) + '-' + ('0' + b).slice(-2) : '';
  }
  /** The tab that holds the price now: the one with the amount on the board, then a priced one with frames, then the newest, then one with a proposal amount, then the lower price. */
  function bestTab(tabs, amount) {
    var on = function (t) { return amount > 0 && [t.proposal, t.total].some(function (v) { return v && Math.abs(v - amount) <= amount * 0.01; }) ? 1 : 0; }, full = function (t) { return (t.total > 0 && t.cost > 0 ? 2 : 0) + (t.frames ? 1 : 0); }, spare = function (t) { return /comparision|comparison|^copy of|\bold\b|without/i.test(t.name) ? 0 : 1; };
    return (tabs || []).slice().sort(function (a, b) { return on(b) - on(a) || full(b) - full(a) || tabDay(b.name).localeCompare(tabDay(a.name)) || spare(b) - spare(a) || (b.proposal ? 1 : 0) - (a.proposal ? 1 : 0) || (tabDay(a.name) ? a.total - b.total : 0); })[0] || null;
  }
  return { FACTOR: FACTOR, KINDS: KINDS, isNum: isNum, row: row, job: job, tabDay: tabDay, bestTab: bestTab };
})();
