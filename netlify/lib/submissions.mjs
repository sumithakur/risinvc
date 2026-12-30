// Articles sent in by visitors. They stay in the private store, never in the repository, until someone publishes one.
import { createHash, randomBytes } from 'node:crypto';
import { slugify } from '../../site/text.js';
import { content, NEWS } from './content.mjs';
import { mentions } from './feeds.mjs';
import * as github from './github.mjs';
import { update } from './store.mjs';

const fail = (status, message, extra) => Object.assign(new Error(message), { status, extra });
const NEW = 'sub/new/', REJECTED = 'sub/no/';
const ID = /^[a-z0-9]{6,12}-[a-f0-9]{16}$/;
const DAY = 86_400_000;
const KEEP_REJECTED = 30 * DAY;
// Limits for strangers. One office often shares one address, so the limit for each visitor is not too low.
const EACH = 5, ALL = 40, WAITING = 100;

const checkId = (id) => { if (!ID.test(id || '')) throw fail(400, 'Unknown article.'); return id; };
const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 24);
// Control and invisible direction characters could hide what a text really says.
const tidy = (v) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, (c) => (c === '\t' ? ' ' : '')).trim();
const oneLine = (v, max) => tidy(v).replace(/\s+/g, ' ').slice(0, max).trim();
const words = (body) => (body.match(/\S+/g) || []).length;
const plainBody = (body) => body.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/^(#+|>|-|\d+[.)])\s+/gm, '').replace(/\*+|^---$/gm, '').replace(/\s+/g, ' ').trim();
const shorten = (t, max) => (t.length > max ? `${t.slice(0, max - 2).replace(/\s\S*$/, '')}…` : t);

/** Pictures from strangers are left out, and {words} in brackets would be filled in by the site. */
const cleanBody = (v) => tidy(v).replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\{(\w+)\}/g, '($1)').replace(/\n{3,}/g, '\n\n').trim();

// ------------------------------------------------------------- from visitors

/** Checks and stores one article. Returns the stored record, or null when there was nothing to store. */
export async function receive(store, data, ip) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw fail(400, 'This could not be read. Please try again.');
  if (data.leave_empty) return null; // only programs fill in the hidden question
  if (!(Number(data.elapsed) >= 3000)) throw fail(400, 'That was very quick. Please wait a few seconds and press the button again.');
  const name = oneLine(data.name, 100), email = oneLine(data.email, 200), title = oneLine(data.title, 160).replace(/\*/g, ''), body = cleanBody(data.article);
  if (!name) throw fail(400, 'Please add your name.');
  if (!/^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/.test(email)) throw fail(400, 'Please check your email address.');
  if (!title) throw fail(400, 'Please give your article a title.');
  if (body.length > 60_000) throw fail(400, 'This article is too long for the form. The limit is about 9,000 words.');
  if (words(body) < 50) throw fail(400, 'Please add the text of your article. It needs at least 50 words.');
  const known = new Set(['name', 'email', 'title', 'article', 'summary', 'leave_empty', 'elapsed', 'form', 'page']);
  const answers = Object.entries(data).filter(([k, v]) => !known.has(k) && /^[\w-]{1,60}$/.test(k) && typeof v === 'string' && v.trim()).slice(0, 10).map(([k, v]) => [k, tidy(v).slice(0, 1000)]);

  const now = Date.now();
  // Only the network part of an IPv6 address counts: one visitor has billions of the full ones.
  const place = String(ip || 'unknown').includes('.') ? String(ip) : String(ip || 'unknown').split(':').slice(0, 4).join(':');
  const print = sha(`${title}\n${body}`);
  let stop = '', again = false;
  if ((await store.list(NEW)).length >= WAITING) throw fail(503, 'We have many articles to read at the moment. Please try again in a few days.');
  await update(store, 'sub-limits', (v) => {
    const old = v || { salt: randomBytes(16).toString('hex'), hits: [], prints: [] };
    const hits = old.hits.filter((h) => h.at > now - DAY), who = sha(`${old.salt}${place}`);
    stop = ''; again = old.prints.includes(print);
    if (again) return undefined;
    if (hits.filter((h) => h.who === who).length >= EACH) stop = 'You have sent several articles today. Please send the next one tomorrow.';
    else if (hits.length >= ALL) stop = 'We have received many articles today. Please try again tomorrow.';
    return stop ? undefined : { ...old, hits: [...hits, { who, at: now }] };
  });
  if (again) return null; // the same article, sent twice
  if (stop) throw fail(429, stop);

  const id = `${now.toString(36)}-${randomBytes(8).toString('hex')}`;
  const record = {
    id, at: new Date(now).toISOString(), rev: 1, from: { name, email, answers },
    article: { slug: slugify(title) || 'article', title, author: name, category: 'Guest article', date: '', image: '', imageAlt: '', summary: oneLine(data.summary, 300) || shorten(plainBody(body), 200), body },
  };
  if (!(await store.setJSON(NEW + id, record, null))) throw fail(500, 'This could not be saved. Please try again.');
  await update(store, 'sub-limits', (v) => (v ? { ...v, prints: [...v.prints, print].slice(-60) } : undefined));
  return record;
}

