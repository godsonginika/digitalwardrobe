import { del, get, head, put } from '@vercel/blob';
import { createHash } from 'node:crypto';
import { guarded, json, readJson } from '../lib/store.js';

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const path = request => { const id = new URL(request.url, 'http://localhost').searchParams.get('id') || ''; return /^[0-9a-f]{32}$/.test(id) ? 'photos/' + id : null; };

export const GET = guarded(async request => {
  const p = path(request), r = p && await get(p, { access: 'private' });
  if (!r || r.statusCode !== 200) return json({ error: 'Not found' }, 404);
  return new Response(r.stream, { headers: { 'Content-Type': TYPES.includes(r.blob.contentType) ? r.blob.contentType : 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=31536000, immutable' } });
});
export const POST = guarded(async request => {
  const type = request.headers.get('content-type'); if (!TYPES.includes(type)) return json({ error: 'Use a JPEG, PNG, WebP or GIF photo.' }, 415);
  /* The name comes from the photo itself, so sending the same photo again costs nothing */
  const body = Buffer.from(await request.arrayBuffer()), id = createHash('sha256').update(body).digest('hex').slice(0, 32);
  if (!await head('photos/' + id).catch(() => null)) await put('photos/' + id, body, { access: 'private', contentType: type, addRandomSuffix: false, allowOverwrite: true });
  return json({ id });
});
export const DELETE = guarded(async request => { const p = path(request), id = p?.slice(7), items = Object.values((await readJson('data.json'))?.value.items ?? {});
  if (p && !items.some(i => i.image === id || i.preview === id)) await del(p); // kept while any item still shows it
  return json({ ok: true }); });
