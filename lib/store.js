/* Shared by the API routes: private Blob storage, the passcode and the session cookie.
   Files in the store: auth.json (scrambled passcode), data.json (items and days),
   photos/{id}. To reset a forgotten passcode, delete auth.json in Vercel > Storage. */
import { get, put } from '@vercel/blob';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
export const connected = () => !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

/* {value, etag}, or null when the file does not exist yet */
export const readJson = async name => {
  const r = await get(name, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return { value: JSON.parse(await new Response(r.stream).text()), etag: r.blob.etag.replace(/^W\//, '') }; // compressed reads mark the label weak; saving needs the plain one
};
/* Fails if someone else saved since etag was read, or, with no etag, if the file exists */
export const writeJson = (name, value, etag) => put(name, JSON.stringify(value), {
  access: 'private', contentType: 'application/json', addRandomSuffix: false, ...(etag ? { ifMatch: etag, allowOverwrite: true } : { allowOverwrite: false }),
});

const scramble = (passcode, salt) => scryptSync(passcode, salt, 32).toString('hex');
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
let known = null, read = 0; // photos arrive many at a time, so the answer is kept for a minute
const auth = async fresh => {
  if (fresh || !known || Date.now() - read > 60e3) { known = (await readJson('auth.json'))?.value ?? null; read = Date.now(); }
  return known;
};
const YEAR = 365 * 24 * 3600;
const sign = (a, until) => `${until}.${createHmac('sha256', a.secret).update(String(until)).digest('hex')}`;

export const session = async request => {
  const a = await auth(); if (!a) return { ok: false, isNew: true };
  const token = /(?:^|;\s*)wardrobe=([^;]+)/.exec(request.headers.get('cookie') || '')?.[1] || '', until = Number(token.split('.')[0]);
  return { ok: until > Date.now() / 1000 && same(token, sign(a, until)), isNew: false };
};
/* The first passcode ever entered becomes the passcode. Returns a cookie, or null if it is wrong. */
export const login = async passcode => {
  let a = await auth(true);
  if (!a) {
    const salt = randomBytes(16).toString('hex');
    a = { salt, hash: scramble(passcode, salt), secret: randomBytes(32).toString('hex') };
    await writeJson('auth.json', a); known = a; read = Date.now();
  } else if (!same(scramble(passcode, a.salt), a.hash)) return null;
  const local = !process.env.VERCEL;
  return `wardrobe=${sign(a, Math.floor(Date.now() / 1000) + YEAR)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${YEAR}${local ? '' : '; Secure'}`;
};
export const explain = e => {
  const m = String(e?.message || '');
  return /suspend/i.test(m) ? 'Vercel has paused this storage. Check Storage in your Vercel project.'
    : /too many requests|rate/i.test(m) ? 'Too many saves at once. Wait a minute and try again.'
    : /access/i.test(m) ? 'Storage refused access. It must be a Private Blob store connected to this project.'
    : `Something went wrong (${m.replace(/^Vercel Blob: /, '').slice(0, 120) || 'unknown'}). Try again.`;
};
/* Runs a route only for a signed-in visitor */
export const guarded = run => async request => {
  if (!connected()) return json({ error: 'Storage is not connected' }, 503);
  try {
    const s = await session(request); if (!s.ok) return json({ error: 'Enter your passcode', isNew: s.isNew }, 401);
    return await run(request);
  } catch (e) { console.error(e); return json({ error: explain(e) }, 500); }
};
