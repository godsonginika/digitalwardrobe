import { connected, json, login } from '../lib/store.js';

let misses = 0, since = 0; // slows down guessing
export async function POST(request) {
  if (!connected()) return json({ error: 'Storage is not connected' }, 503);
  if (Date.now() - since > 15 * 60e3) { misses = 0; since = Date.now(); }
  if (misses >= 10) return json({ error: 'Too many tries. Wait 15 minutes.' }, 429);
  try {
    const { passcode } = await request.json();
    if (typeof passcode !== 'string' || passcode.length < 6 || passcode.length > 100) return json({ error: 'Use 6 to 100 characters.' }, 400);
    const cookie = await login(passcode);
    if (!cookie) { misses++; return json({ error: 'That passcode isn’t right.' }, 401); }
    return json({ ok: true }, 200, { 'Set-Cookie': cookie });
  } catch (e) { console.error(e); return json({ error: 'Something went wrong. Try again.' }, 500); }
}
