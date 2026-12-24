/* State, saved data and the outfit logic. No DOM code in this file.
   Saved collections:
     items/{id}         {category: 'top'|'bottom'|'shoes', name, image, preview, added, bg, box,
                         formality, occasions, primary_color, accent_color, statement}
     outfits/{id}       {top, bottom, shoes, names, added}
     days/{YYYY-MM-DD}  {top, bottom, shoes, names, worn, locked}
   top/bottom/shoes are item ids (or null). names keeps what each piece was
   called, so a plan can name, and later match, an item that isn't here.     */
{
const CATS = W.CATS = { top: 'Tops', bottom: 'Bottoms', shoes: 'Shoes' };
const SLOTS = W.SLOTS = Object.keys(CATS);
W.uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* Dates are local YYYY-MM-DD keys, so a plan never slides across time zones */
const key = W.key = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
const date = W.date = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
W.shift = (k, n) => { const d = date(k); d.setDate(d.getDate() + n); return key(d); };
W.today = () => key(new Date());
W.monthDays = m => { const [y, n] = m.split('-').map(Number); return Array.from({ length: new Date(y, n, 0).getDate() }, (_, i) => key(new Date(y, n - 1, i + 1))); };

const s = W.state = {
  items: {}, outfits: {}, days: {},
  ready: false, view: 'today', day: W.today(), month: W.today().slice(0, 7),
  draft: { top: null, bottom: null, shoes: null }, turn: null, upload: null,
};
const subs = [];
W.subscribe = fn => subs.push(fn);
W.set = patch => { Object.assign(s, patch); subs.forEach(fn => fn(Object.keys(patch))); };

/* Selectors */
W.own = cat => Object.entries(s.items).map(([id, i]) => ({ id, ...i })).filter(i => !cat || i.category === cat).sort((a, b) => (b.added || 0) - (a.added || 0));
W.items = W.own;
W.item = id => s.items[id] && { id, ...s.items[id] };
W.src = (i, full) => (i.image && W.store?.imageUrl(full ? i.image : i.preview || i.image)) || W.placeholder(i);
/* The item in one slot of a plan: by id, else by the name it was planned under */
W.piece = (o, c) => W.item(o[c]) || (o.names?.[c] ? W.byName(c, o.names[c]) : undefined);
W.pick = o => Object.fromEntries(SLOTS.map(c => [c, W.piece(o, c)?.id ?? null]));
W.record = o => ({ ...W.pick(o), names: Object.fromEntries(SLOTS.map(c => [c, W.piece(o, c)?.name || o.names?.[c] || ''])) });
W.same = (a, b) => SLOTS.every(c => a?.[c] === b?.[c]);
W.fixDraft = () => { for (const c of SLOTS) if (!W.items(c).some(i => i.id === s.draft[c])) s.draft[c] = W.items(c)[0]?.id ?? null; };
W.complete = () => SLOTS.every(c => W.items(c).length);
/* Show a day: its plan if it has one, else whatever was in the mirror already */
W.show = day => { const p = s.days[day], d = p ? W.pick(p) : {}; W.set({ day, turn: null, draft: Object.fromEntries(SLOTS.map(c => [c, d[c] || s.draft[c]])) }); };

/* Schedule import. Names match whatever their case, spacing or punctuation. */
const plain = W.plain = v => String(v ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
W.byName = (cat, name) => { const n = plain(name); return n ? W.items(cat).find(i => plain(i.name) === n) : undefined; };
const FIELDS = { top: ['top', 'tops'], bottom: ['bottom', 'bottoms'], shoes: ['shoes', 'shoe', 'footwear'] };
const readDate = v => {
  const m = /^\s*(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(v ?? ''); if (!m) return null;
  const d = new Date(+m[1], m[2] - 1, +m[3]);
  return d.getMonth() === m[2] - 1 && d.getDate() === +m[3] ? key(d) : null;
};
/* Pasted text -> {rows} or {error}. Accepts a bare array, or one inside code
   fences, chat text or an object, and forgives curly quotes and extra commas. */
W.readRows = text => {
  const start = text.search(/\[\s*\{/), end = text.lastIndexOf(']');
  if (start < 0 || end < start) return { error: 'No list found. Paste the whole JSON array, from [ to ].' };
  const raw = text.slice(start, end + 1);
  for (const f of [x => x, x => x.replace(/[\u201c\u201d]/g, '"').replace(/,(\s*[\]}])/g, '$1')]) { try { return { rows: JSON.parse(f(raw)) }; } catch { /* try the next form */ } }
  return { error: "This isn't valid JSON. Ask Gemini to return only the JSON array, then paste it again." };
};
/* text -> {days, missing: [{cat, name, days}], skipped: [text], worn: [dates],
   locked: [dates]} or {error}. Locked days are kept unless replaceLocked is true. */
W.parseSchedule = (text, replaceLocked) => {
  const { rows, error } = W.readRows(text); if (error) return { error };
  const days = {}, skipped = [], worn = [], locked = [], missing = new Map();
  rows.forEach((row, n) => {
    const low = Object.fromEntries(Object.entries(row && typeof row === 'object' ? row : {}).map(([k, v]) => [k.trim().toLowerCase(), v]));
    const k = readDate(low.date);
    if (!k) return skipped.push(`Entry ${n + 1}: no valid date (use YYYY-MM-DD)`);
    const names = Object.fromEntries(SLOTS.map(c => [c, String(FIELDS[c].map(f => low[f]).find(v => v != null) ?? '').trim().slice(0, 80)]));
    if (!SLOTS.some(c => names[c])) return skipped.push(`${k}: no clothes listed`);
    if (days[k]) skipped.push(`${k}: listed twice, using the last one`);
    days[k] = { ...Object.fromEntries(SLOTS.map(c => [c, W.byName(c, names[c])?.id ?? null])), names, worn: false, locked: true };
  });
  for (const k of Object.keys(days)) {
    if (s.days[k]?.worn) { worn.push(k); delete days[k]; } // keep history
    else if (s.days[k]?.locked) { locked.push(k); if (!replaceLocked) delete days[k]; }
  }
  for (const d of Object.values(days)) for (const c of SLOTS) if (d.names[c] && !d[c]) {
    const id = c + plain(d.names[c]), m = missing.get(id) || { cat: c, name: d.names[c], days: 0 };
    m.days++; missing.set(id, m);
  }
  return { days, skipped, worn, locked, missing: [...missing.values()] };
};
/* What to paste into Gemini so it answers with names that match */
W.brief = month => {
  const days = W.monthDays(month), last = days.at(-1), first = days.find(k => k >= W.today()) || days[0];
  return `Plan my outfits for every day from ${first} to ${last}. Use only these items, and copy each name exactly, without the notes after the | sign. Use at most one bold piece in an outfit, and don't mix two strong colours. Use every item about equally often, casual and dressy alike.\n\n`
    + SLOTS.map(c => `${CATS[c]}:\n${W.items(c).map(W.meta).map(i => `- ${i.name} | ${i.formality}, ${[i.primary_color, i.accent_color].filter(Boolean).join(' and ')}, ${i.statement}`).join('\n')}`).join('\n\n')
    + `\n\nReply with only a JSON array in this format:\n[{"date": "${first}", "top": "...", "bottom": "...", "shoes": "..."}]`;
};

/* Saving: the screen changes at once. Writes run in four lanes, so a month
   imports quickly while one document's writes stay in order. An unconfirmed write stays on top of whatever the store reports meanwhile. */
const server = { items: {}, outfits: {}, days: {} }, waiting = new Map();
const lanes = Array(4).fill(Promise.resolve());
const merge = coll => {
  const out = { ...server[coll] };
  for (const w of waiting.values()) if (w.coll === coll) { if (w.doc) out[w.id] = w.doc; else delete out[w.id]; }
  W.set({ [coll]: out });
};
W.save = (coll, id, doc) => {
  const path = coll + '/' + id, w = { coll, id, doc };
  waiting.set(path, w); merge(coll);
  const lane = [...path].reduce((n, c) => n + c.charCodeAt(), 0) % lanes.length;
  const job = (W.store?.together ? Promise.resolve() : lanes[lane]).then(async () => {
    try {
      if (!W.store) throw new Error('Storage is not available');
      await (doc ? W.store.put(coll, id, doc) : W.store.remove(coll, id));
      if (doc) server[coll][id] = doc; else delete server[coll][id];
      return true;
    } catch (e) {
      W.lastError = e; W.onSaveError?.(e); return false;
    } finally {
      if (waiting.get(path) === w) { waiting.delete(path); merge(coll); }
    }
  });
  return lanes[lane] = job; // resolves true once saved
};
W.connect = async () => {
  W.store = await W.openStorage();
  await Promise.all(Object.keys(server).map(coll => new Promise((ok, no) =>
    W.store.watch(coll, docs => { server[coll] = { ...docs }; merge(coll); ok(); }, e => { no(e); if (s.ready) W.onLost?.(); }))));
  W.set({ ready: true });
};
}
