/* Storage adapters. Both expose the same five members, so moving to your own
   backend (Supabase, Firebase, a REST API) means writing one more object:
     label              where data goes, or '' if there is nothing to say
     watch(coll, cb)    call cb({id: doc}) now and after every change
     put(coll, id, doc) / remove(coll, id)
     addImage(blob) -> imageId, removeImage(imageId), imageUrl(imageId)  */
{
/* Published on claude.ai: private database and image store, synced across devices */
async function cloud() {
  const [db, assets] = await Promise.all([claude.use('db'), claude.use('assets')]);
  if (!db) return null;
  return {
    label: assets ? '' : 'You can look around here, but only editors can add photos.',
    canUpload: !!assets,
    watch(coll, cb, fail) {
      db.collection(coll).onSnapshot(s => {
        if (s.metadata.fromCache && s.empty) return; // not an answer yet
        cb(Object.fromEntries(s.docs.map(d => [d.id, d.data()])));
      }, fail);
    },
    put: (coll, id, doc) => db.doc(coll + '/' + id).set(doc),
    remove: (coll, id) => db.doc(coll + '/' + id).delete(),
    addImage: async blob => (await assets.upload(blob)).id,
    removeImage: id => assets.delete(id),
    imageUrl: id => '/_blob/' + encodeURIComponent(id),
  };
}

/* Anywhere else: IndexedDB in this browser */
async function local() {
  const idb = await new Promise((ok, no) => {
    const r = indexedDB.open('wardrobe', 1);
    r.onupgradeneeded = () => ['items', 'outfits', 'days', 'images'].forEach(n => r.result.createObjectStore(n));
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const run = (store, mode, fn) => new Promise((ok, no) => {
    const t = idb.transaction(store, mode), r = fn(t.objectStore(store));
    t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error);
  });
  const all = async store => {
    const [k, v] = await Promise.all([run(store, 'readonly', s => s.getAllKeys()), run(store, 'readonly', s => s.getAll())]);
    return Object.fromEntries(k.map((id, i) => [id, v[i]]));
  };
  const urls = {}, subs = {};
  for (const [id, blob] of Object.entries(await all('images'))) urls[id] = URL.createObjectURL(blob);
  const tell = async c => subs[c]?.(await all(c));
  return {
    label: 'Saved in this browser only.',
    canUpload: true,
    watch(coll, cb, fail) { subs[coll] = cb; tell(coll).catch(fail); },
    put: (c, id, doc) => run(c, 'readwrite', s => s.put(doc, id)).then(() => tell(c)),
    remove: (c, id) => run(c, 'readwrite', s => s.delete(id)).then(() => tell(c)),
    async addImage(blob) {
      const id = W.uid('p'); await run('images', 'readwrite', s => s.put(blob, id));
      urls[id] = URL.createObjectURL(blob); return id;
    },
    removeImage: id => run('images', 'readwrite', s => s.delete(id)),
    imageUrl: id => urls[id] || '',
  };
}
/* On your own Vercel site: private storage behind a passcode, shared by all your devices */
async function server() {
  let first; try { first = await fetch('/api/state'); } catch { return null; }
  if (first.status === 503) return { ...await local(), label: 'Storage isn’t connected yet, so everything stays on this device. See the setup steps.' };
  if (first.status !== 200 && first.status !== 401) return null;
  const send = async (url, options) => {
    const r = await fetch(url, options), body = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(body.error || 'Not saved'), { status: r.status });
    return body;
  };
  if (first.status === 401) {
    const { isNew } = await first.json(); let error = '';
    for (;;) {
      const passcode = await W.askPasscode(isNew, error);
      try { await send('/api/login', { method: 'POST', body: JSON.stringify({ passcode }) }); break; } catch (e) { error = e.message; }
    }
    first = await fetch('/api/state');
  }
  let state = await first.json(), writes = 0, batch = null;
  const subs = {}, offline = first.headers.get('x-offline');
  const refresh = async () => { // pick up changes made on another device
    const at = writes; let r; try { r = await fetch('/api/state'); } catch { return; }
    if (r.status === 401) return location.reload();
    if (!r.ok || r.headers.get('x-offline')) return;
    const next = await r.json(); if (at !== writes) return; // something was saved meanwhile
    state = next; for (const c in subs) subs[c](state[c] || {});
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  addEventListener('online', refresh);
  /* Writes made together travel together */
  const flush = async () => { const b = batch; batch = null; return send('/api/state', { method: 'POST', body: JSON.stringify({ ops: b.ops }) }); };
  let line = Promise.resolve();
  const write = async op => {
    writes++;
    if (!batch) { const b = batch = { ops: [] }; b.done = line = line.catch(() => {}).then(() => new Promise(r => setTimeout(r, 25))).then(flush); }
    batch.ops.push(op);
    try { await batch.done; } finally { writes++; }
  };
  return {
    together: true, // keeps its own order and sends saves made at once as one
    label: offline ? 'You’re offline. You can look, but changes won’t save.' : '',
    canUpload: true,
    watch(coll, cb) { subs[coll] = cb; cb(state[coll] || {}); },
    put: (coll, id, doc) => write({ coll, id, doc }),
    remove: (coll, id) => write({ coll, id }),
    async addImage(blob) {
      if (blob.size > 4.2e6) blob = await W.shrink(blob); // the host accepts at most 4.5 MB per upload
      return (await send('/api/image', { method: 'POST', headers: { 'content-type': blob.type }, body: blob })).id;
    },
    stylist: look => send('/api/stylist', { method: 'POST', body: JSON.stringify({ look }) }),
    removeImage: id => send('/api/image?id=' + encodeURIComponent(id), { method: 'DELETE' }),
    imageUrl: id => '/api/image?id=' + encodeURIComponent(id),
  };
}
W.openStorage = async () => (window.claude?.use ? await cloud() : await server()) || local();
}