/**
 * Sends a short notice through Netlify Forms, which emails whoever is set there. The article itself is not sent.
 * Our own server has no Netlify Forms, so nothing happens there.
 */
export async function announce(store, record, origin) {
  if (process.env.EDITOR_LOCAL_STORE) return;
  let problem = '';
  try {
    const res = await fetch(`${origin}/__forms.html`, {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ 'form-name': 'new-article', subject: `New article to review: ${record.article.title}`, title: record.article.title, author: record.from.name, review: `${origin}/admin/#submitted` }).toString(),
    });
    if (res.status >= 400) problem = `Netlify answered ${res.status}`;
  } catch (e) { problem = e.name === 'TimeoutError' ? 'Netlify took too long to answer' : 'Netlify could not be reached'; }
  await store.setJSON('sub-notice', { at: new Date().toISOString(), problem });
}

// ---------------------------------------------------------- for the editor

export const waiting = async (store) => (await store.list(NEW)).length;

async function all(store, prefix) {
  const found = await Promise.all((await store.list(prefix)).map((key) => store.getJSON(key).then((r) => r.value)));
  return found.filter(Boolean).sort((a, b) => b.at.localeCompare(a.at));
}
const allWords = async (store) => (await store.getJSON('words')).value?.list || [];
const flagged = (a, list) => [a.title, a.summary, plainBody(a.body), linksIn(a.body).join(' '), a.author, a.category, a.imageAlt].flatMap((t) => mentions(t || '', list)).slice(0, 12);
const linksIn = (body) => [...new Set([...body.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)].map((m) => m[1]))];

export async function listAll(store) {
  const [fresh, rejected, list, notice] = await Promise.all([all(store, NEW), all(store, REJECTED), allWords(store), store.getJSON('sub-notice')]);
  const old = rejected.filter((x) => Date.now() - new Date(x.rejectedAt) > KEEP_REJECTED);
  await Promise.all(old.map((x) => store.remove(REJECTED + x.id)));
  const row = (x) => ({ id: x.id, at: x.at, title: x.article.title, author: x.article.author, email: x.from.email, summary: x.article.summary, words: words(x.article.body), mentions: flagged(x.article, list).length, rejectedAt: x.rejectedAt });
  return { items: fresh.map(row), rejected: rejected.filter((x) => !old.includes(x)).map(row), notice: notice.value };
}

async function read(store, id, prefix = NEW) {
  const { value } = await store.getJSON(prefix + checkId(id));
  if (!value) throw fail(404, 'This article is no longer here. Someone may have published or rejected it.');
  return value;
}

export async function open(store, id) {
  const x = await read(store, id);
  return { ...x, mentions: flagged(x.article, await allWords(store)), links: linksIn(x.article.body) };
}

