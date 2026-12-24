/* Photos are stored exactly as uploaded: the same file, never cropped, cut out or
   recoloured. A smaller copy of the whole photo is kept beside it so that screens
   showing many items stay quick. */
{
const TAKES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], SMALL = 1000;
const draw = (img, max) => {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c;
};
const blob = (c, type) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Could not read that photo')), type, .92));
/* file -> {original, preview, canvas} */
W.readPhoto = async file => {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const canvas = draw(img, SMALL), clear = file.type !== 'image/jpeg' && TAKES.includes(file.type); // may be transparent
    return { canvas, preview: await blob(canvas, clear ? 'image/webp' : 'image/jpeg'),
      original: TAKES.includes(file.type) ? file : await blob(draw(img, 6000), 'image/jpeg') }; // storage can't hold other formats, such as HEIC
  } finally { URL.revokeObjectURL(url); }
};
/* The photo's own backdrop: STOPS colours down its left edge, then down its right */
const STOPS = 7;
const readBackdrop = c => {
  const { width: w, height: h } = c, x = c.getContext('2d'), strip = Math.max(1, Math.round(w * .015));
  return [0, w - strip].flatMap(left => {
    const d = x.getImageData(left, 0, strip, h).data;
    return Array.from({ length: STOPS }, (_, n) => {
      const mid = n / (STOPS - 1) * (h - 1), px = [];
      for (let y = Math.max(0, Math.round(mid - h * .02)); y <= Math.min(h - 1, mid + h * .02); y++) for (let k = 0; k < strip; k++) { const i = (y * strip + k) * 4; if (d[i + 3] > 200) px.push([d[i], d[i + 1], d[i + 2]]); }
      return px.length ? '#' + [0, 1, 2].map(n => px.map(p => p[n]).sort((a, b) => a - b)[px.length >> 1].toString(16).padStart(2, '0')).join('') : '#ffffff';
    });
  });
};
const rgb = h => [1, 3, 5].map(n => parseInt(h.slice(n, n + 2), 16));
const at = (stops, y) => { const p = Math.min(1, Math.max(0, y)) * (STOPS - 1), n = Math.min(STOPS - 2, p | 0), a = rgb(stops[n]), b = rgb(stops[n + 1]); return a.map((v, k) => v + (b[k] - v) * (p - n)); };
/* Where the item sits in its photo: [left, top, right, bottom, photo shape], as fractions */
const readBox = (c, bg) => {
  const n = 160, s = document.createElement('canvas'); s.width = s.height = n;
  const x = s.getContext('2d'); x.drawImage(c, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n).data, cols = new Array(n).fill(0), rows = new Array(n).fill(0), L = bg.slice(0, STOPS), R = bg.slice(STOPS);
  for (let y = 0; y < n; y++) {
    const l = at(L, y / (n - 1)), r = at(R, y / (n - 1));
    for (let q = 0; q < n; q++) { const i = (y * n + q) * 4, f = q / (n - 1); if (d[i + 3] > 60 && Math.hypot(...[0, 1, 2].map(k => d[i + k] - l[k] - (r[k] - l[k]) * f)) > 22) { cols[q]++; rows[y]++; } }
  }
  const ends = a => [a.findIndex(v => v > n * .03), n - 1 - [...a].reverse().findIndex(v => v > n * .03)], [x0, x1] = ends(cols), [y0, y1] = ends(rows), whole = [0, 0, 1, 1];
  const box = x0 < 0 || y0 < 0 || (x1 - x0) * (y1 - y0) < n * n * .06 ? whole : [x0 / n, y0 / n, (x1 + 1) / n, (y1 + 1) / n];
  return [...box, c.width / c.height].map(v => +v.toFixed(3));
};
const HEX = /^#[0-9a-f]{6}$/;
const known = i => i?.image && Array.isArray(i.bg) && i.bg.length === STOPS * 2 && i.bg.every(c => HEX.test(c)) && Array.isArray(i.box) && i.box.length === 5 && i.box.every(Number.isFinite);
/* The photo's backdrop, continued to the sides */
W.backdrop = i => {
  if (!known(i)) return '#fff';
  const side = s => `linear-gradient(${s.join()})`;
  return `${side(i.bg.slice(0, STOPS))} 0 0/50.5% 100% no-repeat,${side(i.bg.slice(STOPS))} 100% 0/50% 100% no-repeat`;
};
/* Big view: scale the photo until the item itself fills its cell, whatever shape the
   cell is (cqh and cqw are the cell's height and width). Only blank backdrop runs off
   the edges; the photo itself is untouched. tight also trims it for the 3D card. */
const FILL = 94;
const placed = i => { const [x0, y0, x1, y1, shape] = i.box; return { h: `height:min(${(FILL / (y1 - y0)).toFixed(2)}cqh,${(FILL / ((x1 - x0) * shape)).toFixed(2)}cqw)`, x: (-(x0 + x1) * 50).toFixed(2) + '%', y: (-(y0 + y1) * 50).toFixed(2) + '%' }; };
W.closeUp = (i, tight) => {
  if (!known(i)) return '';
  const p = placed(i), [x0, y0, x1, y1] = i.box, off = n => Math.max(0, n * 100 - 2).toFixed(2) + '%';
  return `position:absolute;inset:auto;left:50%;top:50%;width:auto;max-width:none;${p.h};translate:${p.x} ${p.y}` + (tight ? `;clip-path:inset(${off(y0)} ${off(1 - x1)} ${off(1 - y1)} ${off(x0)} round 10px)` : '');
};
W.behind = i => known(i) ? `<i class="behind" style="${placed(i).h};translate:0 ${placed(i).y};background:${W.backdrop(i)}"></i>` : '';
/* What shows where the photo itself has run out: its top colour above, its bottom colour below */
W.tone = i => known(i) ? `linear-gradient(${i.bg[0]} 50%,${i.bg[STOPS - 1]} 50%)` : '#fff';
W.panel = i => known(i) ? `linear-gradient(100deg,${i.bg[STOPS >> 1]},${i.bg[STOPS + (STOPS >> 1)]})` : '#fff';
const measure = canvas => { const bg = readBackdrop(canvas); return { bg, box: readBox(canvas, bg) }; };
/* Photos added by an earlier version: measure them once from the stored copy */
W.measureOld = async () => {
  const found = [];
  for (const i of W.own()) if (i.image && !known(i)) try {
    const r = await fetch(W.store.imageUrl(i.preview || i.image)); if (!r.ok) continue;
    found.push([i.id, i.image, measure((await W.readPhoto(await r.blob())).canvas)]);
  } catch { /* shown whole, on white */ }
  for (const [id, image, m] of found) { const now = W.state.items[id]; if (now?.image === image) W.save('items', id, { ...now, ...m }); }
};
W.shrink = async file => {
  const url = URL.createObjectURL(file);
  try { const img = new Image(); img.src = url; await img.decode(); for (const max of [4000, 3000, 2000]) { const b = await blob(draw(img, max), 'image/jpeg'); if (b.size < 4.2e6 || max === 2000) return b; } } finally { URL.revokeObjectURL(url); }
};
/* Upload both; returns the fields an item keeps */
W.storePhoto = async file => {
  const p = await W.readPhoto(file), image = await W.store.addImage(p.original), preview = await W.store.addImage(p.preview);
  return { image, preview, ...W.readColors(p.canvas), ...measure(p.canvas) };
};
W.dropPhoto = i => { for (const id of [i?.image, i?.preview]) if (id) W.store.removeImage(id)?.catch?.(() => {}); };
}
