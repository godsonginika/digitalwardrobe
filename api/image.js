import { del, get, put } from '@vercel/blob';
import { randomBytes } from 'node:crypto';
import { guarded, json } from '../lib/store.js';

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const path = request => { const id = new URL(request.url, 'http://localhost').searchParams.get('id') || ''; return /^[0-9a-f]{32}$/.test(id) ? 'photos/' + id : null; };

export const GET = guarded(async request => {
  const p = path(request), r = p && await get(p, { access: 'private' });
  if (!r || r.statusCode !== 200) return json({ error: 'Not found' }, 404);
  return new Response(r.stream, { headers: { 'Content-Type': TYPES.includes(r.blob.contentType) ? r.blob.contentType : 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=31536000, immutable' } });
});
export const POST = guarded(async request => {
  const type = request.headers.get('content-type'); if (!TYPES.includes(type)) return json({ error: 'Use a JPEG, PNG, WebP or GIF photo.' }, 415);
  const id = randomBytes(16).toString('hex');
  await put('photos/' + id, Buffer.from(await request.arrayBuffer()), { access: 'private', contentType: type, addRandomSuffix: false });
  return json({ id });
});
export const DELETE = guarded(async request => { const p = path(request); if (p) await del(p); return json({ ok: true }); });
