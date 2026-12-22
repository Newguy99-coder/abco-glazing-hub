// ABCO Hub: the estimate and order figures. The same text is in Business.gs, which has the final say. Change both together.
var BizCalc = (function () {
  var CATS = ['Frames', 'Glass', 'Doors', 'Hardware', 'Panels', 'Accessories', 'Freight', 'Engineering', 'Installation', 'Equipment', 'Sundries', 'Other'];
  var MATERIAL = ['Frames', 'Glass', 'Doors', 'Hardware', 'Panels', 'Accessories'];
  var SOURCES = ['Vendor quote', 'Catalog', 'Past ABCO price', 'Entered by hand', 'Estimate', 'AI research'];
  var TYPES = ['Storefront', 'Curtain wall', 'Window', 'Entrance / door', 'Interior storefront', 'Louver', 'Other'];
  var METHODS = { markup: 'Markup on cost', multiplier: 'Cost times a number', margin: 'Margin on the selling price', overhead: 'Overhead and profit', manual: 'Price typed in' };
  var DEFAULTS = { method: 'markup', markup: 20, multiplier: 1.7, margin: 20, overhead: 10, profit: 10, taxMode: 'cost', priceDays: 30, validDays: 15, terms: '50, 25', confirmed: false, secondPerson: false, template: '' };
  var isNum = function (v) { return typeof v === 'number' && isFinite(v); };
  var cents = function (v) { return Math.round(Number((v * 100).toFixed(6))) / 100; };
  var qty3 = function (v) { return Math.round(Number((v * 1000).toFixed(4))) / 1000; };
  var days = function (a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000); };

  /** What a price can be trusted for today. ok: usable as a current price. */
  function priceState(p, today, maxDays) {
    if (!p) return { label: 'No price', ok: false, tone: 'bad' };
    if (p.state === 'Withdrawn') return { label: 'Withdrawn', ok: false, tone: 'bad' };
    if (p.state === 'Needs review') return { label: 'Needs review', ok: false, tone: 'bad' };
    if (p.source === 'Vendor quote') {
      if (p.expires) return p.expires < today ? { label: 'Expired quote', ok: false, tone: 'warn' } : { label: 'Current quote', ok: true, tone: 'good' };
      if (!p.date || days(p.date, today) > (maxDays || DEFAULTS.priceDays)) return { label: 'Old quote', ok: false, tone: 'warn' };
      return { label: 'Current quote', ok: true, tone: 'good' };
    }
    if (p.source === 'Catalog') return { label: 'Catalog price', ok: false, tone: 'warn' };
    if (p.source === 'Past ABCO price') return { label: 'Past price', ok: false, tone: 'warn' };
    if (p.source === 'Entered by hand') return { label: 'Entered by hand', ok: false, tone: 'warn' };
    return { label: 'Estimate only', ok: false, tone: 'warn' };
  }
  /** The price to offer first: a current quote, then the newest usable one. */
  function bestPrice(prices, today, maxDays) {
    var list = (prices || []).filter(function (p) { return p.state !== 'Withdrawn' && p.state !== 'Needs review'; });
    list.sort(function (a, b) { return (priceState(b, today, maxDays).ok ? 1 : 0) - (priceState(a, today, maxDays).ok ? 1 : 0) || String(b.date).localeCompare(String(a.date)); });
    return list[0] || null;
  }

  /** The cost lines one opening needs. Frame feet = horizontals x width + verticals x height, as on ABCO's job sheets. */
  function openingParts(o) {
    var q = Number(o.qty) || 0, w = Number(o.width) || 0, h = Number(o.height) || 0, door = o.type === 'Entrance / door', out = [];
    if (!door) {
      out.push({ part: 'frame', cat: 'Frames', desc: 'Frame' + (o.frame ? ': ' + o.frame : ''), qty: qty3(((Number(o.horiz) || 0) * w + (Number(o.vert) || 0) * h) * q), unit: 'LF' });
      out.push({ part: 'glass', cat: 'Glass', desc: 'Glass' + (o.glass ? ': ' + o.glass : ''), qty: qty3(w * h * q), unit: 'SF' });
    }
    if (door || o.door) out.push({ part: 'door', cat: 'Doors', desc: o.door || o.desc || 'Door', qty: q, unit: 'EA' });
    return out;
  }
  /** Keeps the cost lines in step with the openings. Prices, and quantities someone changed by hand, are kept. */
  function syncLines(openings, lines) {
    var old = {}, out = [];
    (lines || []).forEach(function (l) { if (l.opening) old[l.opening + '|' + l.part] = l; });
    (openings || []).forEach(function (o) {
      openingParts(o).forEach(function (p) {
        var was = old[o.id + '|' + p.part] || {}, l = {};
        Object.keys(was).forEach(function (k) { l[k] = was[k]; });
        l.id = was.id || (o.id + '-' + p.part); l.opening = o.id; l.part = p.part; l.mark = o.mark; l.cat = p.cat; l.desc = p.desc; l.unit = p.unit; l.worked = p.qty;
        if (!was.byHand) l.qty = p.qty;
        if (l.taxable === undefined) l.taxable = true;
        out.push(l);
      });
    });
    return out.concat((lines || []).filter(function (l) { return !l.opening; }));
  }

  /** Every figure of an estimate. d: {openings, lines, pricing, takeoff, questions}. blockers stop approval; warnings are shown. */
  function estimate(d, today, settings) {
    var s = settings || {}, p = d.pricing || {}, blockers = [], warnings = [], groups = {}, direct = 0, material = 0, taxed = 0, unpriced = 0, priced = 0, old = 0, soft = 0, review = 0, gonePrice = 0, left = 0;
    var lines = (d.lines || []).map(function (l) {
      if (l.skip) { left++; return { id: l.id, total: 0, state: { label: 'Left out', tone: 'off' } }; }
      if (!isNum(l.cost) || !isNum(l.qty)) { unpriced++; return { id: l.id, total: null, state: { label: 'No price', tone: 'bad' } }; }
      var t = cents(l.qty * l.cost), st = priceState({ source: l.source, date: l.date, expires: l.expires, state: l.state }, today, s.priceDays);
      priced++; direct += t; groups[l.cat] = cents((groups[l.cat] || 0) + t);
      if (MATERIAL.indexOf(l.cat) !== -1) material += t;
      if (l.taxable) taxed += t;
      if (l.state === 'Withdrawn') gonePrice++; else if (l.state === 'Needs review' || l.source === 'AI research') review++; else if (/Expired|Old/.test(st.label)) old++; else if (/Past|Estimate/.test(st.label)) soft++;
      return { id: l.id, total: t, state: st };
    });
    direct = cents(direct); material = cents(material); taxed = cents(taxed);
    var many = function (n, one, more) { return n + ' ' + (n === 1 ? one : more); };
    if (!lines.length) blockers.push('There are no lines yet.');
    else if (!priced) blockers.push('Nothing is priced yet.');
    if (unpriced) blockers.push(many(unpriced, 'line has', 'lines have') + ' no price. Price or leave out each one.');
    if (review) blockers.push(many(review, 'price comes', 'prices come') + ' from AI research and ' + (review === 1 ? 'needs' : 'need') + ' a confirmed price.');
    if (gonePrice) blockers.push(many(gonePrice, 'price was', 'prices were') + ' withdrawn from the vendor list. Pick another one.');
    var rate = isNum(p.taxRate) ? p.taxRate : null, mode = p.taxMode || 'cost';
    if (mode === 'exempt') { if (!p.taxNote) blockers.push('Say why no sales tax applies.'); }
    else if (rate === null) blockers.push('Set the sales tax rate for this job.');
    var tax = mode === 'cost' ? cents(taxed * (rate || 0) / 100) : 0, cost = cents(direct + tax), overhead = 0, profit = 0, markup = 0, price = 0, how = '';
    var need = function (v, what) { if (!isNum(v)) { blockers.push('Set the ' + what + '.'); return 0; } return v; };
    var m = p.method || 'markup';
    if (m === 'markup') { var mk = need(p.markup, 'markup'); price = cents(cost * (1 + mk / 100)); how = mk + '% markup on cost'; }
    else if (m === 'multiplier') { var mu = need(p.multiplier, 'multiplier'); price = cents(cost * mu); how = 'cost x ' + mu; }
    else if (m === 'margin') { var mg = need(p.margin, 'margin'); if (mg >= 100) { blockers.push('The margin must be under 100%.'); mg = 0; } price = cents(cost / (1 - mg / 100)); how = mg + '% margin on the selling price'; }
    else if (m === 'overhead') { var oh = need(p.overhead, 'overhead'), pr = need(p.profit, 'profit'); overhead = cents(cost * oh / 100); profit = cents((cost + overhead) * pr / 100); price = cents(cost + overhead + profit); how = oh + '% overhead, then ' + pr + '% profit'; }
    else { price = need(p.manual, 'selling price'); how = 'typed in'; }
    markup = cents(price - cost);
    var customerTax = mode === 'customer' ? cents(price * (rate || 0) / 100) : 0;
    if (price < cost) warnings.push('The selling price is below cost.');
    if (old) warnings.push(many(old, 'price is', 'prices are') + ' from an expired or old quote.');
    if (soft) warnings.push(many(soft, 'price is', 'prices are') + ' a past price or an estimate, not a quote.');
    var hand = (d.openings || []).filter(function (o) { return !o.item; }).length, changed = (d.openings || []).filter(function (o) { return o.item && o.byHand; }).length;
    if (hand) warnings.push(many(hand, 'opening was', 'openings were') + ' typed in, not taken from an approved takeoff.');
    if (changed) warnings.push(many(changed, 'takeoff quantity was', 'takeoff quantities were') + ' changed here by hand.');
    var over = (d.lines || []).filter(function (l) { return l.byHand && !l.skip; }).length;
    if (over) warnings.push(many(over, 'line uses', 'lines use') + ' a quantity typed over the worked-out one.');
    var un = ((d.takeoff || {}).unconfirmed || []).length;
    if (un) warnings.push(many(un, 'takeoff line is', 'takeoff lines are') + ' not approved and not in this price.');
    var open = (d.questions || []).filter(function (q) { return !q.done; }).length;
    if (open) warnings.push(many(open, 'question is', 'questions are') + ' still open.');
    if (left) warnings.push(many(left, 'line is', 'lines are') + ' left out. Check that the exclusions say so.');
    var gone = lines.length ? ['Freight', 'Engineering', 'Installation'].filter(function (c) { return !(d.lines || []).some(function (l) { return l.cat === c; }); }) : [];
    if (gone.length) warnings.push('No line for ' + gone.join(', ').toLowerCase() + '. Add it, or list it as excluded.');
    if (!s.confirmed) warnings.push('The company pricing rule has not been confirmed. This uses ' + how + '.');
    return { lines: lines, groups: groups, direct: direct, material: material, other: cents(direct - material), taxed: taxed, tax: tax, cost: cost, overhead: overhead, profit: profit, markup: markup, how: how,
      price: price, customerTax: customerTax, total: cents(price + customerTax), marginPct: price ? Math.round((price - cost) / price * 1000) / 10 : 0, unpriced: unpriced, leftOut: left, blockers: blockers, warnings: warnings };
  }
  /** Splits a total by percentages. The last payment takes what is left, so they always add up exactly. */
  function payments(total, percents) {
    var out = [], sum = 0;
    (percents || []).forEach(function (x) { var a = cents(total * x / 100); sum = cents(sum + a); out.push({ percent: x, amount: a }); });
    out.push({ percent: null, amount: cents(total - sum) });
    return out;
  }
  /** lines: [{qty, price}] with freight and tax as amounts. Works for vendor quotes and purchase orders. */
  function order(d) {
    var missing = 0, sub = cents((d.lines || []).reduce(function (n, l) { if (!isNum(l.price) || !isNum(l.qty)) { missing++; return n; } return n + cents(l.qty * l.price); }, 0));
    return { subtotal: sub, missing: missing, total: cents(sub + (isNum(d.freight) ? d.freight : 0) + (isNum(d.tax) ? d.tax : 0)) };
  }
  return { CATS: CATS, MATERIAL: MATERIAL, SOURCES: SOURCES, TYPES: TYPES, METHODS: METHODS, DEFAULTS: DEFAULTS, cents: cents, isNum: isNum, days: days, priceState: priceState, bestPrice: bestPrice,
    openingParts: openingParts, syncLines: syncLines, estimate: estimate, payments: payments, order: order };
})();
