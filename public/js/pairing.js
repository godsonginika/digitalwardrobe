/* Occasion filters and pairing rules. Pure functions, no DOM code.
   Two guardrails are hard: at most one bold piece, and at most one colour
   family beyond the neutrals. Everything else, sporty pieces and occasion tags
   included, only moves an outfit up or down the ranking. */
{
const s = W.state, SLOTS = W.SLOTS;
const OCCASIONS = W.OCCASIONS = { office: 'Office', church: 'Church', impromptu: 'Impromptu' };
const FORMALITY = W.FORMALITY = ['sporty', 'casual', 'smart-casual', 'formal']; // one step apart each
W.STATEMENTS = ['neutral', 'bold'];
/* name: [swatch, family]. null = plain neutral, 'earth' = warm neutral. Both mix freely. */
const COLORS = W.COLORS = {
  black: ['#0c0c0f', null], white: ['#f7f7f5', null], 'off-white': ['#ebe5d6', null], charcoal: ['#4a4b54', null], grey: ['#94959d', null], navy: ['#2c3f73', null],
  brown: ['#75492d', 'earth'], tan: ['#b98553', 'earth'], beige: ['#d8c6a6', 'earth'], khaki: ['#bda878', 'earth'],
  blue: ['#4f83c9', 'blue'], green: ['#2f7a52', 'green'], red: ['#cf3a34', 'warm'], burgundy: ['#7a2338', 'warm'], orange: ['#e07b2e', 'warm'], yellow: ['#e6bd3c', 'warm'],
  pink: ['#e08fae', 'pink'], purple: ['#7a56a8', 'purple'],
};
/* aim: how dressed up the occasion is on the FORMALITY scale (0 sporty to 3 formal).
   One piece a step off the aim costs nothing, so no single garment always wins.
   pull: how strongly it matters beyond that. mix: cost of pieces 0, 1, 2 or 3 steps apart. */
const SETTINGS = {
  office: { tag: 12, aim: 2, pull: 14, mix: [0, 0, 13, 27] },
  church: { tag: 12, aim: 3, pull: 16, mix: [0, 2, 14, 30] },
  impromptu: { tag: 8, aim: 1, pull: 9, mix: [0, 0, 6, 14] },
};
/* Settles ties the same way every time, but differently from day to day */
const tie = text => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); return ((h ^ h >>> 13) >>> 0) / 4294967296 * 4; };
const RECENT = { top: 7, bottom: 4, shoes: 1.5 }, WINDOW = 7;

