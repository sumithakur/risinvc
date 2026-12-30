// Sign-in for the editor. Names and passwords come only from environment variables.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { update } from './store.mjs';

const HOURS = 12;
const COOKIE = 'risin_editor';
const hash = (s) => createHash('sha256').update(String(s)).digest();
const sign = (key, s) => createHmac('sha256', key).update(s).digest('base64url');

export function people() {
  const list = [];
  if (process.env.CMS_USER && process.env.CMS_PASS) list.push({ name: process.env.CMS_USER.trim(), pass: process.env.CMS_PASS });
  for (const pair of (process.env.CMS_USERS || '').split(',')) {
    const at = pair.indexOf(':');
    if (at > 0 && pair.slice(at + 1).trim()) list.push({ name: pair.slice(0, at).trim(), pass: pair.slice(at + 1).trim() });
  }
  return list;
}

/** Uses SESSION_SECRET when set; otherwise makes a random one and keeps it in the private store. */
async function secret(store) {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  return (await update(store, 'session-secret', (v) => (v ? undefined : { key: randomBytes(32).toString('hex') }))).key;
}

export async function logIn(store, { name, password }, ip) {
  const list = people();
  if (!list.length) throw Object.assign(new Error('Sign-in is not set up yet. Add CMS_USER and CMS_PASS to the site’s environment variables.'), { status: 503 });
  const key = `sign-in-${hash(ip).toString('hex').slice(0, 24)}`;
  const now = Date.now();
  const { value: tries } = await store.getJSON(key);
  if (tries && tries.until > now && tries.count >= 8)
    throw Object.assign(new Error(`Too many attempts. Try again in ${Math.ceil((tries.until - now) / 60000)} minutes.`), { status: 429 });
  let match = null;
  for (const p of list) {
    const a = timingSafeEqual(hash(p.name.toLowerCase()), hash(String(name || '').trim().toLowerCase()));
    const b = timingSafeEqual(hash(p.pass), hash(password || ''));
    if (a && b) match = p;
  }
  if (!match) {
    await update(store, key, (v) => (v && v.until > now ? { count: v.count + 1, until: v.until } : { count: 1, until: now + 15 * 60000 }));
    throw Object.assign(new Error('That name or password is not right.'), { status: 401 });
  }
  if (tries) await store.remove(key);
  const k = await secret(store);
  const body = Buffer.from(JSON.stringify({ n: match.name, e: now + HOURS * 3600000, p: sign(k, match.pass).slice(0, 16) })).toString('base64url');
  return { user: match.name, weak: match.pass.length < 10, token: `${body}.${sign(k, body)}` };
}

export async function whoIs(store, request) {
  const raw = (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!raw) return null;
  const [body, mark] = raw.split('.');
  if (!body || !mark) return null;
  const k = await secret(store);
  if (!timingSafeEqual(hash(sign(k, body)), hash(mark))) return null;
  try {
    const { n, e, p } = JSON.parse(Buffer.from(body, 'base64url').toString());
    const person = people().find((x) => x.name === n);
    // Changing a password signs that person out everywhere.
    if (!person || e < Date.now() || sign(k, person.pass).slice(0, 16) !== p) return null;
    return { user: n, weak: person.pass.length < 10 };
  } catch { return null; }
}

export function cookie(token, request) {
  const local = /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(request.url);
  return `${COOKIE}=${token || ''}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${token ? HOURS * 3600 : 0}${local ? '' : '; Secure'}`;
}
