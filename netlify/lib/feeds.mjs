// Reads Substack and other blogs through their public feeds, and turns posts into articles for the website.
import { XMLParser } from 'fast-xml-parser';
import { parse as parseHtml } from 'node-html-parser';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { slugify } from '../../site/text.js';

const fail = (message) => Object.assign(new Error(message), { status: 400 });
const LIMIT = 8_000_000;

// ---------------------------------------------------------------- fetching

function privateAddress(ip) {
  const v4 = ip.replace(/^::ffff:/i, '');
  if (isIP(v4) === 4) {
    const [a, b] = v4.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b < 128);
  }
  return !/^[23]/.test(ip);
}

/** Only public https addresses, so the editor cannot be used to look inside our own network. */
async function allowed(url) {
  if (process.env.FEEDS_ALLOW_LOCAL === '1') return;
  const u = new URL(url);
  if (u.protocol !== 'https:' || u.port) throw fail('Use a web address that starts with https://');
  const found = await lookup(u.hostname.replace(/^\[|\]$/g, ''), { all: true }).catch(() => []);
  if (!found.length) throw fail(`${u.hostname} cannot be found. Check the address.`);
  if (found.some((x) => privateAddress(x.address))) throw fail('That address is not a public website.');
}

async function get(url, { accept, limit = LIMIT, timeout = 9000 } = {}) {
  const signal = AbortSignal.timeout(timeout);
  let next = url;
  for (let hop = 0; hop < 5; hop++) {
    await allowed(next);
    const res = await fetch(next, { redirect: 'manual', signal, headers: { Accept: accept || '*/*', 'User-Agent': 'Mozilla/5.0 (compatible; WebsiteFeedReader/1.0)' } });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { next = new URL(res.headers.get('location'), next).href; continue; }
    if (!res.ok) throw Object.assign(fail(res.status === 404 ? 'There is no feed at that address.' : res.status === 403 || res.status === 429 ? 'That website refused to share its posts just now. It will be tried again by itself.' : `That website answered with an error (${res.status}).`), { http: res.status });
    const chunks = [];
    let size = 0;
    for await (const c of res.body) { size += c.length; if (size > limit) throw fail('That file is too large.'); chunks.push(c); }
    return { url: next, type: res.headers.get('content-type') || '', bytes: Buffer.concat(chunks) };
  }
  throw fail('That address keeps forwarding somewhere else.');
}

