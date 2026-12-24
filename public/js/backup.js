/* One file holding every item, photo and planned day, to keep safe or to move to
   another copy of the app. */
{
const s = W.state, ID = /^[\w-]{1,80}$/;
const toData = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
const toBlob = data => { const [head, body] = data.split(','), raw = atob(body), b = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i); return new Blob([b], { type: /^data:(image\/(?:jpeg|png|webp|gif))/.exec(head)[1] }); };

W.makeBackup = async tell => {
  const images = {}, ids = [...new Set(W.own().flatMap(i => [i.image, i.preview]).filter(Boolean))];
  for (const [n, id] of ids.entries()) {
    tell(n + 1, ids.length);
    const r = await fetch(W.store.imageUrl(id)); if (!r.ok) throw new Error('A photo could not be read. Try again.');
    images[id] = await toData(await r.blob());
  }
  return new Blob([JSON.stringify({ app: 'wardrobe', version: 1, items: s.items, days: s.days, images })], { type: 'application/json' });
};
/* Adds what is missing and never overwrites, so it is safe to run again if it stops halfway */
W.restoreBackup = async (file, tell) => {
  let d; try { d = JSON.parse(await file.text()); } catch { /* handled below */ }
  if (d?.app !== 'wardrobe' || typeof d.items !== 'object' || typeof d.images !== 'object') throw new Error("That isn't a wardrobe backup file.");
  const items = Object.entries(d.items).filter(([id, i]) => ID.test(id) && i && W.CATS[i.category] && typeof i.name === 'string' && !s.items[id]);
  let failed = 0, reason = '', ready = [];
  const save = async () => { const done = await Promise.all(ready.map(([id, doc]) => W.save('items', id, doc))); ready = []; failed += done.filter(ok => !ok).length; if (done.includes(false)) reason = W.lastError?.message; };
  for (const [n, [id, i]] of items.entries()) {
    tell(n + 1, items.length);
    try {
      const send = async old => (old && d.images[old] ? W.store.addImage(toBlob(d.images[old])) : '');
      ready.push([id, { ...i, image: await send(i.image), preview: await send(i.preview) }]);
    } catch (e) { failed++; reason = e?.message; }
    if (ready.length === 12) await save();
  }
  await save();
  const days = Object.entries(d.days || {}).filter(([k, v]) => /^\d{4}-\d\d-\d\d$/.test(k) && v && typeof v === 'object' && !s.days[k]);
  failed += (await Promise.all(days.map(([k, v]) => W.save('days', k, v)))).filter(ok => !ok).length;
  return { items: items.length, days: days.length, failed, reason };
};
}
