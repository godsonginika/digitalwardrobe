import { guarded, json, readJson, writeJson } from '../lib/store.js';

const COLLS = ['items', 'outfits', 'days'], ID = /^[\w-]{1,80}$/;
const empty = () => ({ items: {}, outfits: {}, days: {} });

export const GET = guarded(async () => json((await readJson('data.json'))?.value ?? empty()));

/* {ops: [{coll, id, doc}]}; an op without doc deletes. Retries if another device saved first. */
export const POST = guarded(async request => {
  const { ops } = await request.json();
  if (!Array.isArray(ops) || !ops.length || ops.length > 500 || !ops.every(o => COLLS.includes(o?.coll) && ID.test(o.id) && o.id !== '__proto__' && (o.doc === undefined || (o.doc && typeof o.doc === 'object' && !Array.isArray(o.doc))))) return json({ error: 'Not saved: unexpected data' }, 400);
  for (let n = 0; ; n++) {
    const file = await readJson('data.json'), data = { ...empty(), ...file?.value };
    for (const { coll, id, doc } of ops) if (doc) data[coll][id] = doc; else delete data[coll][id];
    try { await writeJson('data.json', data, file?.etag); return json({ ok: true }); }
    catch (e) { if (n >= 5) throw e; await new Promise(r => setTimeout(r, 80 + Math.random() * 200 * (n + 1))); }
  }
});
