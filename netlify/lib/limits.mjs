// Shared by the forms that strangers can send: tidying up text, and limits on how much one visitor can send.
import { createHash, randomBytes } from 'node:crypto';
import { update } from './store.mjs';

export const fail = (status, message, extra) => Object.assign(new Error(message), { status, extra });
export const DAY = 86_400_000;
export const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 24);
export const newId = (now) => `${now.toString(36)}-${randomBytes(8).toString('hex')}`;
// Control and invisible direction characters could hide what a text really says.
export const tidy = (v) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, (c) => (c === '\t' ? ' ' : '')).trim();
export const oneLine = (v, max) => tidy(v).replace(/\s+/g, ' ').slice(0, max).trim();
export const isEmail = (v) => /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/.test(v);

/** Counts one more from this visitor. Returns true when the same thing was already sent; fails when there were too many today. */
export async function count(store, key, { ip, print, each, all, tooMany, full }) {
  const now = Date.now();
  // Only the network part of an IPv6 address counts: one visitor has billions of the full ones.
  const place = String(ip || 'unknown').includes('.') ? String(ip) : String(ip || 'unknown').split(':').slice(0, 4).join(':');
  let stop = '', again = false;
  await update(store, key, (v) => {
    const old = v || { salt: randomBytes(16).toString('hex'), hits: [], prints: [] };
    const hits = old.hits.filter((h) => h.at > now - DAY), who = sha(`${old.salt}${place}`);
    stop = ''; again = old.prints.includes(print);
    if (again) return undefined;
    if (hits.filter((h) => h.who === who).length >= each) stop = tooMany;
    else if (hits.length >= all) stop = full;
    return stop ? undefined : { ...old, hits: [...hits, { who, at: now }] };
  });
  if (stop) throw fail(429, stop);
  return again;
}
/** Remembers what was stored, so that a second click does not store it twice. */
export const remember = (store, key, print) => update(store, key, (v) => (v ? { ...v, prints: [...v.prints, print].slice(-60) } : undefined));