/* Nothing is typed in: colour is read from the photo, the rest from the file name */
const KINDS = [
  ['sporty', /jersey|jogger|track|sport|gym|running|trainer|football|\bshorts?\b/i],
  ['casual', /t[\s-]?shirt|\btees?\b|round[\s-]?neck|jean|denim|sneaker|hoodie|slide|sandal|sweatshirt/i],
  ['formal', /oxford|derby|brogue|suit|blazer|formal|dress shoe|trouser|senator|kaftan|agbada|native/i],
  ['smart-casual', /polo|chino|khaki|loafer|shirt|button|knit|cardigan|boot/i],
];
const FITS = { formal: ['office', 'church'], 'smart-casual': ['office', 'church', 'impromptu'], casual: ['impromptu'], sporty: ['impromptu'] };
W.meta = i => {
  const kind = KINDS.find(([, re]) => re.test(i.name))?.[0], formality = FORMALITY.includes(i.formality) ? i.formality : kind || 'smart-casual';
  return { ...i, formality, occasions: i.occasions?.length ? i.occasions : FITS[formality], primary_color: COLORS[i.primary_color] ? i.primary_color : 'grey', statement: i.statement || (/jersey|chunky|graphic|print|pattern/i.test(i.name) ? 'bold' : 'neutral') };
};
const nameColor = (r, g, b) => {
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), c = hi - lo, l = (hi + lo) / 510;
  const h = !c ? 0 : 60 * (hi === r ? ((g - b) / c + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4), warm = h >= 15 && h < 65;
  if (l < .13) return 'black';
  if (c < 26) return l > .9 ? 'white' : l > .8 ? (warm && c > 10 ? 'off-white' : 'white') : l > .42 ? 'grey' : l > .2 ? 'charcoal' : 'black';
  if (h >= 195 && h < 260) return l < .32 ? 'navy' : 'blue';
  if (warm) { const rich = c / 255 / (1 - Math.abs(2 * l - 1) || 1); if (rich > .75 && l > .42) return h < 42 ? 'orange' : 'yellow'; return l < .36 ? 'brown' : l < .56 ? 'tan' : l < .72 ? 'khaki' : 'beige'; }
  if (h < 15 || h >= 335) return l < .27 ? 'burgundy' : l > .7 ? 'pink' : 'red';
  return h < 195 ? 'green' : h < 295 ? 'purple' : 'pink';
};
/* canvas -> {primary_color, accent_color, statement} */
W.readColors = canvas => {
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), m = .25; // the middle of the photo, away from the background
  x.drawImage(canvas, canvas.width * m, canvas.height * m, canvas.width * (1 - 2 * m), canvas.height * (1 - 2 * m), 0, 0, n, n);
  const p = x.getImageData(0, 0, n, n).data, count = {}; let all = 0;
  x.drawImage(canvas, 0, 0, n, n); const e = x.getImageData(0, 0, n, n).data, back = [0, 1, 2].map(k => (e[k] + e[(n - 1) * 4 + k]) / 2); // top corners = backdrop, ignored below
  const skip = i => Math.hypot(p[i] - back[0], p[i + 1] - back[1], p[i + 2] - back[2]) < 14;
  let ink = 0; for (let i = 0; i < p.length; i += 4) if (!skip(i)) ink++;
  const plain = ink < n * n * .12; // clothes and backdrop look alike: count everything
  for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 200 && (plain || !skip(i))) { const k = nameColor(p[i], p[i + 1], p[i + 2]); count[k] = (count[k] || 0) + 1; all++; }
  const top = Object.entries(count).sort((a, b) => b[1] - a[1]), primary = top[0]?.[0] || 'grey', fam = k => COLORS[k][1], strong = k => fam(k) && fam(k) !== 'earth';
  const accent = top.slice(1).find(([k, v]) => v > all * .15 && (fam(k) !== fam(primary) || strong(k)))?.[0] || null;
  const loud = ['red', 'orange', 'yellow', 'pink', 'purple'].includes(primary) || (accent && strong(accent) && strong(primary) && fam(accent) !== fam(primary));
  return { primary_color: primary, accent_color: accent, statement: loud ? 'bold' : null };
};
const hues = i => [i.primary_color, i.accent_color].map(c => COLORS[c]?.[1]).filter(f => f && f !== 'earth');
const earth = i => COLORS[i.primary_color]?.[1] === 'earth';

/* The guardrails: [] when three pieces go together, else the reasons they clash */
const clashes = trio => {
  const out = [], bold = trio.filter(i => i.statement === 'bold'), strong = f => f && f !== 'earth', fam = new Set(trio.flatMap(hues));
  const names = [...new Set(trio.flatMap(i => [i.primary_color, i.accent_color]).filter(c => strong(COLORS[c]?.[1])))];
  if (bold.length > 1) out.push({ rule: 'bold', text: `${bold.length} bold pieces` });
  if (fam.size > 1) out.push({ rule: 'color', text: `${names.join(' and ')} together` });
  return out;
};
W.check = o => { const trio = SLOTS.map(c => W.item(o[c])); return trio.every(Boolean) ? clashes(trio.map(W.meta)) : []; };

/* Penalty for items planned or worn close to the day being dressed */
const recency = day => {
  const out = {};
  for (let g = -WINDOW; g <= WINDOW; g++) {
    const d = g && s.days[W.shift(day, g)]; if (!d) continue;
    for (const c of SLOTS) { const id = W.piece(d, c)?.id; if (id) out[id] = Math.max(out[id] || 0, RECENT[c] * (WINDOW + 1 - Math.abs(g)) / WINDOW); }
  }
  return out;
};
const score = (trio, occasion, recent, day) => {
  const set = SETTINGS[occasion], lv = trio.map(i => FORMALITY.indexOf(i.formality)), n = trio.length;
  const spread = Math.max(...lv) - Math.min(...lv), avg = lv.reduce((a, b) => a + b) / n;
  let v = 50 - set.pull * Math.max(0, Math.abs(avg - set.aim) - .35) - set.mix[spread];
  if (trio[0].primary_color === trio[1].primary_color) v -= 6; // top and bottom should stand apart
  for (const i of trio) v += (i.occasions?.includes(occasion) ? set.tag : 0) - (recent[i.id] || 0) + tie(occasion + day + i.id);
  if (!trio.some(i => !COLORS[i.primary_color][1] || earth(i))) v -= 8; // no neutral to anchor it
  if (trio.filter(earth).length > 1) v += 2;                            // warm tones echo each other
  return v;
};
/* The first idea takes its bottom, top and shoes in turn, so no all-rounder leads
   every day. Only pieces scoring close to the best join in, and styles alternate. */