const TEXT = { slug: 100, title: 300, author: 200, category: 100, date: 10, image: 300, imageAlt: 300, summary: 2000, body: 400_000 };
export async function change(store, { id, rev, article }) {
  await read(store, id);
  if (!article || typeof article !== 'object') throw fail(400, 'That content is not valid.');
  const next = {};
  for (const [k, max] of Object.entries(TEXT)) { const v = article[k] ?? ''; if (typeof v !== 'string' || v.length > max) throw fail(400, 'That content is not valid.'); next[k] = v; }
  let clash = false;
  const saved = await update(store, NEW + id, (v) => { clash = !v || v.rev !== rev; return clash ? undefined : { ...v, rev: v.rev + 1, article: next }; });
  if (clash) throw fail(409, 'This article was also changed in another window. Close it and open it again.');
  return { rev: saved.rev, mentions: flagged(next, await allWords(store)) };
}

export async function reject(store, id) {
  const x = await read(store, id);
  await store.setJSON(REJECTED + id, { ...x, rejectedAt: new Date().toISOString() });
  await store.remove(NEW + id);
}
export async function bringBack(store, id) {
  const { rejectedAt, ...x } = await read(store, id, REJECTED);
  await store.setJSON(NEW + id, x);
  await store.remove(REJECTED + id);
}
export const erase = (store, id) => store.remove(REJECTED + checkId(id));

/** Puts one article on the website in a commit of its own. Other unpublished changes in the editor stay unpublished. */
export async function publishOne(store, branch, { id, rev, sure }, user) {
  const x = await read(store, id);
  if (x.rev !== rev) throw fail(409, 'This article was changed in another window. Close it and open it again.');
  if (!x.article.title.trim() || !x.article.body.trim()) throw fail(400, 'The article needs a title and a text first.');
  const found = flagged(x.article, await allWords(store));
  if (found.length && !sure) throw fail(422, 'This article has words to look at first.', { mentions: found });

  for (let attempt = 0; ; attempt++) {
    const live = await content(store, branch);
    const news = live.files[NEWS]?.data || { items: [] }, items = news.items || [];
    const done = items.find((y) => y.sent === id);
    if (done) { await store.remove(NEW + id); return { commit: live.commit, slug: done.slug }; }
    const base = slugify(x.article.slug) || slugify(x.article.title) || 'article';
    let slug = base;
    for (let n = 2; items.some((y) => y.slug === slug); n++) slug = `${base}-${n}`;
    const story = { ...x.article, slug, author: x.article.author.trim(), date: x.article.date || new Date().toISOString().slice(0, 10), sent: id };
    // Pictures added in the editor are still in the draft, so the ones used here go along.
    const { value: draft } = await store.getJSON('draft');
    const pictures = Object.entries(draft?.media || {}).filter(([p, m]) => !m.remove && (story.image === p || story.body.includes(`(${p})`)));
    const changes = [{ path: NEWS, base: live.files[NEWS]?.sha || null, bytes: Buffer.from(`${JSON.stringify({ ...news, items: [story, ...items] }, null, 2)}\n`) }];
    for (const [p] of pictures) { const bytes = await store.getBytes(`media:${p}`); if (bytes) changes.push({ path: `public${p}`, bytes }); }
    try {
      const { commit } = await github.publish(branch, changes, `${oneLine(`New article: ${story.title}`, 120)}\n\nPublished from the editor by ${user}`);
      await store.remove(NEW + id);
      if (pictures.length) {
        await update(store, 'draft', (v) => { if (!v) return undefined; for (const [p, m] of pictures) if (v.media[p]?.at === m.at) delete v.media[p]; return v; });
        await Promise.all(pictures.map(([p]) => store.remove(`media:${p}`)));
      }
      return { commit, slug };
    } catch (e) { if (!e.clash || attempt >= 2) throw e; }
  }
}
