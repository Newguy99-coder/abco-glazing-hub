// BEAMER — sample data, takeoffs and the service layer.
// The screens (beamer.js) only ever talk to BeamerServices. To connect Google Drive, Google Sheets or AI later,
// replace one of these services with a live one that has the same functions; the screens stay as they are.
// Shared takeoffs live in the Hub (beamer-share.js, Beamer.gs). The samples, the vendor library, saved tools and takeoffs nobody shared stay in this browser.
// This file is public on GitHub, so never put real prices, vendor terms, keys or passwords in it.
window.BeamerServices = (() => {
  const KEY = 'abco_beamer_demo_v1';
  const PAGE = BeamerSheets.PAGE, OPENINGS = BeamerSheets.OPENINGS;   // markups store 0–1 of the page, never screen pixels
  const uid = p => p + Math.random().toString(36).slice(2, 9);
  const now = () => new Date().toISOString();
  const today = () => ABCO.todayIso();
  const copy = x => JSON.parse(JSON.stringify(x));
  const me = () => ABCO.me() || 'Demo user';

  /* ---------- the pricing sheet's columns, in ABCO's order.
     This is the only place that knows the layout: change it here if the template changes. ---------- */
  const PRICING_LAYOUT = {
    name: 'ABCO job sheet',
    groups: ['Storefronts', 'Curtain walls', 'Windows', 'Doors'],
    columns: [
      { key: 'type', label: 'Type' },
      { key: 'width', label: 'Width', num: 2 },
      { key: 'height', label: 'Height', num: 2 },
      { key: 'lf', label: 'LF per', num: 0 },
      { key: 'sf', label: 'SF Glass per', num: 0 },
      { key: 'glass', label: 'Glass Cost', num: 0 },
      { key: 'frame', label: 'Frame Cost', num: 0 },
      { key: 'door', label: 'Door' },
      { key: 'qty', label: 'Quantity', num: 0 },
      { key: 'hardware', label: 'Hardware', num: 0 },
      { key: 'totalGlass', label: 'Total Glass Cost', num: 0 },
      { key: 'totalFrame', label: 'Total Frame Cost', num: 0 },
      { key: 'doorCost', label: 'Door Cost', num: 0 },
      { key: 'total', label: 'Total Cost', num: 0 },
      { key: 'customer', label: 'Customer Price', num: 0 },
      { key: 'sfTotal', label: 'SF', num: 0 },
    ],
  };

  const LAYERS = [
    ['storefront', 'Storefront', '#0c7fa3'], ['curtain', 'Curtain Wall', '#6a4fb3'], ['window', 'Windows', '#24834f'],
    ['door', 'Entrances / Doors', '#c05a22'], ['glass', 'Glass Types', '#2b7fd8'], ['louver', 'Louvers / Metal Panels', '#7a6a55'],
    ['existing', 'Existing / Remove', '#d93f3f'], ['notes', 'Notes', '#b08900'], ['ai', 'AI Suggestions', '#d1378f'], ['verified', 'Verified Markups', '#0f7a43'],
  ];
  const newLayers = () => LAYERS.map(([id, name, color]) => ({ id, name, color, visible: true }));
  const LAYER_FOR = { Storefront: 'storefront', 'Curtain wall': 'curtain', Window: 'window', 'Entrance / door': 'door', 'Interior storefront': 'storefront', Louver: 'louver' };

  /** The page a sheet's markups are measured on: the PDF page's own size once it is known, or the sample sheet's */
  const pageOf = s => (s && s.file_id ? s.page : null) || PAGE;
  /** "A-201 NORTH ELEVATION" or "[4] 25-401 A-1.0 PROPOSED PLAN-A1.0" → number and title; without a sheet number, all of it is the title */
  function sheetName(text) {
    const s = String(text).replace(/^\s*\[\d+\]\s*/, '').trim(), re = /(?:^|[\s_(-])([A-Z]{1,3})[- .]?(\d{1,4}(?:[.-]\d{1,3})*[A-Z]?)(?=$|[\s_:),–-])/gi, bare = x => x.replace(/[^a-z0-9]/gi, '').toUpperCase();
    let m; while ((m = re.exec(s)) && /^(rev|ph|lvl|no|pg|of|bld)$/i.test(m[1])); if (!m) return { sheet_title: s };
    const raw = m[0].replace(/^[\s_(-]/, ''), number = raw.toUpperCase().replace(' ', '-'), after = s.slice(m.index + m[0].length).replace(/^[\s_:)–|-]+/, ''), before = s.slice(0, m.index).replace(/[\s_(–|-]+$/, '');
    const tail = after.match(/^(.*?)[\s_-]+([A-Z]{1,3}[- .]?\d[\w.-]*)$/i), title = tail && bare(tail[2]) === bare(number) ? tail[1] : after;      // some exports repeat the number at the end
    return { sheet_number: number, sheet_title: title || before };
  }

  /** [left, top, width, height] in page units → two stored corners */
  const corners = ([x, y, w, h]) => [[x / PAGE.w, y / PAGE.h], [(x + w) / PAGE.w, (y + h) / PAGE.h]];

  /* ---------- sample project ---------- */
  function seed() {
    const t = now();
    const item = (id, mark_tag, item_type, description, width, height, quantity, o) => ({
      id, project_id: 'p1', building: 'Building A', elevation: 'North', system_category: item_type, item_type, mark_tag, description, width, height, unit: 'EA',
      quantity, glass_spec: '1" insulated, low-E, tempered', frame_system: '2" x 4-1/2" thermal storefront', finish: 'Dark bronze', source_sheet_id: 's1',
      dim_source: 'Schedule', status: 'Needs review', notes: '', horiz: 2, vert: 2, door: '', ...o,
    });
    const mk = (id, takeoff_item_id, sheet_id, box, layer_id, label) => ({
      id, takeoff_item_id, sheet_id, geometry_json: { points: corners(box) }, markup_type: 'count', layer_id, label, color: '', created_by: 'Sample estimator',
      created_at: t, ai_generated: false, verification_status: 'Verified',
    });
    const vendor = (id, company_name, categories, o) => ({ id, company_name, contact_name: '', email: '', phone: '', website: '', categories, territory: 'NY / NJ / CT', notes: '', terms: '', lead_time: '', active: true, ...o });
    const prod = (id, vendor_id, category, product_line, description, unit, specifications) => ({ id, vendor_id, manufacturer: '', category, product_line, sku_or_system: '', description, unit, specifications, active: true });
    const price = (id, vendor_product_id, unit_price, unit, source_type, effective_date, expiry_date, o) => ({
      id, vendor_product_id, unit_price, currency: 'USD', unit, minimum_quantity: 0, freight: 0, discount: 0, tax: '', terms: '', effective_date, expiry_date, source_type, source_file_id: '', source_url: '',
      confidence: '', state: 'Active', verified_by: 'Sample reviewer', verified_at: effective_date, ...o,
    });
    const d = n => ABCO.addDays(today(), n);
    return {
      art: 2,
      projects: [
        { id: 'p1', project_number: 'DEMO-001', name: 'Maple Street Retail (sample)', client_gc: 'Sample Builders Inc.', architect: 'Sample Architects', address: '100 Example Ave, Sampletown, NJ', bid_due_at: d(9),
          estimator_id: 'Sample estimator', scope: 'Exterior storefront, curtain wall, windows, entrances', building: 'Building A', drawing_set: '100% CD', revision: 'A', issue_date: d(-20), drive_folder_id: '', drive_folder_url: '', notes: 'Sample project. Every name, size and price is made up.', status: 'Needs review', created_at: t, updated_at: t },
        { id: 'p2', project_number: 'DEMO-002', name: 'Harbor Clinic Fit-out (sample)', client_gc: 'Example Construction LLC', architect: 'Demo Design Group', address: '25 Placeholder Rd, Demo City, NY', bid_due_at: d(3),
          estimator_id: 'Second estimator', scope: 'Interior storefront and doors', building: 'Main', drawing_set: 'Bid set', revision: 'A', issue_date: d(-8), drive_folder_id: '', drive_folder_url: '', notes: '', status: 'In progress', created_at: t, updated_at: t },
      ],
      sheets: [...sheetsFor('p1', true, t), ...sheetsFor('p2', false, t)],
      items: [
        item('i1', 'SF1', 'Storefront', 'Storefront, 4 bays', 16, 9, 2, { horiz: 3, vert: 5, status: 'Approved' }),
        item('i2', 'SF2', 'Storefront', 'Storefront with single door', 10, 9, 1, { horiz: 2, vert: 4, door: 'Single door', status: 'Approved' }),
        item('i3', 'CW1', 'Curtain wall', 'Two-story curtain wall', 20, 18, 1, { horiz: 4, vert: 5, frame_system: '2-1/2" x 7-1/2" curtain wall', status: 'Approved' }),
        item('i4', 'W1', 'Window', 'Fixed window, second floor', 4, 5, 6, { elevation: 'South', source_sheet_id: 's2', notes: 'Schedule says 6, only 5 are drawn on A-202.' }),
        item('i5', 'W2', 'Window', 'Fixed window, first floor', 6, 5, 4, { elevation: 'South', source_sheet_id: 's2', vert: 3 }),
        item('i6', 'D1', 'Entrance / door', 'Pair of entrance doors', 6, 7, 1, { elevation: 'South', source_sheet_id: 's2', door: 'Double door' }),
        item('i7', 'INT1', 'Interior storefront', 'Vestibule partition', 12, 9, 1, { elevation: 'Interior', source_sheet_id: 's3', vert: 4, glass_spec: '1/4" clear tempered', frame_system: '1-3/4" x 4-1/2" interior storefront', dim_source: 'Manual', notes: 'Height is not shown on A-101. Confirm with the architect.' }),
      ],
      markups: [
        ...OPENINGS.north.map(([tag, box], i) => mk(['m1', 'm2', 'm4', 'm3'][i], { SF1: 'i1', CW1: 'i3', SF2: 'i2' }[tag], 's1', box, tag === 'CW1' ? 'curtain' : 'storefront', tag)),
        ...OPENINGS.south.filter(o => o[0] === 'W1').map(([tag, box], i) => mk('m1' + i, 'i4', 's2', box, 'window', tag)),
        ...OPENINGS.south.filter(o => o[0] === 'D1').map(([tag, box]) => mk('m20', 'i6', 's2', box, 'door', tag)),
        ...OPENINGS.plan.map(([tag, box]) => mk('m21', 'i7', 's3', box, 'storefront', tag)),
      ],
      layers: { p1: newLayers(), p2: newLayers() },
      calibrations: [
        { id: 'c1', sheet_id: 's1', units: 'ft', reference_length: 90, measured_page_distance: 2250, scale_ratio: 90 / 2250, calibration_method: 'Building width dimension', endpoints: [[330 / PAGE.w, 1322 / PAGE.h], [2580 / PAGE.w, 1322 / PAGE.h]], confirmed_by: 'Sample estimator', confirmed_at: t },
      ],
      revisions: [], audit: [], jobs: [],
      summary: {
        p1: { inclusions: 'Furnish and install storefront, curtain wall, windows and entrance doors as listed.', exclusions: 'Temporary protection. Final cleaning. Structural steel.', assumptions: 'Normal working hours. Openings ready and square.', alternates: '', clarifications: 'W1 count and INT1 height to be confirmed by the architect.' },
      },
      compare: {
        p1: { from: 'A', to: 'B', changes: [
          { id: 'x1', kind: 'Changed', item_id: 'i1', mark: 'SF1', field: 'quantity', from: 2, to: 3, sheet: 'A-201', why: 'A third SF1 appears at the east end', state: 'Open' },
          { id: 'x2', kind: 'Changed', item_id: 'i4', mark: 'W1', field: 'height', from: 5, to: 5.5, sheet: 'A-601', why: 'Schedule height changed from 5\'-0" to 5\'-6"', state: 'Open' },
          { id: 'x3', kind: 'Added', item_id: '', mark: 'D2', field: 'quantity', from: 0, to: 1, sheet: 'A-202', why: 'New single service door on the south side', state: 'Open',
            item: { mark_tag: 'D2', item_type: 'Entrance / door', description: 'Single service door', width: 3, height: 7, quantity: 1, door: 'Single door', elevation: 'South', source_sheet_id: 's2' } },
          { id: 'x4', kind: 'Moved', item_id: 'i6', mark: 'D1', field: '', from: '', to: '', sheet: 'A-202', why: 'Entrance moved about 4 ft to the west. No quantity change.', state: 'Open' },
        ] },
      },
      pricing: { p1: { rates: { frame: 20, glass: 15, single: 1000, double: 2000, multiplier: 1.5 }, hardware: {}, workbook: null } },
      vendors: [
        vendor('v1', 'Sample Frame Co.', 'Frames, Doors', { contact_name: 'Pat Example', email: 'pat@example.com', phone: '555-0100', lead_time: '6–8 weeks', terms: 'Net 30' }),
        vendor('v2', 'Example Metals', 'Frames', { contact_name: 'Lee Sample', email: 'lee@example.com', phone: '555-0101', lead_time: '10 weeks', terms: '50% deposit' }),
        vendor('v3', 'Demo Glass Works', 'Glass', { contact_name: 'Sam Demo', email: 'sam@example.com', phone: '555-0102', lead_time: '4 weeks', terms: 'Net 30' }),
        vendor('v4', 'Placeholder Hardware', 'Hardware', { email: 'orders@example.com', phone: '555-0103', active: false, notes: 'Inactive sample vendor' }),
      ],
      products: [
        prod('q1', 'v1', 'Storefront frame', 'Thermal storefront 450', '2" x 4-1/2" thermal frame', 'LF', '2" x 4-1/2", thermal, 1" glass'),
        prod('q2', 'v2', 'Storefront frame', 'TS-45', '2" x 4-1/2" thermal frame', 'LF', '2" x 4-1/2", thermal, 1" glass'),
        prod('q3', 'v3', 'Insulated glass', 'IGU 1" low-E', '1" insulated, low-E, tempered', 'SF', '1", low-E, tempered'),
        prod('q4', 'v2', 'Storefront frame', 'NT-45', '2" x 4-1/2" non-thermal frame', 'EA', '2" x 4-1/2", non-thermal, 1/4" glass'),
      ],
      prices: [
        price('r1', 'q1', 18, 'LF', 'Vendor email', d(-400), d(-370)), price('r2', 'q1', 20, 'LF', 'Official quote', d(-15), d(45)),
        price('r3', 'q2', 22, 'LF', 'Official quote', d(-100), d(-10)), price('r4', 'q3', 15, 'SF', 'Historical ABCO price', d(-60), d(30)),
        price('r5', 'q4', 240, 'EA', 'Published catalog / website', d(-30), d(60)),
        price('r6', 'q3', 14, 'SF', 'AI research estimate', d(-1), d(29), { state: 'Pending review', verified_by: '', verified_at: '', confidence: 'Low (simulated)' }),
      ],
    };
  }
  function sheetsFor(pid, first, t) {
    const pre = first ? 's' : pid + 's';
    return [['A-201', 'North Elevation', 'north'], ['A-202', 'South Elevation', 'south'], ['A-101', 'First Floor Plan', 'plan'], ['A-601', 'Opening Schedule', 'schedule']].map(([n, title, art], i) => ({
      id: pre + (i + 1), project_id: pid, drawing_set_id: pid + 'set', page_number: i + 1, sheet_number: n, sheet_title: title, discipline: 'Architectural', revision: 'A', date: t.slice(0, 10), file_name: 'Sample drawing set.pdf',
      scale_text: art === 'schedule' ? 'Not to scale' : '1/4" = 1\'-0"', review_status: 'Ready', art,
    }));
  }

  /* ---------- storage ---------- */
  let db = null, memoryOnly = false;
  const Share = window.BeamerShare, isShared = Share.isShared;
  function load() {
    if (db) return db;
    try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { db = null; }
    if (!db || !Array.isArray(db.projects)) { db = seed(); save(); } else if (db.art !== 2) { redraw(db); save(); }
    return db;
  }
  /** The sample sheets were redrawn on Dec 22, 2026. Moves markups and scales saved on the old drawings to the same spot on the new ones. */
  function redraw(x) {
    const fresh = seed(), art = Object.fromEntries(x.sheets.map(s => [s.id, s.art])), newMark = new Map(fresh.markups.map(m => [m.id, m]));
    const spot = (a, [u, v]) => {
      const X = u * 1500, Y = v * 1000, f = 25 / 12;                                    // both sets use the same building; only its size and place on the page changed
      if (a === 'plan') return [(330 + (X - 210) * f) / PAGE.w, (560 + (Y - 200) * f) / PAGE.h];
      if (a === 'north' || a === 'south') return [(330 + (X - 210) * f) / PAGE.w, (1190 - (760 - Y) * f) / PAGE.h];
      return [u, v];
    };
    const old = { '#1f8fb0': '#0c7fa3', '#6d4bd1': '#6a4fb3', '#1d9a5b': '#24834f', '#c7560a': '#c05a22' };
    x.markups.forEach(m => { const n = newMark.get(m.id), pts = m.geometry_json.points; m.geometry_json.points = n && m.created_by === n.created_by ? n.geometry_json.points : pts.map(p => spot(art[m.sheet_id], p)); });
    x.calibrations.forEach(c => { c.endpoints = c.endpoints.map(p => spot(art[c.sheet_id], p)); const [a, b] = c.endpoints; c.measured_page_distance = Math.hypot((b[0] - a[0]) * PAGE.w, (b[1] - a[1]) * PAGE.h); c.scale_ratio = c.reference_length / c.measured_page_distance; });
    x.sheets.forEach(s => { if (s.scale_text === '1/8" = 1\'-0"') s.scale_text = '1/4" = 1\'-0"'; });
    Object.values(x.layers).flat().forEach(l => { l.color = old[l.color] || l.color; });
    x.art = 2;
  }
  /** pid: the shared takeoff that changed. Shared takeoffs are never written to this browser's own store. */
  function save(pid) {
    if (pid && isShared(pid)) return Share.changed(pid);
    const mine = l => (l || []).filter(v => !isShared(v.project_id || '')), away = new Set(db.sheets.filter(s => isShared(s.project_id)).map(s => s.id)), box = o => Object.fromEntries(Object.entries(o).filter(([k]) => !isShared(k)));
    const x = { ...db, projects: db.projects.filter(p => !isShared(p.id)), markups: db.markups.filter(m => !away.has(m.sheet_id)), calibrations: db.calibrations.filter(c => !away.has(c.sheet_id)) };
    ['sheets', 'items', 'files', 'revisions', 'audit', 'jobs'].forEach(k => { x[k] = mine(db[k]); }); ['layers', 'summary', 'compare', 'pricing'].forEach(k => { x[k] = box(db[k]); });
    try { localStorage.setItem(KEY, JSON.stringify(x)); memoryOnly = false; } catch (e) { memoryOnly = true; }
  }

  /* ---------- a takeoff as the Hub keeps it, and back. Empty fields are left out; what follows from the rest is not stored. ---------- */
  const keyed = (list, strip = []) => Object.fromEntries(list.map(v => [v.id, lean(v, strip)]));
  const lean = (v, strip = []) => Object.fromEntries(Object.entries(v).filter(([k, x]) => !strip.includes(k) && x !== '' && x !== null && x !== undefined));
  const SHEET_FILL = { sheet_title: '', discipline: '', revision: '', date: '', scale_text: '', review_status: 'Ready', page: null };
  function pack(pid) {
    const x = load(), p = x.projects.find(v => v.id === pid), mine = l => (l || []).filter(v => v.project_id === pid), sheets = {};
    const head = { project: lean(p, ['id', 'status', 'shared', 'created_at', 'updated_at']), items: keyed(mine(x.items), ['project_id']), layers: keyed(x.layers[pid] || [], ['visible']), files: keyed(mine(x.files), ['project_id']),
      sheets: keyed(mine(x.sheets).map(s => s.review_status === 'Ready' ? { ...s, review_status: '' } : s), ['project_id', 'drawing_set_id', 'file_name']), summary: lean(x.summary[pid] || {}), pricing: lean(x.pricing[pid] || {}), compare: lean(x.compare[pid] || {}), revisions: keyed(mine(x.revisions), ['project_id']) };
    Object.keys(head).forEach(k => { if (!Object.keys(head[k]).length) delete head[k]; });
    mine(x.sheets).forEach(s => { const marks = keyed(x.markups.filter(m => m.sheet_id === s.id)), scales = keyed(x.calibrations.filter(c => c.sheet_id === s.id)), r = {}; if (Object.keys(marks).length) r.marks = marks; if (Object.keys(scales).length) r.scales = scales; if (r.marks || r.scales) sheets[s.id] = r; });
    const e = Share.entry(pid); if (e) Object.keys(e.work.sheets).forEach(id => { sheets[id] = sheets[id] || {}; });      // a sheet that was removed: its marks go too
    return copy({ head, sheets });
  }
  function clearRows(pid) {
    const x = load(), ids = new Set(x.sheets.filter(s => s.project_id === pid).map(s => s.id));
    x.projects = x.projects.filter(p => p.id !== pid); x.markups = x.markups.filter(m => !ids.has(m.sheet_id)); x.calibrations = x.calibrations.filter(c => !ids.has(c.sheet_id));
    ['sheets', 'items', 'files', 'revisions', 'audit', 'jobs'].forEach(k => { x[k] = (x[k] || []).filter(v => v.project_id !== pid); }); ['layers', 'summary', 'compare', 'pricing'].forEach(k => { delete x[k][pid]; });
  }
  function unpack(pid, e) {
    const x = load(), seen = new Map((x.layers[pid] || []).map(l => [l.id, l.visible])), jobs = x.jobs.filter(j => j.project_id === pid), h = copy(e.work.head), all = o => Object.values(o || {}), files = all(h.files), at = new Map(files.map((f, i) => [f.id, i]));
    clearRows(pid); x.jobs.push(...jobs);
    x.projects.push({ project_number: '', client_gc: '', architect: '', address: '', bid_due_at: '', estimator_id: '', scope: '', building: '', drawing_set: '', revision: '', issue_date: '', drive_folder_id: '', drive_folder_url: '', notes: '', ...h.project, id: pid, status: e.status, shared: true, updated_at: e.updated });
    x.items.push(...all(h.items).map(i => ({ building: '', elevation: '', description: '', unit: 'EA', glass_spec: '', frame_system: '', finish: '', source_sheet_id: '', dim_source: 'Manual', notes: '', door: '', width: 0, height: 0, quantity: 0, status: 'Needs review', ...i, project_id: pid })));
    const rank = s => s.file_id ? at.get(s.file_id) ?? 1e6 : 1e7;
    x.sheets.push(...all(h.sheets).filter(s => !s.file_id || at.has(s.file_id)).map(s => ({ ...SHEET_FILL, ...s, project_id: pid, drawing_set_id: pid + 'set', file_name: s.file_id ? files[at.get(s.file_id)].name : 'Sample drawing set.pdf' })).sort((a, b) => rank(a) - rank(b) || a.page_number - b.page_number));
    if (!x.sheets.some(s => s.project_id === pid)) x.sheets.push(...sheetsFor(pid, false, now()));
    const there = new Set(x.sheets.filter(s => s.project_id === pid).map(s => s.id));
    Object.entries(e.work.sheets).forEach(([sheet_id, r]) => { if (!there.has(sheet_id)) return; x.markups.push(...copy(all(r.marks)).map(m => ({ takeoff_item_id: '', label: '', color: '', ...m, sheet_id }))); x.calibrations.push(...copy(all(r.scales)).map(c => ({ ...c, sheet_id }))); });
    x.files = (x.files || []).concat(files.map(f => ({ ...f, project_id: pid })));
    const own = h.layers || {}; x.layers[pid] = newLayers().map(l => ({ ...l, ...own[l.id], visible: seen.has(l.id) ? seen.get(l.id) : true }));
    x.summary[pid] = h.summary || {}; if (h.compare) x.compare[pid] = h.compare; if (h.pricing) x.pricing[pid] = { rates: { frame: 0, glass: 0, single: 0, double: 0, multiplier: 1 }, hardware: {}, workbook: null, ...h.pricing };
    x.revisions.push(...all(h.revisions).map(r => ({ ...r, project_id: pid })).sort((a, b) => String(b.changed_at).localeCompare(String(a.changed_at))));
  }
  Share.hooks.read = pack; Share.hooks.write = unpack;
  /** Every change asks this first */
  function mayEdit(pid) {
    const e = isShared(pid) && Share.entry(pid); if (!e || !Share.locked(e)) return;
    throw new Error(e.me.edit ? 'This takeoff is approved. A reviewer can reopen it.' : 'You can look at this takeoff but not change it.');
  }
  function log(entity_type, entity_id, action, before, after, project_id = '') {
    load().audit.unshift({ id: uid('a'), project_id, actor_user_id: me(), entity_type, entity_id, action, before_json: before == null ? null : copy(before), after_json: after == null ? null : copy(after), timestamp: now() });
    db.audit.length = Math.min(db.audit.length, 500);   // the newest 500 changes
  }
  const by = (list, id) => { const x = list.find(v => v.id === id); if (!x) throw new Error('That record no longer exists. Refresh the page.'); return x; };
  function touch(pid) { mayEdit(pid); const p = by(load().projects, pid); p.updated_at = now(); if (p.status === 'Approved') { p.status = 'Needs review'; log('Project', pid, 'Approval cleared by a change', 'Approved', 'Needs review', pid); } }

  /* ---------- PROJECTS ---------- */
  const projects = {
    live: false,
    async list() {
      const x = load();
      return copy(x.projects.filter(p => !isShared(p.id)).map(p => ({ ...p, items: x.items.filter(i => i.project_id === p.id).length, open: x.items.filter(i => i.project_id === p.id && i.status === 'Needs review').length, sheets: x.sheets.filter(s => s.project_id === p.id).length })).concat(Share.hub.rows));
    },
    /** Asks the Hub for the team's takeoffs. Returns { state: on | off | offline, edit, approve, role } */
    connect: () => Share.start(),
    async share(id) {
      const x = load(), p = by(x.projects, id), ok = Share.hub.approve, was = copy(x.items.filter(i => i.project_id === id));
      if (!ok) x.items.forEach(i => { if (i.project_id === id && i.status === 'Approved') i.status = 'Needs review'; });      // the Hub takes an approval only from a reviewer
      let to; try { to = await Share.share(id, pack(id), p.status === 'In progress' ? 'In progress' : 'Needs review'); } catch (e) { was.forEach(w => Object.assign(by(x.items, w.id), w)); throw e; }
      clearRows(id); save(); unpack(to, Share.entry(to)); return to;
    },
    /** Tells the Hub's activity log that something left BEAMER. Never holds anything up. */
    exported(pid, what) { if (isShared(pid)) Share.exported(pid, what); },
    async remove(id) { mayEdit(id); await Share.remove(id); clearRows(id); },
    history: async id => isShared(id) ? (await Share.history(id)).map(h => ({ action: h.action[0].toUpperCase() + h.action.slice(1) + (h.text ? ': ' + h.text : ''), actor_user_id: h.who, timestamp: h.at, eastern: true })) : copy(load().audit.filter(a => a.project_id === id)),
    /** How saving stands: { shared, state, error, conflicts, edit, approve } */
    saving(id) { const e = isShared(id) && Share.entry(id); return e ? { shared: true, state: e.state, error: e.error, conflicts: copy(e.conflicts), edit: !Share.locked(e), approve: e.me.approve && e.me.edit, role: e.me.role, kept: !e.unkept } : { shared: false, state: memoryOnly ? 'memory' : 'browser', conflicts: [], edit: true, approve: ABCO.isAdmin() }; },
    retry: id => Share.retry(id), discard: id => Share.discard(id), settle: (id, i, mine) => Share.settle(id, i, mine), watch: id => Share.show(isShared(id || '') ? id : ''),
    onchange(changed, status) { Share.hooks.changed = changed; Share.hooks.status = status; },
    async open(id) {
      if (isShared(id)) { const e = await Share.load(id); if (!load().projects.some(p => p.id === id)) unpack(id, e); }
      const x = load(), project = x.projects.find(p => p.id === id);
      if (!project) return null;
      const sheets = x.sheets.filter(s => s.project_id === id), ids = new Set(sheets.map(s => s.id));
      return copy({ project, sheets, items: x.items.filter(i => i.project_id === id), markups: x.markups.filter(m => ids.has(m.sheet_id)), layers: x.layers[id], calibrations: x.calibrations.filter(c => ids.has(c.sheet_id)),
        files: (x.files || []).filter(f => f.project_id === id), summary: x.summary[id] || {}, compare: x.compare[id] || null, pricing: x.pricing[id] || { rates: { frame: 0, glass: 0, single: 0, double: 0, multiplier: 1 }, hardware: {}, workbook: null },
        revisions: x.revisions.filter(r => r.project_id === id), audit: x.audit.filter(a => a.project_id === id), jobs: x.jobs.filter(j => j.project_id === id) });
    },
    async save(data) {
      const x = load();
      if (data.id) { const p = by(x.projects, data.id), before = copy(p); touch(p.id); Object.assign(p, data, { status: p.status, updated_at: now() }); log('Project', p.id, 'Edited project details', before, p, p.id); save(p.id); return copy(p); }
      const p = { drive_folder_id: '', drive_folder_url: '', notes: '', revision: 'A', ...data, id: uid('p'), status: 'In progress', created_at: now(), updated_at: now() };
      x.projects.unshift(p); x.sheets.push(...sheetsFor(p.id, false, now())); x.layers[p.id] = newLayers(); x.summary[p.id] = {};
      log('Project', p.id, 'Created takeoff', null, p, p.id); save(); return copy(p);
    },
    async setStatus(id, status) { mayEdit(id); if (isShared(id)) { if (status === 'Approved') return Share.approve(id); by(load().projects, id).status = status; return Share.setStatus(id, status); } const p = by(load().projects, id), b = p.status; p.status = status; p.updated_at = now(); if (status === 'Approved') { p.reviewed_by = me(); p.reviewed_at = now(); } log('Project', id, 'Status: ' + status, b, status, id); save(); },
    /** Columns of the markup register and the precision of measurements: how a takeoff is shown, so approval is not cleared */
    async setPrefs(id, data) { mayEdit(id); const p = by(load().projects, id), b = copy(p); Object.assign(p, copy(data)); log('Project', id, 'Changed ' + Object.keys(data).join(', '), Object.fromEntries(Object.keys(data).map(k => [k, b[k]])), data, id); save(id); },
    async saveSummary(id, data) { const x = load(); touch(id); const b = x.summary[id]; x.summary[id] = { ...b, ...data }; log('Summary', id, 'Edited scope notes', b, x.summary[id], id); save(id); },
  };

  /* ---------- DRAWINGS. A PDF itself is never stored here: only its name, size, fingerprint and page sizes, and its Drive id when it is in Drive. ---------- */
  const drawings = {
    live: false, PAGE, pageOf,
    /** Adds one sheet per page. The sample sheets leave a takeoff when its first PDF arrives, unless they were used. */
    async addFile(pid, { name, size, fingerprint, pages, drive_id = '' }) {
      mayEdit(pid); const x = load(), p = by(x.projects, pid); x.files = x.files || [];
      const have = x.files.find(f => f.project_id === pid && f.fingerprint === fingerprint);
      if (have && drive_id && !have.drive_id) { const b = copy(have); Object.assign(have, { drive_id, kind: 'Google Drive' }); log('File', have.id, `Connected ${name} to its copy in Google Drive`, b, have, pid); save(pid); return copy({ file: have, first: x.sheets.find(s => s.file_id === have.id).id }); }
      if (have) throw new Error(name + ' is already in this takeoff.');
      const f = { id: uid('f'), project_id: pid, name, size, fingerprint, pages, kind: drive_id ? 'Google Drive' : 'This computer', ...(drive_id ? { drive_id } : {}), added_by: me(), added_at: now() };
      const old = x.sheets.filter(s => s.project_id === pid && !s.file_id), ids = new Set(old.map(s => s.id));
      const used = x.markups.some(m => ids.has(m.sheet_id)) || x.calibrations.some(c => ids.has(c.sheet_id)) || x.items.some(i => ids.has(i.source_sheet_id));
      if (!used) x.sheets = x.sheets.filter(s => !ids.has(s.id));
      const fresh = Array.from({ length: pages }, (_, i) => ({ id: f.id + 'n' + (i + 1), project_id: pid, file_id: f.id, page_number: i + 1, sheet_number: 'Page ' + (i + 1), sheet_title: '', discipline: '', revision: p.revision || '', date: '', file_name: name, scale_text: '', review_status: 'Ready', page: null, auto: true }));
      const at = x.sheets.findIndex(s => s.project_id === pid && !s.file_id); x.sheets.splice(at < 0 ? x.sheets.length : at, 0, ...fresh);   // real drawings come before the samples
      x.files.push(f); touch(pid); log('File', f.id, `Added ${name}, ${pages} page${pages > 1 ? 's' : ''}`, null, f, pid); save(pid); return copy({ file: f, first: fresh[0].id });
    },
    /** Names found inside the PDF. A name someone typed is never replaced. */
    drive: { list: folder => Share.drivePdfs(folder), link: file => Share.linkDrive(file),
      /** A source for the PDF viewer. linked: the answer of link(), before the file is part of the takeoff */
      source: (pid, f) => Share.driveSource(f.name, f.size, () => ({ id: Share.idOf(pid), file: f.id })), linked: l => Share.driveSource(l.name, l.size, () => ({ drive: l.drive_id })) },
    async nameSheets(file_id, names) { const of = load().sheets.find(s => s.file_id === file_id), pid = of && of.project_id; if (pid && isShared(pid) && Share.locked(Share.entry(pid))) return 0; let n = 0; load().sheets.forEach(s => { if (s.file_id === file_id && s.auto && names[s.page_number] && !/^(page|scan|sheet)?\s*\d*$/i.test(names[s.page_number].trim())) { Object.assign(s, sheetName(names[s.page_number]), { auto: false }); n++; } }); if (n) save(pid); return n; },
    /** What is remembered about a page without counting as an edit: its size in the PDF, how it is turned on screen, where the legend sits */
    async setView(sheet_id, data) { const s = by(load().sheets, sheet_id); Object.assign(s, copy(data)); save(s.project_id); },
    async removeFile(pid, id) {
      const x = load(), f = by(x.files || [], id), ids = new Set(x.sheets.filter(s => s.file_id === id).map(s => s.id)), gone = x.markups.filter(m => ids.has(m.sheet_id));
      touch(pid); x.files = x.files.filter(v => v.id !== id); x.sheets = x.sheets.filter(s => !ids.has(s.id)); x.markups = x.markups.filter(m => !ids.has(m.sheet_id)); x.calibrations = x.calibrations.filter(c => !ids.has(c.sheet_id));
      x.items.forEach(i => { if (ids.has(i.source_sheet_id)) i.source_sheet_id = ''; });
      if (!x.sheets.some(s => s.project_id === pid)) x.sheets.push(...sheetsFor(pid, false, now()));
      log('File', id, `Removed ${f.name} and ${gone.length} markup${gone.length === 1 ? '' : 's'}`, { file: f, markups: gone }, null, pid); save(pid);
    },
    /** A printed scale, such as 1/4 inch of paper to a foot. Only right when the PDF is at full size. */
    async setPrintedScale(pid, sheet_id, inches, box = null, name = '') {
      mayEdit(pid);
      const x = load(), before = box ? null : x.calibrations.find(c => c.sheet_id === sheet_id && !c.box) || null;
      x.calibrations = x.calibrations.filter(c => c !== before);
      const c = { ...(box ? { box, name } : {}), id: uid('c'), sheet_id, units: 'ft', reference_length: 1, measured_page_distance: inches * 100, scale_ratio: 1 / (inches * 100), calibration_method: 'Printed scale, not checked against a dimension', printed: true, endpoints: [], confirmed_by: me(), confirmed_at: now() };
      x.calibrations.push(c); touch(pid); log('Scale', sheet_id, 'Chose the printed scale', before, c, pid); save(pid);
    },
    async removeScale(pid, id) { const x = load(), c = by(x.calibrations, id); touch(pid); x.calibrations = x.calibrations.filter(v => v.id !== id); log('Scale', c.sheet_id, 'Removed scale area ' + (c.name || ''), c, null, pid); save(pid); },
    async calibrate(pid, sheet_id, { points, feet, method }) {
      mayEdit(pid);
      const x = load(), G = pageOf(by(x.sheets, sheet_id)), [a, b] = points, px = Math.hypot((b[0] - a[0]) * G.w, (b[1] - a[1]) * G.h);
      if (!(px > 5) || !(feet > 0)) throw new Error('Pick two points and enter the real distance.');
      const area = BeamerMeasure.scaleAt(x.calibrations, sheet_id, a), inArea = area && area.box && (BeamerMeasure.scaleAt(x.calibrations, sheet_id, b) || {}).id === area.id;
      const before = inArea ? area : x.calibrations.find(c => c.sheet_id === sheet_id && !c.box) || null;     // a line drawn inside a scale area sets that area's scale only
      x.calibrations = x.calibrations.filter(c => c !== before);
      const c = { ...(inArea ? { box: area.box, name: area.name } : {}), id: inArea ? area.id : uid('c'), sheet_id, units: 'ft', reference_length: feet, measured_page_distance: px, scale_ratio: feet / px, calibration_method: method || 'Two points', endpoints: points, confirmed_by: me(), confirmed_at: now() };
      x.calibrations.push(c); touch(pid); log('Scale', sheet_id, 'Set the scale', before, c, pid); save(pid);
    },
    /** Sheet numbers and titles a person has checked, several at once: [{ id, sheet_number, sheet_title }] */
    async saveSheetNames(pid, list) { mayEdit(pid); const x = load(); touch(pid); list.forEach(({ id, ...d }) => { const s = by(x.sheets, id); if (s && s.project_id === pid) Object.assign(s, d, { auto: false }); }); log('Sheet', pid, `Named ${list.length} sheet${list.length > 1 ? 's' : ''} from the title blocks`, null, null, pid); save(pid); },
    async saveSheet(pid, id, data) { const s = by(load().sheets, id), b = copy(s); touch(pid); Object.assign(s, data, { auto: false }); log('Sheet', id, 'Edited sheet details', b, s, pid); save(pid); },
    /** from: the markups the caller was looking at, list: the same with its change. Only the difference is made, so a markup someone else just added stays. */
    async setMarkups(pid, list, action, from) {
      mayEdit(pid);
      if (from) {
        const was = new Map(from.map(m => [m.id, JSON.stringify(m)])), is = new Map(list.map(m => [m.id, m])), all = load().sheets.filter(s => s.project_id === pid).map(s => s.id), here = load().markups.filter(m => all.includes(m.sheet_id));
        const changed = new Map(list.filter(m => was.get(m.id) !== JSON.stringify(m)).map(m => [m.id, m]));
        list = here.filter(m => is.has(m.id) || !was.has(m.id)).map(m => { const n = changed.get(m.id); changed.delete(m.id); return n || m; }).concat([...changed.values()]);
      }
      const x = load(), ids = new Set(x.sheets.filter(s => s.project_id === pid).map(s => s.id)), before = x.markups.filter(m => ids.has(m.sheet_id));
      x.markups = x.markups.filter(m => !ids.has(m.sheet_id)).concat(copy(list));
      const was = new Map(before.map(m => [m.id, m])), is = new Map(list.map(m => [m.id, m]));
      const gone = before.filter(m => !is.has(m.id)), fresh = list.filter(m => JSON.stringify(was.get(m.id)) !== JSON.stringify(m));
      touch(pid); log('Markup', (fresh[0] || gone[0] || {}).id || '', action, gone.length ? gone : fresh.map(m => was.get(m.id) || null), fresh, pid); save(pid);
    },
    /**
     * Markups read from a PDF (beamer-bluebeam.js). own: the PDF is this takeoff's own drawing, not an edited copy.
     * A markup that is here already is changed, never doubled. Openings named in a subject become takeoff lines, to be reviewed.
     */
    async importMarks(pid, file_id, found, own, complete) {
      mayEdit(pid);
      const x = load(), sheets = new Map(x.sheets.filter(s => s.file_id === file_id).map(s => [s.page_number, s])), ids = new Set([...sheets.values()].map(s => s.id)), here = x.markups.filter(m => ids.has(m.sheet_id)), next = new Map(here.map(m => [m.id, m]));
      const count = { added: 0, changed: 0, same: 0, lines: 0 }, lines = new Map(x.items.filter(i => i.project_id === pid).map(i => [i.mark_tag.toUpperCase(), i])), fresh = [];
      const typeOf = n => /^CW/i.test(n) ? 'Curtain wall' : /^D\d/i.test(n) ? 'Entrance / door' : /^W/i.test(n) ? 'Window' : 'Storefront';
      const lineFor = (f, s) => {
        const name = f.opening ? f.opening.mark : f.type === 'count' ? f.mark || f.label : ''; if (!name) return null;
        const have = lines.get(name.toUpperCase()); if (have || !f.opening) return have || null;
        const type = typeOf(name), it = { id: uid('i'), project_id: pid, building: 'Building A', elevation: '', item_type: type, system_category: type, mark_tag: name, description: '', width: +f.opening.width.toFixed(4), height: +f.opening.height.toFixed(4), unit: 'EA', quantity: 0, glass_spec: '', frame_system: '', finish: '', source_sheet_id: s.id, dim_source: 'Bluebeam', status: 'Needs review', notes: '', horiz: 2, vert: 2, door: '' };
        lines.set(name.toUpperCase(), it); fresh.push(it); return it;
      };
      found.forEach(f => {
        const s = sheets.get(f.page); if (!s) return;
        const it = lineFor(f, s), counted = f.type === 'count', old = here.find(m => (f.id && m.id === f.id) || (m.sheet_id === s.id && ((f.nm && m.pdf_nm === f.nm) || (own && f.ref && m.pdf_ref === f.ref))));
        const data = { label: f.label || (counted && it ? it.mark_tag : ''), ...(it && counted ? { takeoff_item_id: it.id } : {}), ...(own ? { pdf_ref: f.ref } : {}), ...(f.id || !f.nm ? {} : { pdf_nm: f.nm }) };
        if (old) {
          const was = old.geometry_json.points, moved = f.points.length !== was.length || f.points.some((p, i) => Math.hypot(p[0] - was[i][0], p[1] - was[i][1]) > 3e-5);
          if (!moved && data.label === old.label && (!data.takeoff_item_id || data.takeoff_item_id === old.takeoff_item_id)) { count.same++; return; }
          next.set(old.id, { ...old, ...data, geometry_json: moved ? { points: f.points } : old.geometry_json }); count.changed++; return;
        }
        const layer = counted && it ? LAYER_FOR[it.item_type] || 'notes' : LAYERS.some(l => l[0] === f.layer) ? f.layer : 'notes';
        const m = drawings.newMarkup({ sheet_id: s.id, markup_type: f.type, layer_id: layer, geometry_json: { points: f.points }, color: counted && it ? '' : f.color || '', depth: f.depth || 0, subject: f.subject || '', from_pdf: f.by || 'PDF', ...data });
        next.set(m.id, m); count.added++;
      });
      const all = [...next.values()]; fresh.forEach(it => { it.quantity = all.filter(m => m.takeoff_item_id === it.id).length; }); count.lines = fresh.length;
      const f = own && complete && found.length ? by(x.files, file_id) : null, hide = f && !f.bare;      // every markup of this PDF is BEAMER's now, so the PDF's own are no longer drawn under them
      if (!count.added && !count.changed && !hide) return count;
      touch(pid); if (hide) f.bare = true; x.items.push(...fresh); x.markups = x.markups.filter(m => !ids.has(m.sheet_id)).concat(copy(all));
      log('Markup', file_id, `Brought in markups from a PDF: ${count.added} new, ${count.changed} changed`, null, null, pid); save(pid); return count;
    },
    newMarkup: o => ({ id: uid('m'), takeoff_item_id: '', label: '', color: '', created_by: me(), created_at: now(), ai_generated: false, verification_status: 'Verified', ...o }),
    async setLayer(pid, id, data) { if (data.color) mayEdit(pid); Object.assign(by(load().layers[pid], id), data); save(pid); },
  };

  /* ---------- TOOL LIBRARY: saved tools, for every takeoff in this browser ---------- */
  const tools = {
    live: false,
    async list() { return copy(load().tools || []); },
    async save(t) { const x = load(); x.tools = x.tools || []; if (x.tools.some(v => v.name.toLowerCase() === t.name.toLowerCase())) throw new Error('There is already a tool called ' + t.name + '.'); x.tools.push({ ...copy(t), id: uid('t') }); log('Tool', t.name, 'Saved tool ' + t.name, null, t); save(); },
    async remove(id) { const x = load(); x.tools = (x.tools || []).filter(t => t.id !== id); save(); },
  };

  /* ---------- TAKEOFF ---------- */
  const REVIEWED = ['quantity', 'width', 'height', 'unit', 'item_type', 'glass_spec', 'frame_system', 'door', 'horiz', 'vert', 'mark_tag', 'finish'];
  const takeoff = {
    live: false, layerFor: t => LAYER_FOR[t] || 'notes',
    async saveItem(pid, data, reason = '') {
      const x = load(); touch(pid);
      if (!data.id) {
        const it = { building: 'Building A', elevation: '', unit: 'EA', glass_spec: '', frame_system: '', finish: '', source_sheet_id: '', dim_source: 'Manual', notes: '', horiz: 2, vert: 2, door: '', status: 'Needs review', ...data, id: uid('i'), project_id: pid };
        it.system_category = it.item_type; x.items.push(it); log('Takeoff item', it.id, 'Added ' + it.mark_tag, null, it, pid); save(pid); return copy(it);
      }
      const it = by(x.items, data.id), b = copy(it);
      Object.assign(it, data); it.system_category = it.item_type;
      const changed = REVIEWED.filter(k => String(b[k] ?? '') !== String(it[k] ?? ''));
      ['quantity', 'width', 'height'].filter(k => changed.includes(k)).forEach(k => x.revisions.unshift({ id: uid('h'), project_id: pid, takeoff_item_id: it.id, mark: it.mark_tag, field: k, old_value: b[k], new_value: it[k], reason, changed_by: me(), changed_at: now() }));
      if (changed.length && ['Approved', 'Confirmed'].includes(it.status)) it.status = 'Needs review';   // an approved line that changes must be approved again
      log('Takeoff item', it.id, 'Edited ' + it.mark_tag, b, it, pid); save(pid); return copy(it);
    },
    async setStatus(pid, ids, status) { const x = load(); touch(pid); ids.forEach(id => { const it = by(x.items, id), b = it.status; it.status = status; if (status === 'Approved') { it.approved_by = me(); it.approved_at = now(); } log('Takeoff item', id, `${it.mark_tag}: ${status}`, b, status, pid); }); save(pid); },
    async bulk(pid, ids, field, value) { for (const id of ids) await takeoff.saveItem(pid, { id, [field]: value }, 'Bulk edit'); },
    async remove(pid, id) { const x = load(), it = by(x.items, id); touch(pid); x.items = x.items.filter(i => i.id !== id); x.markups = x.markups.filter(m => m.takeoff_item_id !== id); log('Takeoff item', id, 'Removed ' + it.mark_tag, it, null, pid); save(pid); },
    async decideChange(pid, changeId, accept) {
      const x = load(), c = by(x.compare[pid].changes, changeId);
      if (c.state !== 'Open') return;
      if (accept && c.item) { await takeoff.saveItem(pid, { ...c.item, dim_source: 'Revision ' + x.compare[pid].to, notes: c.why }); }
      else if (accept && c.field) await takeoff.saveItem(pid, { id: c.item_id, [c.field]: c.to }, 'Revision ' + x.compare[pid].to);
      c.state = accept ? 'Accepted' : 'Rejected'; touch(pid);
      log('Revision', changeId, `${c.mark}: ${c.state.toLowerCase()}`, c.from, c.to, pid); save(pid);
    },
  };

  /* ---------- VENDORS ---------- */
  const vendors = {
    live: false,
    SOURCES: ['Official quote', 'Vendor email', 'Published catalog / website', 'Historical ABCO price', 'AI research estimate'],
    async all() { const x = load(); return copy({ vendors: x.vendors, products: x.products, prices: x.prices }); },
    async save(data) {
      const x = load();
      if (data.id) { const v = by(x.vendors, data.id), b = copy(v); Object.assign(v, data); log('Vendor', v.id, 'Edited ' + v.company_name, b, v); }
      else { const v = { active: true, ...data, id: uid('v') }; x.vendors.unshift(v); log('Vendor', v.id, 'Added ' + v.company_name, null, v); }
      save();
    },
    async saveProduct(data) {
      const x = load();
      if (data.id) { const p = by(x.products, data.id), b = copy(p); Object.assign(p, data); log('Product', p.id, 'Edited ' + p.product_line, b, p); }
      else { const p = { manufacturer: '', sku_or_system: '', active: true, ...data, id: uid('q') }; x.products.push(p); log('Product', p.id, 'Added ' + p.product_line, null, p); }
      save();
    },
    async addPrice(data) {   // always a new dated record; an old price is never overwritten
      const ai = data.source_type === 'AI research estimate';
      const r = { currency: 'USD', minimum_quantity: 0, freight: 0, discount: 0, tax: '', terms: '', source_file_id: '', source_url: '', confidence: '', ...data, id: uid('r'), state: ai ? 'Pending review' : 'Active', verified_by: ai ? '' : me(), verified_at: ai ? '' : today() };
      load().prices.push(r); log('Vendor price', r.id, 'Added price', null, r); save();
    },
    async reviewPrice(id, ok) { const r = by(load().prices, id), b = copy(r); r.state = ok ? 'Active' : 'Rejected'; r.verified_by = me(); r.verified_at = today(); log('Vendor price', id, ok ? 'Approved price' : 'Rejected price', b, r); save(); },
  };

  /* ---------- PRICING (Google Sheets later) ---------- */
  const pricing = {
    live: false, LAYOUT: PRICING_LAYOUT,
    /** One takeoff line → one row of the job sheet, with the same arithmetic the job sheets use. */
    row(it, pr) {
      const r = pr.rates, W = +it.width || 0, H = +it.height || 0, q = +it.quantity || 0, isDoor = it.item_type === 'Entrance / door';
      const lf = isDoor ? 0 : (+it.horiz || 0) * W + (+it.vert || 0) * H, sf = isDoor ? 0 : W * H, hardware = +(pr.hardware[it.id] || 0);
      const doorEach = /double/i.test(it.door) ? r.double : /single/i.test(it.door) ? r.single : 0;
      const glass = sf * r.glass, frame = lf * r.frame, total = (glass + frame + doorEach) * q + hardware;
      return { type: it.mark_tag, width: W, height: H, lf, sf, glass, frame, door: it.door, qty: q, hardware, totalGlass: glass * q, totalFrame: frame * q, doorCost: doorEach * q, total, customer: total * r.multiplier, sfTotal: sf * q };
    },
    groupOf: it => ({ Storefront: 'Storefronts', 'Interior storefront': 'Storefronts', 'Curtain wall': 'Curtain walls', Window: 'Windows', 'Entrance / door': 'Doors' }[it.item_type] || 'Other'),
    async save(pid, data) { mayEdit(pid); const x = load(); const b = copy(x.pricing[pid] || null); x.pricing[pid] = { rates: { frame: 0, glass: 0, single: 0, double: 0, multiplier: 1 }, hardware: {}, workbook: null, ...x.pricing[pid], ...data }; log('Pricing', pid, 'Changed pricing inputs', b, x.pricing[pid], pid); save(pid); },
    async createWorkbook() { throw new Error('Google Sheets is not connected yet.'); },
  };

  /* ---------- AI (simulated: canned results and a plain word lookup, no model is called) ---------- */
  const SIM = Object.fromEntries(Object.entries(OPENINGS).map(([art, list]) => [art, list.map(([tag, box], i) => [tag, box, art === 'plan' ? 'Low' : tag === 'SF2' || (tag === 'W2' && i === 8) ? 'Medium' : 'High'])]));
  const ai = {
    live: false, model: 'Simulated (no AI model)',
    async suggest(pid, sheet_id) {
      mayEdit(pid);
      const x = load(), s = by(x.sheets, sheet_id), items = x.items.filter(i => i.project_id === pid);
      const inside = (m, [l, t, w, h]) => { const p = m.geometry_json.points, q = p[1] || p[0], X = (p[0][0] + q[0]) / 2 * PAGE.w, Y = (p[0][1] + q[1]) / 2 * PAGE.h; return X >= l - 20 && X <= l + w + 20 && Y >= t - 20 && Y <= t + h + 20; };
      const near = (tag, box) => x.markups.some(m => m.sheet_id === sheet_id && m.markup_type === 'count' && m.label === tag && inside(m, box));
      if (!SIM[s.art]) throw new Error('Suggestions only work on the sample drawings for now.');
      const found = SIM[s.art].filter(([tag, box]) => items.some(i => i.mark_tag === tag) && !near(tag, box));
      const add = found.map(([tag, box, confidence]) => drawings.newMarkup({ takeoff_item_id: items.find(i => i.mark_tag === tag).id, sheet_id, geometry_json: { points: corners(box) }, markup_type: 'count', layer_id: 'ai', label: tag, ai_generated: true, confidence, verification_status: 'Suggested', created_by: 'Simulated AI' }));
      x.jobs.unshift({ id: uid('j'), project_id: pid, drawing_sheet_id: sheet_id, task_type: 'Opening detection', model_provider: ai.model, status: 'Done', input_refs: [s.sheet_number], result_json: { suggested: add.length }, confidence: '', created_at: now(), reviewed_by: '', reviewed_at: '' });
      x.markups.push(...add); if (add.length) touch(pid);
      log('AI job', x.jobs[0].id, `Simulated suggestions on ${s.sheet_number}: ${add.length}`, null, null, pid); save(pid);
      return add.length;
    },
    async review(pid, ids, accept) {
      const x = load(); touch(pid);
      ids.forEach(id => { const m = by(x.markups, id), b = m.verification_status, it = x.items.find(i => i.id === m.takeoff_item_id); m.verification_status = accept ? 'Verified' : 'Rejected'; m.reviewed_by = me(); m.reviewed_at = now(); if (accept) m.layer_id = takeoff.layerFor(it && it.item_type); log('AI suggestion', id, `${m.label}: ${accept ? 'accepted' : 'rejected'}`, b, m.verification_status, pid); });
      save(pid);
    },
    /** Answers only from this project's takeoff lines and sheet list. */
    async ask(pid, q) {
      const x = load(), items = x.items.filter(i => i.project_id === pid), sheets = x.sheets.filter(s => s.project_id === pid), words = ABCO.norm(q).split(/[^a-z0-9-]+/).filter(Boolean);
      const sheetOf = it => sheets.find(s => s.id === it.source_sheet_id);
      const cite = s => s ? [{ id: s.id, text: `${s.sheet_number} ${s.sheet_title}, page ${s.page_number}` }] : [];
      const hits = items.filter(i => words.includes(ABCO.norm(i.mark_tag)));
      if (hits.length) return { text: hits.map(i => `${i.mark_tag}: ${i.description}. ${i.width} ft x ${i.height} ft, quantity ${i.quantity}, ${i.glass_spec || 'no glass spec'}. Status: ${i.status}.${i.notes ? ' Note: ' + i.notes : ''}`).join('\n'), cites: [...new Map(hits.flatMap(i => cite(sheetOf(i))).map(c => [c.id, c])).values()] };
      if (words.some(w => /^(open|missing|unresolved|confirm|issues?|conflicts?|review)$/.test(w))) {
        const o = items.filter(i => i.status !== 'Approved');
        return { text: o.length ? `${o.length} line${o.length > 1 ? 's' : ''} still need review:\n` + o.map(i => `${i.mark_tag}: ${i.notes || 'not approved yet'}`).join('\n') : 'Every line is approved.', cites: [...new Map(o.flatMap(i => cite(sheetOf(i))).map(c => [c.id, c])).values()] };
      }
      const kinds = items.filter(i => words.some(w => w.length > 3 && ABCO.norm(i.item_type).includes(w.replace(/s$/, ''))));
      if (kinds.length) return { text: `${kinds.length} line${kinds.length > 1 ? 's' : ''}, ${kinds.reduce((n, i) => n + +i.quantity, 0)} in total:\n` + kinds.map(i => `${i.mark_tag}: ${i.quantity} at ${i.width} x ${i.height} ft (${i.status})`).join('\n'), cites: [...new Map(kinds.flatMap(i => cite(sheetOf(i))).map(c => [c.id, c])).values()] };
      const sh = sheets.filter(s => words.includes(ABCO.norm(s.sheet_number)));
      if (sh.length) return { text: sh.map(s => `${s.sheet_number} is "${s.sheet_title}", scale ${s.scale_text || 'not noted'}, revision ${s.revision}.`).join('\n'), cites: sh.flatMap(cite) };
      return { text: 'Not found in this project\'s drawings or takeoff.', cites: [] };
    },
  };

  return { projects, drawings, tools, takeoff, vendors, pricing, ai, isMemoryOnly: () => memoryOnly,
    async audit() { return copy(load().audit); }, reset() { db = seed(); save(); } };
})();