const NEAR = 9;
const dayNumber = k => { const [y, m, d] = k.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const APART = { top: 5, bottom: 2, shoes: 1 }; // days before a piece may lead again
const inTurn = (pairs, slot, count, day) => {
  const used = new Set();
  for (let g = -APART[SLOTS[slot]]; g <= APART[SLOTS[slot]]; g++) { const d = g && s.days[W.shift(day, g)], id = d && W.piece(d, SLOTS[slot])?.id; if (id) used.add(id); }
  const best = new Map(), groups = {}, turn = [];
  for (const p of pairs) { const i = p.trio[slot]; if (!best.has(i.id) || p.fair > best.get(i.id).v) best.set(i.id, { v: p.fair, i }); }
  const top = Math.max(...[...best.values()].map(x => x.v));
  const good = [...best.values()].filter(x => x.v > top - NEAR), rested = good.filter(x => !used.has(x.i.id));
  (rested.length ? rested : good).sort((a, b) => a.i.id < b.i.id ? -1 : 1).forEach(x => (groups[x.i.formality] ||= []).push(x.i.id));
  for (const g of Object.values(groups)) g.forEach((id, k) => turn.push([(k + .5) / g.length, id])); // spread each style evenly
  turn.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
  const id = turn[count % turn.length][1];
  return pairs.filter(p => p.trio[slot].id === id);
};
const leadPair = (all, day, occasion) => {
  const sharp = all.filter(p => FORMALITY.indexOf(p.trio[1].formality) >= 2), n = dayNumber(day) + (occasion === 'church' ? 2 : 0); // church runs two ahead of office
  const pool = occasion !== 'impromptu' && sharp.length ? sharp : all; // jeans can follow, not lead, at work or church
  return inTurn(inTurn(inTurn(pool, 1, n, day), 0, n, day), 2, n, day).reduce((a, b) => b.v > a.v ? b : a);
};

/* occasion, day -> {options: [{top, bottom, shoes}], reason}
   Up to six, each with a different top and bottom pair. Same input, same answer. */
W.options = (occasion, day, max = 6) => {
  const [tops, bottoms, shoes] = SLOTS.map(c => W.items(c).map(W.meta)), recent = recency(day), blocked = { bold: 0, color: 0 }; let pairs = [];
  for (const t of tops) for (const b of bottoms) {
    const fits = [];
    for (const f of shoes) {
      const trio = [t, b, f], bad = clashes(trio);
      if (bad.length) { bad.forEach(x => blocked[x.rule]++); continue; }
      const v = score(trio, occasion, recent, day);
      fits.push({ trio, v, fair: v - trio.reduce((n, i) => n + tie(occasion + day + i.id), 0) });
    }
    pairs.push(...fits.sort((x, y) => y.fair - x.fair).slice(0, 5)); // several shoes per pair, so one can't win them all
  }
  const sporty = p => p.trio.some(i => i.formality === 'sporty');
  /* Each next outfit should look different from the ones before it */
  const repeat = occasion === 'impromptu' ? [14, 9, 5] : [14, 7, 6], used = {}, picked = [];
  const value = p => p.v - p.trio.reduce((n, i, k) => n + (used[i.id] || 0) * repeat[k], 0);
  const lead = pairs.length ? leadPair(pairs, day, occasion) : null;
  while (picked.length < max && pairs.length) {
    let at = pairs.reduce((m, p, k) => value(p) > value(pairs[m]) ? k : m, 0);
    if (occasion === 'impromptu' && picked.length === max - 1 && !picked.some(sporty) && pairs.some(sporty))
      at = pairs.reduce((m, p, k) => sporty(p) && (m < 0 || value(p) > value(pairs[m])) ? k : m, -1);
    if (!picked.length) at = pairs.indexOf(lead);
    const p = pairs[at]; picked.push(p);
    pairs = pairs.filter(q => q.trio[0] !== p.trio[0] || q.trio[1] !== p.trio[1]);
    p.trio.forEach(i => { used[i.id] = (used[i.id] || 0) + 1; });
  }
  const reason = picked.length ? '' : blocked.bold >= blocked.color ? 'Every match has two bold pieces. Add something plainer.' : 'Every match mixes two strong colours. Add something in a neutral colour.';
  return { reason, options: picked.map(p => ({ top: p.trio[0].id, bottom: p.trio[1].id, shoes: p.trio[2].id })) };
};

/* An item without a photo yet is drawn in its own colours */
const drawn = {};
W.placeholder = i => {
  const a = COLORS[i.primary_color]?.[0] || '#8b8c96', b = COLORS[i.accent_color]?.[0] || a, k = i.category + a + b;
  return drawn[k] ||= W.draw[i.category](a, b);
};
}