/** Works out where to look from whatever was typed or pasted. */
export function feedAddresses(typed) {
  let s = String(typed || '').trim();
  if (!s) throw fail('Add the address of your Substack or blog.');
  if (!/^[a-z]+:\/\//i.test(s)) s = `https://${s}`;
  let u;
  try { u = new URL(s); } catch { throw fail('That is not a web address.'); }
  if (process.env.FEEDS_ALLOW_LOCAL !== '1') u.protocol = 'https:';
  const host = u.hostname.toLowerCase();
  if (/(^|\.)(linkedin\.com|lnkd\.in)$/.test(host)) throw fail('LinkedIn does not allow websites to copy its posts automatically. Add a LinkedIn article by hand under Lists, Articles, and paste its link there.');
  if (/^(www\.)?substack\.com$/.test(host)) throw fail('Use the address of the publication itself, for example https://yourname.substack.com');
  if (host.endsWith('.substack.com')) return [`${u.origin}/feed`];
  const own = `${u.origin}${u.pathname}${u.search}`;
  return /(feed|rss|atom|\.xml)\/?$/i.test(u.pathname) ? [own] : [own, `${u.origin}/feed`];
}

// ----------------------------------------------------------------- reading

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#', htmlEntities: true, parseTagValue: false, isArray: (name) => ['item', 'entry', 'link', 'category', 'enclosure', 'media:content'].includes(name) });
const str = (v) => (v == null ? '' : typeof v === 'object' ? str(Array.isArray(v) ? v[0] : v['#']) : String(v)).trim();
const plainText = (html) => parseHtml(String(html || '')).textContent.replace(/\s+/g, ' ').trim();
const safe = (url, base) => { try { const u = new URL(url, base); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
const day = (v) => { const d = new Date(v); return Number.isNaN(+d) ? '' : d.toISOString().slice(0, 10); };

function readFeed(text, address) {
  let doc;
  try { doc = xml.parse(text); } catch { return null; }
  const rss = doc.rss?.channel || doc['rdf:RDF'];
  const atom = doc.feed;
  if (!rss && !atom) return null;
  const raw = rss ? rss.item || doc['rdf:RDF']?.item || [] : atom.entry || [];
  const posts = raw.map((x) => {
    const links = x.link || [];
    const url = safe(rss ? str(links[0]) : links.find((l) => !l['@rel'] || l['@rel'] === 'alternate')?.['@href'], address);
    const html = str(x['content:encoded']) || (atom ? str(x.content) : '') || '';
    const picture = [...(x.enclosure || []), ...(x['media:content'] || [])].find((e) => /^image\//.test(e['@type'] || '') || e['@medium'] === 'image')?.['@url'];
    const summary = plainText(str(x.description) || str(x.summary));
    return { id: str(x.guid) || str(x.id) || url, url, title: plainText(str(x.title)), date: day(str(x.pubDate) || str(x.published) || str(x.updated) || str(x['dc:date'])), summary: summary.length > 260 ? `${summary.slice(0, 257).replace(/\s\S*$/, '')}…` : summary, image: safe(picture, address), html };
  }).filter((p) => p.id && p.url && p.title);
  return { title: plainText(str(rss ? rss.title : atom.title)), posts };
}

/** Finds and reads the feed. Returns { title, feed, posts }. */
export async function readSource(typed) {
  let problem;
  for (const address of feedAddresses(typed)) {
    try {
      const page = await get(address, { accept: 'application/rss+xml, application/atom+xml, application/xml;q=0.9, text/html;q=0.8' });
      const text = page.bytes.toString('utf8');
      const feed = readFeed(text, page.url);
      if (feed) return { ...feed, feed: page.url };
      const link = parseHtml(text).querySelectorAll('link').find((l) => /^application\/(rss|atom)\+xml$/i.test(l.getAttribute('type') || ''))?.getAttribute('href');
      if (link) {
        const second = await get(new URL(link, page.url).href);
        const found = readFeed(second.bytes.toString('utf8'), second.url);
        if (found) return { ...found, feed: second.url };
      }
      problem ||= fail('No posts can be read from that address. It needs to be a Substack or another blog with a public feed.');
    } catch (e) {
      problem = e.status ? e : fail(e.name === 'TimeoutError' ? 'That website took too long to answer.' : 'That website cannot be reached right now.');
    }
  }
  throw problem;
}

// ------------------------------------------------- posts into article text

/** Turns a post into the simple text format the editor uses. Anything it does not know becomes plain text. */
export function toArticle(html, base) {
  const root = parseHtml(String(html || ''), { comment: false });
  root.querySelectorAll('script,style,form,button,svg,.subscription-widget-wrap,.subscription-widget-wrap-editor,.subscribe-widget,.button-wrapper,.header-anchor-parent').forEach((x) => x.remove());
  const clean = (t) => t.replace(/\s+/g, ' ');
  const words = (node) => {
    if (node.nodeType === 3) return clean(node.text).replace(/\*/g, '').replace(/\{(\w+)\}/g, '($1)');
    if (node.nodeType !== 1) return '';
    const tag = node.rawTagName?.toLowerCase();
    if (tag === 'br') return '\n';
    if (tag === 'img') return '';
    const inside = node.childNodes.map(words).join('');
    const wrap = (mark) => { const [, a, b, c] = inside.match(/^(\s*)([\s\S]*?)(\s*)$/); return b && !b.includes('*') ? `${a}${mark}${b}${mark}${c}` : inside; };
    if (tag === 'strong' || tag === 'b') return wrap('**');
    if (tag === 'em' || tag === 'i') return wrap('*');
    if (tag === 'a') {
      const url = safe(node.getAttribute('href'), base).replace(/\(/g, '%28').replace(/\)/g, '%29');
      const label = inside.replace(/[[\]\n]/g, ' ').trim();
      return url && label ? `[${label}](${url})` : inside;
    }
    return inside;
  };
  const out = [];
  const add = (t) => { const v = t.replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{2,}/g, '\n').trim(); if (v) out.push(v); };
  const picture = (node) => {
    const img = node.rawTagName?.toLowerCase() === 'img' ? node : node.querySelector('img');
    const src = img && safe(img.getAttribute('src'), base);
    if (!src?.startsWith('https:')) return;
    const caption = clean(node.querySelector?.('figcaption')?.textContent || '').trim();
    const alt = (img.getAttribute('alt') || caption).replace(/[[\]\n*]/g, ' ').trim();
    out.push(`![${alt}](${src.replace(/\(/g, '%28').replace(/\)/g, '%29')})`);
    if (caption) add(`*${caption.replace(/\*/g, '')}*`);
  };
  const block = (node) => {
    if (node.nodeType === 3) return add(clean(node.text).replace(/\*/g, ''));
    if (node.nodeType !== 1) return;
    const tag = node.rawTagName?.toLowerCase();
    if (/^h[1-6]$/.test(tag)) return add(`## ${words(node).replace(/[*\n]/g, ' ').trim()}`);
    if (tag === 'ul' || tag === 'ol') {
      const items = node.querySelectorAll('li').map((li) => `- ${words(li).replace(/\s*\n\s*/g, ' ').trim()}`).filter((x) => x !== '- ');
      return add(items.join('\n'));
    }
    if (tag === 'figure' || tag === 'img') return picture(node);
    if (tag === 'hr' || tag === 'iframe') return;
    if (['p', 'pre', 'a', 'span', 'strong', 'em', 'b', 'i'].includes(tag)) {
      if (node.querySelector('img')) node.querySelectorAll('img').forEach(picture);
      return add(words(node));
    }
    node.childNodes.forEach(block);
  };
  root.childNodes.forEach(block);
  return out.join('\n\n');
}

/** Posts only for paying readers come cut off, ending in a "Read more" link. */
const cutOff = (html) => !html || /<a[^>]*>\s*Read more\s*<\/a>\s*(<\/p>)?\s*$/i.test(html.trim());

// ----------------------------------------------------------- held for review

// The website must not mention the fund or its investors until Risin's adviser approves it.
const ALWAYS = [/\b(?:sub-?|feeder[ -]?)?funds?\b/i, /\bLPs?\b/, /\blimited partners?(?:hips?)?\b/i, /\bAUM\b/, /\bassets under management\b/i, /\bcapital calls?\b/i, /\bcapital commitments?\b/i, /\bcurrently raising\b/i];

/** Finds the first word that needs a person to look at the post. */
export function wordToReview(text, words = []) {
  for (const r of ALWAYS) { const m = text.match(r); if (m) return m[0]; }
  for (const w of words) {
    const word = String(w).trim();
    if (word && new RegExp(`(^|[^\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu').test(text)) return 'a word on your list';
  }
  return '';
}

export function toStory(post, source, { words, taken }) {
  const outside = source.read === 'there' || cutOff(post.html);
  const base = slugify(post.title) || 'article';
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  taken.add(slug);
  const body = outside ? '' : toArticle(post.html, post.url);
  // Everything in the post is checked, also when only its card is shown here.
  const word = wordToReview(`${post.title}\n${post.summary}\n${body}\n${plainText(post.html)}`, words);
  return {
    slug, title: post.title.replace(/\*/g, ''), category: source.category || 'Article', date: post.date || new Date().toISOString().slice(0, 10),
    image: post.image, imageAlt: '', summary: post.summary, body,
    ...(outside ? { link: post.url } : {}),
    source: { id: post.id, url: post.url, name: source.name || 'Substack' },
    ...(word ? { hidden: true, held: word } : {}),
  };
}

const PICTURES = [['png', [0x89, 0x50, 0x4e, 0x47]], ['jpg', [0xff, 0xd8, 0xff]], ['webp', [0x52, 0x49, 0x46, 0x46]], ['gif', [0x47, 0x49, 0x46]]];
/** Copies the cover picture to our own site. If that fails, the original address is used. */
export async function coverPicture(url, slug) {
  try {
    const { bytes } = await get(url, { accept: 'image/webp,image/jpeg,image/png', limit: 4_000_000, timeout: 6000 });
    const kind = PICTURES.find(([, sign]) => sign.every((b, i) => bytes[i] === b))?.[0];
    return kind ? { path: `/media/uploads/${slug}.${kind}`, bytes } : null;
  } catch { return null; }
}
