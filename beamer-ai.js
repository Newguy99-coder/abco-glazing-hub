// BEAMER — the Hub's shared AI. Everything goes through the Hub's own server (action "ai"); no key is ever in this file or in the browser.
// Drafts and research only: nothing here changes a takeoff, a price or a quantity.
window.BeamerAI = (() => {
  const A = ABCO, OFF = { ready: false, web: false, privateOk: false, left: 0 }; let last = null, at = 0;
  const said = e => new Error(String(e && e.message || e).replace(/^AI_[A-Z]+:\s*/, ''));
  /** What is set up. An older Hub without the AI action counts as not set up. */
  async function can(fresh) { if (!fresh && last && Date.now() - at < 60000) return last; try { last = { ...OFF, ...await A.apiPost('ai', { op: 'can' }) }; } catch (e) { last = OFF; } at = Date.now(); return last; }
  const call = async data => { try { return await A.apiPost('ai', data); } catch (e) { last = null; throw said(e); } };
  const cut = (s, n) => String(s || '').trim().slice(0, n);
  /** Web search. Only the product itself may be in it: never a job, a customer or a price of ours. */
  const research = about => { const a = {}; ['product', 'size', 'glass', 'finish', 'region'].forEach(k => { if (about[k]) a[k] = cut(about[k], 120); }); return call({ op: 'research', question: cut(`Current price range and lead time for ${a.product}`, 500), about: a }); };
  const rfi = d => call({ op: 'rfi', takeoff: d.takeoff, sheet: cut(d.sheet, 80), marks: d.marks.slice(0, 40).map(m => ({ label: cut(m.label, 40), size: cut(m.size, 60), note: cut(m.note, 400) })), question: cut(d.question, 2000) });
  return { can, research, rfi };
})();
