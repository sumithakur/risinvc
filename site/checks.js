// Content checks, used by the build and by the editor's Checks panel.
import { plain, safeUrl, isExternal } from './text.js';
import { isHex, contrast } from './design.js';

const IMAGE_KEYS = new Set(['image', 'photo', 'logo', 'icon', 'light', 'dark', 'shareImage']);
const URL_KEYS = new Set(['url', 'link', 'moreUrl', 'linkedin', 'facebook', 'youtube', 'instagram']);

export function walk(value, visit, path = '') {
  if (Array.isArray(value)) value.forEach((v, i) => walk(v, visit, path ? `${path}.${i}` : String(i)));
  else if (value && typeof value === 'object') {
    if (value.hidden === true) return;
    for (const [key, v] of Object.entries(value)) walk(v, visit, path ? `${path}.${key}` : key);
  } else visit(value, path);
}

export function addresses(files) {
  const known = new Map([['/', new Set()]]);
  for (const [file, data] of Object.entries(files)) {
    if (!data) continue;
    if (file.startsWith('content/pages/'))
      known.set(data.slug ? `/${data.slug}` : '/', new Set((data.sections || []).filter((s) => !s.hidden).map((s) => s.anchor).filter(Boolean)));
    const stories = { 'content/news.json': '/news', 'content/cases.json': '/case-studies' }[file];
    if (stories) (data.items || []).filter((x) => !x.hidden && !x.link).forEach((x) => known.set(`${stories}/${x.slug}`, new Set()));
  }
  return known;
}

export function checkContent(files, { media, words = [] } = {}) {
  const found = [];
  const known = addresses(files);
  const add = (file, path, level, message) => found.push({ file, path, level, message });
  const slugs = new Map();
  for (const [file, data] of Object.entries(files)) {
    if (!data || file === 'content/imports.json') continue;
    const main = file === 'content/settings.json' && data.design?.primary;
    if (main && isHex(main) && contrast(main, '#FFFFFF') < 4.5) add(file, 'design.primary', 'warning', 'The main colour is too light: white text on it, and headings in it, will be hard to read. Choose a darker one');
    const page = file.startsWith('content/pages/') ? data : null;
    const own = page ? (page.slug ? `/${page.slug}` : '/') : null;
    if (page) {
      if (slugs.has(own)) add(file, 'slug', 'error', `Another page already uses the address ${own}`);
      slugs.set(own, file);
      if (!page.seo?.title) add(file, 'seo.title', 'warning', 'This page has no title for search engines');
      if (!page.seo?.description) add(file, 'seo.description', 'warning', 'This page has no description for search engines');
      (page.sections || []).forEach((s, i) => {
        if (!s.hidden && ['split', 'photo'].includes(s.type) && s.image && !s.alt) add(file, `sections.${i}.alt`, 'warning', 'This picture has no description for screen readers');
      });
    }
    walk(data, (value, path) => {
      if (path.endsWith('.sent')) return;
      const key = path.split('.').pop();
      if (typeof value !== 'string' || !value.trim()) return;
      if (IMAGE_KEYS.has(key) && value.startsWith('/media/') && media && !media.has(value)) add(file, path, 'error', `The picture ${value} is missing`);
      if (URL_KEYS.has(key)) {
        const url = safeUrl(value);
        if (!url || url === '#') return add(file, path, 'error', 'This link does not lead anywhere');
        if (isExternal(url) || /^(mailto|tel):/i.test(url)) return;
        const [address, anchor] = url.split('#');
        const target = address ? address.split('?')[0].replace(/(.)\/$/, '$1') : own;
        if (target?.startsWith('/media/')) { if (media && !media.has(target)) add(file, path, 'error', `The file ${target} is missing`); return; }
        if (target && !known.has(target)) add(file, path, 'error', `This link goes to ${target}, which does not exist`);
        else if (anchor && target && !known.get(target).has(anchor)) add(file, path, 'warning', `There is no section named “${anchor}” on ${target}`);
        return;
      }
      if (IMAGE_KEYS.has(key) || key === 'type' || key === 'slug') return;
      const text = plain(value).toLowerCase();
      for (const w of words) {
        const word = w.trim().toLowerCase();
        if (!word) continue;
        const safe = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`(^|[^\\p{L}\\p{N}])${safe}($|[^\\p{L}\\p{N}])`, 'u').test(text)) add(file, path, 'warning', `Contains “${w.trim()}”, which is on your list of words to avoid`);
      }
    });
  }
  return found;
}
