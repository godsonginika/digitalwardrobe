/* Pairing rules. Pure functions, no DOM code.
   Every item gets an equal turn, for every occasion. Two guardrails are hard: at most
   one bold piece, and at most one colour family beyond the neutrals. Matching styles is
   only a tie-breaker. Un-ticking an occasion on an item keeps it out unless nothing else fits. */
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

/* Same input, same answer: a fixed shuffle of the wardrobe */
const shuffle = text => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); return ((h ^ h >>> 13) >>> 0) / 4294967296; };
const dayNumber = k => { const [y, m, d] = k.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const IDEAS = 6, CYCLE = 42; // days before the turn-taking starts afresh
const APART = { top: 5, bottom: 2, shoes: 1 }; // days to leave between wearing a piece again
const AVOID = 1000, STYLE = .3, SAME_COLOR = .5; // the last two are small beside one turn

/* Deals out ideas like cards. Every day hands out six per occasion, always starting from
   the pieces that have had the fewest turns, so over a few weeks all come up equally.
   First ideas are counted separately, because those are the ones seen most. */
const deal = (day, wanted) => {
  const items = SLOTS.map(c => W.items(c).map(W.meta).map(i => ({ i, turns: 0, firsts: 0, last: -99, order: shuffle(i.id), level: FORMALITY.indexOf(i.formality) })));
  const near = SLOTS.map(c => { const ids = new Set(); for (let g = -APART[c]; g <= APART[c]; g++) { const d = g && s.days[W.shift(day, g)], id = d && W.piece(d, c)?.id; if (id) ids.add(id); } return ids; });
  /* What you really planned or wore in the last six weeks decides who goes first today */
  const worn = {}; for (let g = 1; g <= CYCLE; g++) { const p = s.days[W.shift(day, -g)]; if (p) for (const c of SLOTS) { const id = W.piece(p, c)?.id; if (id) worn[id] = (worn[id] || 0) + 1; } }
  const any = Object.keys(worn).length > 0, end = dayNumber(day) % CYCLE, fits = new Map(), names = Object.keys(OCCASIONS), out = [];
  const ok = (t, b, f) => { const k = t.i.id + b.i.id + f.i.id; if (!fits.has(k)) fits.set(k, !clashes([t.i, b.i, f.i]).length); return fits.get(k); };
  for (let d = 0; d <= end; d++) names.forEach((occasion, o) => {
    const today = d === end, seen = new Set();
    for (let n = 0; n < IDEAS; n++) {
      /* Lower comes first */
      const cost = (x, slot) => (n ? x.turns : x.firsts * (today && any ? .5 : 3) + (d === x.last ? 20 : d - x.last <= (slot ? 1 : 2) ? 4 : 0) + x.turns / 9)
        + (today ? (worn[x.i.id] || 0) * (n ? .5 : 6) : 0)
        + (x.i.occasions.includes(occasion) ? 0 : AVOID) + (today && near[slot].has(x.i.id) ? (n ? 2 : 20) : 0) + x.order * .2;
      const ranked = items.map((list, slot) => list.map(x => [cost(x, slot), x]).sort((a, b) => a[0] - b[0]));
      let best = null;
      for (const [ct, t] of ranked[0]) {
        if (best && ct >= best.v) break;
        for (const [cb, b] of ranked[1]) {
          if (best && ct + cb >= best.v) break;
          if (seen.has(t.i.id + b.i.id)) continue;
          for (const [cf, f] of ranked[2]) {
            if (best && ct + cb + cf >= best.v) break;
            const spread = Math.max(t.level, b.level, f.level) - Math.min(t.level, b.level, f.level);
            const v = ct + cb + cf + spread * STYLE + (t.i.primary_color === b.i.primary_color ? SAME_COLOR : 0);
            if ((!best || v < best.v) && ok(t, b, f)) best = { v, trio: [t, b, f] };
          }
        }
      }
      if (!best) break;
      best.trio.forEach(x => { x.turns++; if (!n) { x.firsts++; x.last = d; } });
      seen.add(best.trio[0].i.id + best.trio[1].i.id);
      if (today && occasion === wanted) out.push(best.trio.map(x => x.i));
    }
  });
  return out;
};

/* occasion, day -> {options: [{top, bottom, shoes}], reason}
   Up to six, each with a different top and bottom pair. */
W.options = (occasion, day) => {
  const found = W.complete() ? deal(day, occasion) : [];
  return { reason: found.length ? '' : 'Everything here clashes. Add something plain in a neutral colour.', options: found.map(([t, b, f]) => ({ top: t.id, bottom: b.id, shoes: f.id })) };
};

/* An item without a photo yet is drawn in its own colours */
const drawn = {};
W.placeholder = i => {
  const a = COLORS[i.primary_color]?.[0] || '#8b8c96', b = COLORS[i.accent_color]?.[0] || a, k = i.category + a + b;
  return drawn[k] ||= W.draw[i.category](a, b);
};
}
