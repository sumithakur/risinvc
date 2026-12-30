// Puts an older draft on top of a newer website, so publishing never replaces work it did not touch.
import * as github from './github.mjs';

const text = (x) => JSON.stringify(x ?? null);
const same = (a, b) => text(a) === text(b);
const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

const NAMES = ['id', 'slug', 'key', 'name', 'title', 'heading', 'label', 'anchor', 'image'];
const alike = (a, b) => plain(a) && plain(b) && a.type === b.type && a.kind === b.kind;
const named = (a, b) => alike(a, b) && NAMES.some((k) => a[k] && a[k] === b[k]);
const close = (a, b) => alike(a, b) && Object.keys(b).filter((k) => same(a[k], b[k])).length * 2 >= Object.keys(b).length;

/** For each item now, the place it had before, or -1 when it is new. */
function origins(now, before) {
  const from = now.map(() => -1), used = new Set();
  const take = (test) => now.forEach((x, i) => {
    if (from[i] >= 0) return;
    // The nearest place first, so repeated items stay in order.
    const j = before.map((_, n) => n).filter((n) => !used.has(n) && test(x, before[n], i, n)).sort((a, b) => Math.abs(a - i) - Math.abs(b - i))[0];
    if (j !== undefined) { from[i] = j; used.add(j); }
  });
  take(same);
  take(named);
  take(close);
  if (now.length === before.length) take((x, y, i, n) => i === n && (alike(x, y) || (!plain(x) && !plain(y))));
  return from;
}
const reordered = (from) => { const at = from.filter((n) => n >= 0); return at.some((n, i) => i && n < at[i - 1]); };

/** Lists are matched item by item, so an added, removed or moved section does not undo work on the others. */
function lists(before, mine, site, prefer, clashes, path) {
  const m = origins(mine, before), s = origins(site, before);
  if (reordered(m) && reordered(s)) return null;
  const mineLeads = reordered(m);
  const [lead, from, other, others] = mineLeads ? [mine, m, site, s] : [site, s, mine, m];
  const out = [];
  lead.forEach((x, i) => {
    const b = from[i], o = b < 0 ? -1 : others.indexOf(b);
    if (b < 0) out.push({ x });
    else if (o >= 0) out.push({ b, x: mineLeads ? merge(before[b], x, other[o], prefer, clashes, `${path}.${i}`) : merge(before[b], other[o], x, prefer, clashes, `${path}.${o}`) });
    else if (!same(x, before[b])) out.push({ b, x }); // removed on one side, but changed on the other: keep it
  });
  let after = -1;
  other.forEach((x, i) => {
    const b = others[i];
    if (b >= 0) { const at = out.findIndex((y) => y.b === b); if (at >= 0) after = at; else if (!from.includes(b) && !same(x, before[b])) out.splice(++after, 0, { b, x }); return; }
    if (!out.some((y) => y.b === undefined && same(y.x, x))) out.splice(++after, 0, { x });
  });
  return out.map((y) => y.x);
}

/**
 * before: what the draft started from. mine: the draft. site: the website now.
 * Where both changed the same thing, the side named by prefer wins and the place is added to clashes.
 */
export function merge(before, mine, site, prefer = 'mine', clashes = [], path = '') {
  if (same(mine, site) || same(mine, before)) return site;
  if (same(site, before)) return mine;
  if (plain(mine) && plain(site)) {
    const old = plain(before) ? before : {};
    const out = {};
    // The website's order of fields is kept, so versions stay easy to compare.
    for (const k of new Set([...Object.keys(site), ...Object.keys(mine)])) {
      const v = merge(old[k], mine[k], site[k], prefer, clashes, path ? `${path}.${k}` : k);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if ([before, mine, site].every(Array.isArray)) {
    const list = lists(before, mine, site, prefer, clashes, path);
    if (list) return list;
  }
  clashes.push({ path, mine, site });
  return prefer === 'site' ? site : mine;
}

/**
 * One file of the draft, brought up to date with the website.
 * When something was changed in both places and nobody has chosen yet, the draft is left as it is.
 */
export async function withWebsite(path, file, live, prefer) {
  if (!file || (file.base || null) === (live?.sha || null)) return { file, clashes: [] };
  const old = file.base ? await github.blob(file.base).then((b) => JSON.parse(b.toString('utf8')), () => undefined) : undefined;
  const clashes = [];
  const whole = file.data === null || !live;
  const data = whole ? (same(file.data, live?.data) || prefer === 'mine' ? file.data : live?.data ?? null) : merge(old, file.data, live.data, prefer, clashes);
  if (whole && !same(file.data, live?.data)) clashes.push({ path: '', mine: file.data === null ? 'deleted' : 'kept', site: live ? 'kept' : 'deleted' });
  if (clashes.length && !prefer) return { file, clashes };
  return { file: { ...file, data, base: live?.sha || null }, clashes };
}
