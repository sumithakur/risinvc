// Page templates. The same code builds the site and draws the live preview in the editor.
import { esc, inline, plain, fill, safeUrl, isExternal, paragraphs, article, monthYear, dayMonthYear } from './text.js';
import { icons } from './icons.js';
import { designCss, sectionStyle, isHex, isDark } from './design.js';
import { lookCss, lookAt, groupName } from './looks.js';

const LIGHT = {
  dark: false,
  eyebrow: 'text-light-tertiary',
  heading: 'text-light-on-surface',
  em: 'italic font-normal text-light-primary',
  strong: 'font-bold',
  text: 'text-light-on-surface-variant',
  textStrong: 'font-semibold text-light-on-surface',
  card: 'bg-light-surface border-light-outline-variant',
  link: 'text-brand-oxblood hover:text-brand-oxblood-hover',
  line: 'border-light-outline-variant',
};
const DARK = {
  dark: true,
  eyebrow: 'text-dark-tertiary',
  heading: 'text-dark-on-surface',
  em: 'italic font-normal text-dark-tertiary',
  strong: 'font-bold',
  text: 'text-dark-on-surface-variant',
  textStrong: 'font-semibold text-dark-on-surface',
  card: 'bg-dark-surface-container border-dark-outline-variant',
  link: 'text-dark-tertiary hover:text-dark-on-surface',
  line: 'border-dark-outline-variant',
};
const BANDS = {
  light: 'bg-light-surface border-b border-light-outline-variant',
  dim: 'bg-light-surface-dim border-b border-light-outline-variant',
  lavender: 'bg-surface-lavender border-b border-light-outline-variant',
  dark: 'bg-brand-plum text-dark-on-surface',
  image: 'bg-brand-plum text-dark-on-surface',
};
const ownDark = (s) => s.theme === 'custom' && isHex(s.bg) && isDark(s.bg);
const tone = (s) => (s.theme === 'dark' || s.theme === 'image' || ownDark(s) ? DARK : LIGHT);
const band = (s) => (s.theme === 'custom' ? (ownDark(s) ? 'text-dark-on-surface' : 'border-b border-light-outline-variant') : BANDS[s.theme] || BANDS.light);
const GRID = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 md:grid-cols-2',
  3: 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4',
  5: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5',
};

export const visible = (list) => (list || []).filter((x) => !x.hidden);

/** Everything the templates need, from the content files. */
export function makeContext(files, options = {}) {
  const get = (name) => files[`content/${name}.json`] || {};
  const items = (name) => get(name).items || [];
  const pages = Object.entries(files)
    .filter(([p, v]) => v && p.startsWith('content/pages/'))
    .map(([path, page]) => ({ path, page }));
  const ventures = items('ventures');
  return {
    files,
    settings: get('settings'),
    ventures,
    team: items('team'),
    testimonials: items('testimonials'),
    events: items('events'),
    jobs: items('jobs'),
    news: items('news'),
    cases: items('cases'),
    groups: get('partners').groups || [],
    pages,
    vars: { ventures: visible(ventures).length },
    today: options.today || new Date().toISOString().slice(0, 10),
    edit: !!options.edit,
    media: options.media || ((p) => p),
    cssUrl: options.cssUrl || '/assets/site.css',
    jsUrl: options.jsUrl || '/assets/site.js',
  };
}

function tools(ctx, file) {
  const css = [[], [], [], []]; // boxes before the words inside them, and shared styles before single ones
  const known = new Map();
  /** Marks an element: the editor can find it, and its own style from "looks" applies to it. */
  const ed = (path, f = file) => {
    if (!f) return '';
    const ids = [];
    const use = (key, look, rank) => {
      if (!look || typeof look !== 'object') return;
      if (!known.has(key)) { const id = `e${known.size}`; known.set(key, id); css[rank].push(lookCss(id, look, ctx.edit)); }
      ids.push(known.get(key));
    };
    const { owner, name } = lookAt(ctx.files[f], path);
    const box = name.endsWith('@box') ? 0 : 2;
    const shared = k.section && groupName(path);
    if (shared) use(`${k.section._index}|${shared}`, k.section.looks?.[shared], box);
    use(`${f}|${path.replace(/\.\d+$/, '')}`, owner?.looks?.[name], box + 1);
    return `${ids.length ? ` data-el="${ids.join(' ')}"` : ''}${ctx.edit ? ` data-edit="${esc(f)}|${esc(path)}"` : ''}`;
  };
  const src = (p) => esc(ctx.media(safeUrl(p)));
  const img = (path, alt, cls, extra = '') =>
    path ? `<img src="${src(path)}" alt="${esc(plain(fill(alt, ctx.vars)))}" class="${cls}" loading="lazy" decoding="async"${extra}>` : '';
  const text = (v, t, cls = '') => inline(v, ctx.vars, { em: cls || 'italic', strong: t.textStrong });
  // Hyphenated words such as deep-tech stay on one line in headings.
  const head = (v, t) => inline(v, ctx.vars, { em: t.em, strong: t.strong })
    .replace(/(<[^>]*>)|([\p{L}]+-[\p{L}]+)/gu, (m, tag) => tag || `<span class="whitespace-nowrap">${m}</span>`);
  const attrs = (url) => {
    const u = safeUrl(url) || '#';
    return `href="${esc(u)}"${isExternal(u) ? ' target="_blank" rel="noopener"' : ''}`;
  };
  const arrow = (url) => (isExternal(url || '') ? icons.out() : icons.arrow());
  const button = (b, t, path) => {
    if (!b?.label) return '';
    const cls = b.style === 'outline' ? (t.dark ? 'btn-outline-dark' : 'btn-outline') : 'btn-primary';
    return `<a ${attrs(b.url)} class="btn ${cls}"${ed(path)}><span>${esc(fill(b.label, ctx.vars))}</span>${arrow(b.url)}</a>`;
  };
  const buttons = (list, t, path) =>
    list?.length ? `<div class="flex flex-col sm:flex-row flex-wrap gap-gutter-md pt-gutter-sm">${list.map((b, i) => button(b, t, `${path}.${i}.label`)).join('')}</div>` : '';
  const more = (link, t, path, field) =>
    link?.label ? `<a ${attrs(link.url)} class="more ${t.link}"${field === null ? '' : ed(field || `${path}.label`)}><span>${esc(fill(link.label, ctx.vars))}</span>${arrow(link.url)}</a>` : '';
  const k = { ctx, ed, css, src, img, text, head, attrs, button, buttons, more, arrow, section: null };
  return k;
}

function header(s, t, k, p, { tag = 'h2', wide = false } = {}) {
  if (!s.eyebrow && !s.heading && !s.text && !s.link?.label) return '';
  const middle = s.align === 'center' && !s.link?.label ? ' mx-auto items-center text-center' : '';
  const intro = `<div class="${wide ? 'max-w-5xl' : 'max-w-4xl 3xl:max-w-5xl'} flex flex-col gap-gutter-sm md:gap-gutter-md${middle}">
      ${s.eyebrow ? `<span class="eyebrow ${t.eyebrow}"${k.ed(`${p}.eyebrow`)}>${esc(s.eyebrow)}</span>` : ''}
      ${s.heading ? `<${tag} class="font-display ${tag === 'h1' ? 'text-display-lg' : 'text-display-md'} text-balance ${t.heading}"${k.ed(`${p}.heading`)}>${k.head(s.heading, t)}</${tag}>` : ''}
      ${s.text ? `<div class="flex flex-col gap-gutter-md font-body text-body-lg text-pretty ${t.text}"${k.ed(`${p}.text`)}>${paragraphs(s.text).map((x) => `<p>${k.text(x, t)}</p>`).join('')}</div>` : ''}
    </div>`;
  if (!s.link?.label) return intro;
  return `<div class="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md md:gap-gutter-2xl">${intro}<div class="shrink-0">${k.more(s.link, t, `${p}.link`)}</div></div>`;
}

const backdrop = (s, k, opacity = 'opacity-75') =>
  s.image
    ? `<div class="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <img src="${k.src(s.image)}" alt="" class="w-full h-full object-cover" data-parallax="0.18" decoding="async">
        ${(s.slides || []).filter((x) => x.image && !x.hidden).map((x) => `<img src="${k.src(x.image)}" alt="" class="slide w-full h-full object-cover" loading="lazy" decoding="async">`).join('')}
        <div class="absolute inset-0 bg-brand-plum ${opacity}"></div>
        <div class="absolute inset-0 bg-gradient-to-r from-brand-plum/70 to-transparent"></div>
      </div>`
    : '';

/** A grid of cards, or a carousel when the editor asks for one. The script adds its buttons. */
const deck = (s, t, grid, html, { tag = 'div', per = 3, attrs = '', style = '' } = {}) =>
  s.layout === 'moving'
    ? `<div class="loops${t.dark ? ' on-dark' : ''}" data-loops><div class="loop cards" data-loop="32"><${tag} class="run items-stretch"${style ? ` style="${style}"` : ''}${attrs}>${html}</${tag}></div></div>`
  : s.layout === 'carousel'
    ? `<div data-carousel${s.autoplay ? ' data-auto' : ''}${t.dark ? ' class="on-dark"' : ''}><${tag} class="track items-stretch" style="--per:${per}${style ? `;${style}` : ''}"${attrs}>${html}</${tag}></div>`
    : `<${tag} class="${grid}"${style ? ` style="${style}"` : ''}${attrs}>${html}</${tag}>`;

/** Card size and cards per row, chosen for each section. */
const CARD = { '': 1, medium: 1.2, large: 1.45 };
const PER = {
  2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4', 5: 'sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5', 6: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6',
};
const compact = (s, usual) => ({ per: PER[s.columns] ? s.columns : usual, grid: `grid ${PER[s.columns] || PER[usual]} gap-gutter-md items-stretch`, size: `--k:${CARD[s.cardSize] || 1}` });

const stack = (...parts) => `<div class="shell flex flex-col gap-gutter-xl md:gap-gutter-2xl">${parts.filter(Boolean).join('')}</div>`;

/** One small card for a news story, article or case study. item.i is its place in the list in `file`. */
function storyCard(x, k, t, { base, file, big = false }) {
  const at = (f) => k.ed(`items.${x.i}.${f}`, file);
  const cls = big ? 'w-full h-full aspect-[16/9] md:aspect-auto md:max-h-[280px] md:min-h-[220px]' : 'w-full h-full sm:h-auto sm:aspect-[16/9]';
  const picture = x.image
    ? `<div class="overflow-hidden relative"${at('image')}>${k.img(x.image, x.imageAlt || '', `${cls} ${big ? '' : 'absolute inset-0 sm:static'} object-cover zoom`)}</div>`
    : `<div class="${cls} bg-brand-plum flex items-center justify-center p-gutter-sm" aria-hidden="true"${at('image')}><span class="font-display text-title-lg text-dark-tertiary italic">${esc(x.category || 'News')}</span></div>`;
  return `<a ${k.attrs(storyUrl(x, base))} class="lift card compact bare ${t.card} hover:border-light-primary overflow-hidden ${big ? 'grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : 'grid grid-cols-[104px_minmax(0,1fr)] sm:flex sm:flex-col'}"${at('@box')}>
      ${picture}<div class="inner flex flex-col ${big ? 'justify-center' : 'flex-1'}"><span class="eyebrow ${t.eyebrow}"${at('date')}>${esc([x.category, monthYear(x.date)].filter(Boolean).join(' • '))}</span><h3 class="${big ? 'font-headline text-headline-sm' : 'card-title line-clamp-3'} ${t.heading}"${at('title')}>${esc(x.title)}</h3><p class="card-text ${big ? '' : 'line-clamp-2'} ${t.text}"${at('summary')}>${esc(x.summary)}</p>${file === 'content/news.json' ? `<p class="byline ${big ? '' : 'mt-auto '}${t.text}"${at('author')}>By ${esc(authorOf(x, k.ctx.settings))}</p>` : ''}</div>
    </a>`;
}

/** A section of story cards: the first one large if asked, the rest in a grid or carousel. */
function storySection(s, k, p, t, list, from) {
  if (!list.length) return '';
  const [first, ...rest] = s.featured ? list : [null, ...list];
  const size = compact(s, 4);
  return `<section${s._attrs} class="${s._band} band">${stack(
    header(s, t, k, p),
    `<div class="flex flex-col gap-gutter-md" style="${size.size}">${first ? storyCard(first, k, t, { ...from, big: true }) : ''}${rest.length ? deck(s, t, size.grid, rest.map((x) => storyCard(x, k, t, from)).join(''), { per: size.per, style: size.size }) : ''}</div>`
  )}</section>`;
}

// ---------------------------------------------------------------- sections

const sections = {
  hero(s, k, p) {
    const large = s.size === 'large';
    const dark = large || s.theme === 'dark' || s.theme === 'image';
    const t = dark ? DARK : LIGHT;
    const h1 = `<h1 class="font-display ${large ? 'text-display-xl' : 'text-display-lg'} text-balance ${t.heading}"${k.ed(`${p}.heading`)}>${k.head(s.heading, t)}</h1>`;
    const eyebrow = s.eyebrow ? `<div class="flex items-center gap-gutter-sm">${large ? '<span class="w-2 h-2 rounded-full bg-brand-violet shrink-0" aria-hidden="true"></span>' : ''}<span class="eyebrow ${t.eyebrow}"${k.ed(`${p}.eyebrow`)}>${esc(s.eyebrow)}</span></div>` : '';
    const intro = s.text ? `<p class="font-body text-body-lg max-w-3xl text-pretty ${t.text}"${k.ed(`${p}.text`)}>${k.text(s.text, t)}</p>` : '';
    const buttons = k.buttons(s.buttons, t, `${p}.buttons`);
    const shared = (key) => {
      const i = (k.ctx.settings.figures || []).findIndex((f) => f.key === key);
      return i < 0 ? null : { ...k.ctx.settings.figures[i], at: k.ed(`figures.${i}.value`, 'content/settings.json') };
    };
    const big = s.aside?.figure ? shared(s.aside.figure) : null;
    const aside = big || s.aside?.text || s.aside?.title ? `<div class="lg:col-span-4 lg:justify-self-end w-full lg:max-w-[460px] p-gutter-lg md:p-gutter-xl card ${dark ? 'bg-dark-surface-container/80 border-dark-outline-variant' : 'bg-surface-lavender border-light-outline-variant'} flex flex-col gap-gutter-sm">
        ${s.aside.label ? `<span class="eyebrow ${t.eyebrow}"${k.ed(`${p}.aside.label`)}>${esc(s.aside.label)}</span>` : ''}
        ${big ? `<span class="font-body text-figure ${t.heading}" data-count${big.at}>${esc(fill(big.value, k.ctx.vars))}</span>` : ''}
        ${s.aside.title ? `<span class="font-headline text-headline-sm ${t.heading}"${k.ed(`${p}.aside.title`)}>${esc(s.aside.title)}</span>` : ''}
        ${s.aside.text ? `<p class="font-body text-body-md ${s.aside.title || big ? t.text : t.heading}"${k.ed(`${p}.aside.text`)}>${k.text(s.aside.text, t)}</p>` : ''}
      </div>` : '';
    const facts = s.facts?.length ? `<dl class="lg:col-span-4 w-full lg:border-l ${t.line} lg:pl-gutter-xl flex flex-col">${s.facts.map((f, i) => `<div class="py-gutter-md border-t ${t.line} lg:first:border-t-0 flex flex-col gap-gutter-xs"${k.ed(`${p}.facts.${i}.title`)}><dt class="font-body text-title-lg ${dark ? t.heading : 'text-light-primary'}">${esc(f.title)}</dt><dd class="font-body text-body-sm ${t.text}">${k.text(f.text, t)}</dd></div>`).join('')}</dl>` : '';
    const numbers = (s.figures || []).map(shared).filter(Boolean);
    const note = k.ctx.settings.figuresNote;
    const strip = numbers.length ? `<div class="flex flex-col gap-gutter-lg border-t ${t.line} pt-gutter-xl"><dl class="grid grid-cols-2 lg:grid-cols-4 gap-gutter-xl">${numbers.map((f) => `<div class="flex flex-col-reverse justify-end gap-gutter-xs"${f.at}><dt class="font-body text-body-sm ${t.text}">${esc(fill(f.label, k.ctx.vars))}</dt><dd class="font-body text-figure tabular-nums ${dark ? t.heading : 'text-light-primary'}" data-count>${esc(fill(f.value, k.ctx.vars))}</dd></div>`).join('')}</dl>
        ${note && s.figures.includes('raised') ? `<p class="font-body text-body-sm ${t.text}"${k.ed('figuresNote', 'content/settings.json')}>${esc(note)}</p>` : ''}</div>` : '';
    const right = aside || facts;
    const top = right || dark
      ? `<div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl lg:gap-gutter-2xl items-end">
          <div class="${right ? 'lg:col-span-8' : 'lg:col-span-10'} flex flex-col gap-gutter-lg enter">${eyebrow}${h1}${intro}${buttons}</div>${right}</div>`
      : `<div class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg lg:gap-gutter-2xl items-end">
          <div class="${intro || buttons ? 'lg:col-span-8' : 'lg:col-span-10'} flex flex-col gap-gutter-lg enter">${eyebrow}${h1}</div>
          ${intro || buttons ? `<div class="lg:col-span-4 flex flex-col gap-gutter-lg enter">${intro}${buttons}</div>` : ''}</div>`;
    if (dark)
      return `<section${s._attrs} class="relative overflow-hidden bg-brand-plum text-dark-on-surface"${s.image && s.slides?.length ? ' data-slides' : ''}>
        ${backdrop(s, k, 'opacity-[0.72]')}
        <div class="relative z-10 shell ${large ? 'hero-pad' : 'band'} flex flex-col gap-gutter-2xl">${top}${strip}</div>
      </section>`;
    return `<section${s._attrs} class="${BANDS[s.theme] || BANDS.light}">
      <div class="shell band flex flex-col gap-gutter-xl md:gap-gutter-2xl">${top}${strip}
        ${s.image ? `<div${k.ed(`${p}.image`)}>${k.img(s.image, s.alt || '', 'w-full aspect-[4/3] md:aspect-[21/9] object-cover rounded-md')}</div>` : ''}
      </div>
    </section>`;
  },

  figures(s, k, p, t) {
    const own = s.items?.length;
    const list = own
      ? s.items.map((x, i) => ({ ...x, at: k.ed(`${p}.items.${i}.value`) }))
      : (s.keys || []).map((key) => {
          const i = (k.ctx.settings.figures || []).findIndex((f) => f.key === key);
          return i < 0 ? null : { ...k.ctx.settings.figures[i], at: k.ed(`figures.${i}.value`, 'content/settings.json') };
        }).filter(Boolean);
    const borders = ['border-brand-oxblood', 'border-light-primary', 'border-light-tertiary', 'border-brand-violet'];
    return `<section${s._attrs} class="${s._band} band-xs">${stack(
      header(s, t, k, p),
      `<div class="flex flex-col gap-gutter-lg"><dl class="grid grid-cols-2 lg:grid-cols-4 gap-x-gutter-md gap-y-gutter-xl md:gap-gutter-xl">${list
        .map((f, i) => `<div class="flex flex-col-reverse justify-end gap-gutter-xs border-l-2 ${borders[i % 4]} pl-gutter-md"${f.at}>
            <dt class="font-body text-body-sm ${t.text}">${esc(fill(f.label, k.ctx.vars))}</dt>
            <dd class="font-body text-figure tabular-nums ${t.dark ? 'text-dark-on-surface' : 'text-light-primary'}" data-count>${esc(fill(f.value, k.ctx.vars))}</dd>
          </div>`).join('')}</dl>
        ${s.showNote && k.ctx.settings.figuresNote ? `<p class="font-body text-body-sm ${t.text}"${k.ed('figuresNote', 'content/settings.json')}>${esc(k.ctx.settings.figuresNote)}</p>` : ''}</div>`
    )}</section>`;
  },

  logos(s, k, p, t) {
    // The main group first, then any extra groups. A partner in two groups shows once.
    const seen = new Set();
    const list = [s.group, ...(s.layout === 'moving' ? s.more || [] : [])].flatMap((key) => {
      const gi = k.ctx.groups.findIndex((g) => g.key === key);
      return gi < 0 ? [] : (k.ctx.groups[gi].items || []).map((x, i) => ({ ...x, i, gi }));
    }).filter((x) => {
      if (x.hidden) return false;
      const names = [x.name, x.name.match(/\(([A-Z]{3,})\)/)?.[1]].filter(Boolean);
      const again = names.some((n) => seen.has(n));
      names.forEach((n) => seen.add(n));
      return !again;
    });
    const at = (x) => k.ed(`groups.${x.gi}.items.${x.i}.name`, 'content/partners.json');
    const compact = s.size === 'compact';
    const picture = (x, cls) => (x.logo
      ? `<img src="${k.src(x.logo)}" alt="${esc(x.name)}" class="${cls}" loading="lazy" decoding="async">`
      : `<span class="font-body text-title-md text-light-on-surface text-center">${esc(x.name)}</span>`);
    if (s.layout === 'moving') {
      const n = Math.min(3, Math.max(1, Number(s.rows) || 1), Math.max(1, Math.floor(list.length / 5)));
      const whole = s.whole && safeUrl(s.link?.url);
      const cell = (x) => { const pic = picture(x, 'max-h-full max-w-full w-auto object-contain'); return `<li class="logo-cell"${at(x)}>${x.url && !whole ? `<a ${k.attrs(x.url)}>${pic}</a>` : pic}</li>`; };
      const rows = Array.from({ length: n }, (_, r) => `<div class="loop logos" data-loop="24"${r % 2 ? ' data-back' : ''}><ul class="run">${list.filter((x, i) => i % n === r).map(cell).join('')}</ul></div>`).join('');
      // One link over the whole section. The editor leaves it out, so everything stays clickable there.
      const cover = whole && !k.ctx.edit ? `<a ${k.attrs(s.link.url)} class="absolute inset-0 z-10"${s.link.label ? ' tabindex="-1" aria-hidden="true"' : ` aria-label="${esc(plain(s.heading) || 'Partners')}"`}></a>` : '';
      return `<section${s._attrs} class="${s._band} ${compact ? 'band-sm' : 'band'} relative" data-hold>${cover}${stack(
        header(s, t, k, p),
        `<div class="loops${s.grey ? ' grey' : ''}${t.dark ? ' on-dark' : ''}" data-loops>${rows}</div>`
      )}</section>`;
    }
    const cols = list.length === 6 ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6' : list.length <= 5 ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5' : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6';
    const tile = (x) => {
      const inner = picture(x, 'max-h-14 md:max-h-16 w-auto max-w-full');
      const cls = `tile ${compact ? 'h-24' : 'h-28 md:h-32'} p-gutter-md`;
      return x.url ? `<li><a ${k.attrs(x.url)} class="${cls} hover:border-light-primary"${at(x)}>${inner}</a></li>` : `<li class="${cls}"${at(x)}>${inner}</li>`;
    };
    return `<section${s._attrs} class="${s._band} ${compact ? 'band-sm' : 'band'}">${stack(
      header(s, t, k, p),
      deck(s, t, `grid ${cols} gap-gutter-sm md:gap-gutter-md`, list.map(tile).join(''), { tag: 'ul', per: 5 })
    )}</section>`;
  },

  sticky(s, k, p) {
    const t = DARK;
    const beside = s.layout === 'side' || s.layout === 'stack';
    const list = (s.items || []).map((x, i) => ({ ...x, i })).filter((x) => !x.hidden);
    const cols = beside ? (s.layout === 'stack' ? 'flex flex-col' : 'grid sm:grid-cols-2') : `grid ${PER[s.columns] || (list.length === 4 ? 'sm:grid-cols-2 xl:grid-cols-4' : PER[list.length === 2 ? 2 : 3])}`;
    const cards = `<div class="${cols} gap-gutter-md items-stretch" style="--k:${CARD[s.cardSize] || 1}">${list
      .map((x) => `<article class="card compact bg-dark-surface-dim/80 border-dark-outline-variant flex flex-col"${k.ed(`${p}.items.${x.i}.@box`)}>
          ${x.label ? `<span class="eyebrow ${t.eyebrow}"${k.ed(`${p}.items.${x.i}.label`)}>${esc(x.label)}</span>` : ''}
          <h3 class="font-headline text-headline-sm ${t.heading}"${k.ed(`${p}.items.${x.i}.title`)}>${k.head(x.title, t)}</h3>
          <p class="card-text ${t.text}"${k.ed(`${p}.items.${x.i}.text`)}>${k.text(x.text, t)}</p>
        </article>`).join('')}</div>`;
    return `<section${s._attrs} class="relative bg-brand-plum text-dark-on-surface">
      ${backdrop(s, k, 'opacity-[0.72]')}
      <div class="relative z-10 shell band ${beside ? 'grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl lg:gap-gutter-2xl items-center' : 'flex flex-col gap-gutter-xl lg:gap-gutter-2xl'}">
        ${beside ? `<div class="lg:col-span-5 ${s.layout === 'stack' ? 'self-start lg:sticky lg:top-28' : ''}">${header(s, t, k, p)}</div><div class="lg:col-span-7">${cards}</div>` : `${header(s, t, k, p)}${cards}`}
      </div>
    </section>`;
  },

  tabs(s, k, p, t) {
    const id = `tabs-${s._index}`;
    const list = s.tabs || [];
    return `<section${s._attrs} class="${s._band} band">${stack(
      `<div class="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-lg" data-tabs="${id}">
        ${header(s, t, k, p)}
        <div class="flex flex-wrap gap-gutter-sm" role="tablist" aria-label="${esc(plain(s.heading))}">${list
          .map((x, i) => `<button type="button" role="tab" id="${id}-tab-${i}" aria-controls="${id}-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" class="min-h-[44px] px-gutter-lg py-2.5 rounded border font-body text-label-lg transition-colors duration-150 border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:border-light-primary aria-selected:bg-light-primary aria-selected:text-light-on-primary aria-selected:border-light-primary"${k.ed(`${p}.tabs.${i}.label`)}>${esc(x.label)}</button>`)
          .join('')}</div>
      </div>`,
      list.map((x, i) => `<div role="tabpanel" id="${id}-${i}" aria-labelledby="${id}-tab-${i}"${i ? ' hidden' : ''} class="grid ${GRID[Math.min(5, Math.max(2, x.items?.length || 1))]} gap-gutter-md">${(x.items || [])
        .map((c, j) => `<div${k.ed(`${p}.tabs.${i}.items.${j}.@box`)} class="p-gutter-lg card ${t.card} flex flex-col gap-gutter-sm">
          ${c.label ? `<span class="eyebrow ${j === 0 ? 'text-brand-oxblood' : t.eyebrow}"${k.ed(`${p}.tabs.${i}.items.${j}.label`)}>${esc(c.label)}</span>` : ''}
          <h3 class="font-body text-title-lg ${t.heading}"${k.ed(`${p}.tabs.${i}.items.${j}.title`)}>${k.head(c.title, t)}</h3>
          <p class="font-body text-body-md ${t.text}"${k.ed(`${p}.tabs.${i}.items.${j}.text`)}>${k.text(c.text, t)}</p>
        </div>`).join('')}</div>`).join('')
    )}</section>`;
  },

  ventures(s, k, p, t) {
    const all = k.ctx.ventures.map((v, i) => ({ ...v, i })).filter((v) => !v.hidden);
    const list = s.show === 'featured' ? all.filter((v) => v.featured) : all;
    const sectors = [...new Set(all.map((v) => v.sector).filter(Boolean))];
    const rows = s.layout === 'rows';
    const size = compact(s, 4);
    // Without a logo file, the initials stand in for one.
    const initials = (n) => (n.match(/[A-Z]/g) || [n[0]]).slice(0, 2).join('');
    const mark = (v) => (v.logo
      ? `<img src="${k.src(v.logo)}" alt="" class="${rows ? 'max-h-[44px] max-w-[190px]' : 'max-h-full max-w-[150px]'} w-auto h-auto object-contain" loading="lazy" decoding="async">`
      : `<span class="w-10 h-10 rounded bg-brand-plum text-white font-display text-[18px] font-semibold tracking-tight flex items-center justify-center" aria-hidden="true">${esc(initials(v.name))}</span>`);
    const card = (v) => {
      const at = (f) => k.ed(`items.${v.i}.${f}`, 'content/ventures.json');
      const name = `<h3 class="${rows ? 'font-headline text-headline-sm' : 'card-title'} text-light-on-surface"${at('name')}>${esc(v.name)}</h3>`;
      const label = `<span class="eyebrow text-light-tertiary"${at('label')}>${esc(v.label)}</span>`;
      const text = `<p class="${rows ? 'font-body text-body-md' : 'card-text'} text-light-on-surface-variant"${at('text')}>${k.text(v.text, LIGHT)}</p>`;
      const body = rows
        ? `<div class="h-16 flex items-center"${at('logo')}>${mark(v)}</div>
           <div class="flex flex-col gap-gutter-xs">${name}${label}</div>
           ${text}
           <span class="${v.url ? 'text-brand-oxblood' : 'invisible'} hidden lg:inline-flex w-11 h-11 items-center justify-center rounded border border-light-outline-variant group-hover:border-brand-oxblood">${icons.out('w-5 h-5')}</span>`
        : `<div class="flex items-start justify-between gap-gutter-md"><div class="tile-logo"${at('logo')}>${mark(v)}</div>${v.url ? `<span class="corner">${icons.out('w-4 h-4')}</span>` : ''}</div>
           <div class="flex flex-col gap-1">${name}${label}</div>
           ${text}`;
      const cls = rows
        ? 'group grid grid-cols-1 md:grid-cols-[220px_minmax(200px,1fr)_minmax(0,1.6fr)] lg:grid-cols-[240px_minmax(220px,1fr)_minmax(0,1.6fr)_44px] gap-gutter-md md:gap-gutter-xl md:items-center py-gutter-lg xl:py-gutter-xl border-b border-light-outline-variant'
        : 'group h-full card compact bg-light-surface border-light-outline-variant flex flex-col';
      return `<li data-sector="${esc(v.sector)}">${v.url
        ? `<a ${k.attrs(v.url)} class="${rows ? '' : 'lift hover:border-light-primary '}${cls}" aria-label="${esc(v.name)} website"${at('@box')}>${body}</a>`
        : `<div class="${cls}"${at('@box')}>${body}</div>`}</li>`;
    };
    const filter = (label, value, on) =>
      `<button type="button" data-filter="${esc(value)}" aria-pressed="${on}" class="min-h-[44px] px-gutter-md rounded border font-body text-label-lg transition-colors duration-150 border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:border-light-primary aria-pressed:bg-light-primary aria-pressed:text-light-on-primary aria-pressed:border-light-primary">${esc(label)}</button>`;
    return `<section${s._attrs} class="${s._band} band">${stack(
      header(s, t, k, p),
      `<div class="flex flex-col ${rows ? '' : 'gap-gutter-xl'}">
        ${s.filters ? `<div class="flex flex-wrap gap-gutter-sm ${rows ? 'pb-gutter-xl border-b border-light-outline-variant' : ''}" data-filters role="group" aria-label="Filter ventures">${filter(`All (${list.length})`, '', true)}${sectors.map((x) => filter(x, x, false)).join('')}</div>` : ''}
        ${deck(s, t, rows ? 'flex flex-col' : size.grid, list.map(card).join(''), { tag: 'ul', attrs: ' data-filterable', per: size.per, style: rows ? '' : size.size })}
      </div>`
    )}</section>`;
  },

  cards(s, k, p, t) {
    const items = s.items || [];
    const list = items.map((x, i) => ({ ...x, i })).filter((x) => !x.hidden);
    const at = (i, f) => k.ed(`${p}.items.${i}.${f}`);
    const links = (x) => {
      const a = x.url && x.linkLabel ? k.more({ label: x.linkLabel, url: x.url }, t, '', `${p}.items.${x.i}.linkLabel`) : '';
      const b = x.moreUrl && x.moreLabel ? k.more({ label: x.moreLabel, url: x.moreUrl }, t, '', `${p}.items.${x.i}.moreLabel`) : '';
      return a || b ? `<div class="flex flex-wrap gap-x-gutter-lg mt-auto">${b}${a}</div>` : '';
    };
    const inner = (x) => `
      ${x.label ? `<span class="eyebrow ${t.eyebrow}"${at(x.i, 'label')}>${esc(x.label)}</span>` : ''}
      <h3 class="${x.image || x.points?.length ? 'font-headline text-headline-sm' : 'font-body text-title-lg'} ${t.heading}"${at(x.i, 'title')}>${k.head(x.title, t)}</h3>
      ${x.text ? `<div class="flex flex-col gap-gutter-sm font-body text-body-md ${t.text}"${at(x.i, 'text')}>${paragraphs(x.text).map((y) => `<p>${k.text(y, t)}</p>`).join('')}</div>` : ''}
      ${x.points?.length && s.layout === 'lines' ? `<ul class="flex flex-col mt-gutter-sm font-body text-body-md ${t.heading}">${x.points.map((y, j) => `<li class="py-gutter-sm md:py-gutter-md border-t ${t.line}"${k.ed(`${p}.items.${x.i}.points.${j}`)}>${k.text(y, t)}</li>`).join('')}</ul>` : ''}
      ${x.points?.length && s.layout !== 'lines' ? `<ul class="flex flex-col gap-gutter-sm font-body text-body-md ${t.text}">${x.points.map((y, j) => `<li class="flex gap-gutter-sm"${k.ed(`${p}.items.${x.i}.points.${j}`)}>${icons.check(`w-5 h-5 mt-0.5 ${t.dark ? 'text-dark-tertiary' : 'text-brand-oxblood'}`)}<span>${k.text(y, t)}</span></li>`).join('')}</ul>` : ''}
      ${links(x)}`;
    const body = s.layout === 'rows'
      ? `<div class="flex flex-col border-t ${t.line}">${list.map((x) => `<article${at(x.i, '@box')} class="grid grid-cols-1 ${x.image ? 'md:grid-cols-[260px_1fr] lg:grid-cols-[340px_1fr]' : ''} gap-gutter-lg md:gap-gutter-2xl py-gutter-lg md:py-gutter-xl border-b ${t.line} items-center">
          ${x.image ? `<div${at(x.i, 'image')}>${k.img(x.image, x.alt || x.title, 'w-full aspect-[16/9] object-cover rounded-md')}</div>` : ''}
          <div class="flex flex-col gap-gutter-sm max-w-2xl">${inner(x)}</div>
        </article>`).join('')}</div>`
      : s.layout === 'lines'
        ? `<div class="grid ${GRID[s.columns] || GRID[3]} gap-x-gutter-xl xl:gap-x-gutter-2xl gap-y-gutter-2xl">${list.map((x, n) => `<article${at(x.i, '@box')} class="border-t-2 ${s.columns === 2 && n % 2 ? 'border-brand-oxblood' : 'border-light-primary'} pt-gutter-lg flex flex-col gap-gutter-sm md:gap-gutter-md">${inner(x)}</article>`).join('')}</div>`
      : deck(s, t, `grid ${GRID[s.columns] || GRID[3]} gap-gutter-md md:gap-gutter-lg items-stretch`, list.map((x) => `<article${at(x.i, '@box')} class="card ${t.card} overflow-hidden flex flex-col ${s.columns === 2 && x.image ? 'xl:grid xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]' : ''}">
          ${x.image ? `<div class="${s.columns === 2 ? 'xl:relative' : ''}"${at(x.i, 'image')}>${k.img(x.image, x.alt || x.title, `w-full aspect-[16/10] object-cover ${s.columns === 2 ? 'xl:absolute xl:inset-0 xl:h-full xl:aspect-auto' : ''}`)}</div>` : ''}
          <div class="p-gutter-lg ${(s.columns || 3) < 4 ? 'md:p-gutter-xl' : ''} flex flex-col gap-gutter-sm md:gap-gutter-md flex-1">${inner(x)}</div>
        </article>`).join(''), { per: s.columns || 3 });
    if (s.theme === 'image')
      return `<section${s._attrs} class="relative overflow-hidden bg-brand-plum text-dark-on-surface">${backdrop(s, k)}<div class="relative z-10 band">${stack(header(s, t, k, p), body)}</div></section>`;
    return `<section${s._attrs} class="${s._band} band">${stack(header(s, t, k, p), body)}</section>`;
  },

  steps(s, k, p, t) {
    const n = (s.items || []).length;
    const cols = n >= 5 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5' : n === 4 ? GRID[4] : n === 2 ? GRID[2] : GRID[3];
    return `<section${s._attrs} class="${s._band} band">${stack(
      header(s, t, k, p),
      `<ol class="grid ${cols} gap-gutter-lg">${(s.items || []).map((x, i) => `<li${k.ed(`${p}.items.${i}.@box`)} class="flex flex-col gap-gutter-sm border-t-2 ${i === 0 ? 'border-brand-oxblood' : t.dark ? 'border-dark-outline-variant' : 'border-light-primary/20'} pt-gutter-md">
          <span class="eyebrow ${t.eyebrow}">${String(i + 1).padStart(2, '0')}</span>
          <h3 class="font-body text-title-lg ${t.heading}"${k.ed(`${p}.items.${i}.title`)}>${k.head(x.title, t)}</h3>
          <p class="font-body text-body-md ${t.text}"${k.ed(`${p}.items.${i}.text`)}>${k.text(x.text, t)}</p>
        </li>`).join('')}</ol>`
    )}</section>`;
  },

  tags(s, k, p, t) {
    return `<section${s._attrs} class="${s._band} band-sm">${stack(
      header(s, t, k, p),
      `<ul class="flex flex-wrap gap-gutter-sm">${(s.items || []).map((x, i) => `<li class="px-gutter-md py-2.5 rounded border ${t.card} font-body text-label-lg ${t.heading}"${k.ed(`${p}.items.${i}`)}>${esc(x)}</li>`).join('')}</ul>`
    )}</section>`;
  },

  results(s, k, p, t) {
    return `<section${s._attrs} class="${s._band} band">${stack(
      header(s, t, k, p),
      `<div class="grid ${GRID[3]} gap-gutter-md md:gap-gutter-lg">${(s.items || []).map((x, i) => `<article${k.ed(`${p}.items.${i}.@box`)} class="p-gutter-lg md:p-gutter-xl card ${t.card} flex flex-col gap-gutter-sm">
          ${x.figure ? `<span class="font-body text-figure ${t.dark ? 'text-dark-on-surface' : 'text-light-primary'}" data-count${k.ed(`${p}.items.${i}.figure`)}>${esc(x.figure)}</span>` : ''}
          <h3 class="font-body text-title-lg ${t.heading}"${k.ed(`${p}.items.${i}.name`)}>${esc(x.name)}</h3>
          <p class="font-body text-body-md ${t.text}"${k.ed(`${p}.items.${i}.result`)}>${k.text(x.result, t)}</p>
          ${x.with ? `<p class="font-body text-body-sm ${t.text} mt-auto pt-gutter-sm border-t ${t.line}"${k.ed(`${p}.items.${i}.with`)}>With ${esc(x.with)}</p>` : ''}
        </article>`).join('')}</div>`
    )}</section>`;
  },

  testimonials(s, k, p, t) {
    const list = k.ctx.testimonials.map((x, i) => ({ ...x, i })).filter((x) => !x.hidden);
    if (!list.length) return '';
    return `<section${s._attrs} class="${s._band} band">${stack(
      header(s, t, k, p),
      deck(s, t, `grid ${GRID[list.length % 2 === 0 ? 2 : 3]} gap-gutter-md md:gap-gutter-lg`, list.map((x) => {
        const at = (f) => k.ed(`items.${x.i}.${f}`, 'content/testimonials.json');
        const initials = x.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('');
        return `<figure${at('@box')} class="p-gutter-lg md:p-gutter-xl card ${t.card} flex flex-col justify-between gap-gutter-lg">
          <blockquote class="font-body text-body-md ${t.heading}"${at('quote')}>“${k.text(x.quote, t)}”</blockquote>
          <figcaption class="flex items-center gap-gutter-md">
            ${x.photo ? k.img(x.photo, '', 'w-11 h-11 rounded-full object-cover') : `<span class="w-11 h-11 rounded-full bg-light-surface-container text-light-primary font-body text-label-lg flex items-center justify-center shrink-0" aria-hidden="true">${esc(initials)}</span>`}
            <span class="flex flex-col"><span class="font-body text-label-lg ${t.heading}"${at('name')}>${esc(x.name)}</span><span class="font-body text-body-sm ${t.text}"${at('role')}>${esc(x.role)}</span></span>
          </figcaption>
        </figure>`;
      }).join(''), { per: 2 })
    )}</section>`;
  },

  team(s, k, p, t) {
    const list = k.ctx.team.map((x, i) => ({ ...x, i })).filter((x) => !x.hidden);
    const at = (x, f) => k.ed(`items.${x.i}.${f}`, 'content/team.json');
    const size = compact(s, 3);
    const small = s.style === 'small';
    // With full biographies each person gets a wide card, unless cards per row or a carousel is chosen.
    const flip = !small && s.detail && s.flip;
    const wide = !small && !flip && s.detail && !s.columns && s.layout !== 'carousel';
    const li = (x) => (x.linkedin ? `<a ${k.attrs(x.linkedin)} class="w-11 h-11 shrink-0 inline-flex items-center justify-center rounded border ${t.line} text-[#0A66C2] hover:border-light-primary" aria-label="${esc(x.name)} on LinkedIn">${icons.linkedin('w-5 h-5')}</a>` : '');
    const photo = (x, cls) => (x.photo ? `<div class="shrink-0"${at(x, 'photo')}>${k.img(x.photo, x.name, `${cls} object-cover grayscale`)}</div>` : '');
    // Every large photo has the same shape. How close a face is and where it sits is set for each person.
    const within = (v, low, high, usual) => (Number.isFinite(+v) && v !== '' && v != null ? Math.min(high, Math.max(low, +v)) : usual);
    const portrait = (x, cls = '') => {
      if (!x.photo) return '';
      const at2 = `${within(x.photoX, 0, 100, 50)}% ${within(x.photoY, 0, 100, 10)}%`, near = within(x.photoZoom, 100, 250, 100) / 100;
      return `<div class="portrait"${at(x, 'photo')}>${k.img(x.photo, x.name, `${cls} object-cover grayscale`, ` style="object-position:${at2};transform-origin:${at2}${near > 1 ? `;scale:${near}` : ''}"`)}</div>`;
    };
    const role = (x) => `<span class="eyebrow ${t.eyebrow}"${at(x, 'role')}>${esc(x.role)}</span>`;
    const name = (x, cls) => `<h3 class="${cls} ${t.heading}"${at(x, 'name')}>${esc(x.name)}</h3>`;
    const who = (x) => `<div class="who flex items-start justify-between gap-gutter-md flex-1"><div class="flex flex-col gap-1">${small ? name(x, 'card-title') + role(x) : role(x) + name(x, 'font-headline text-headline-sm')}</div>${li(x)}</div>`;
    const words = (x, f) => `<div class="flex flex-col gap-gutter-sm card-text ${t.text}"${at(x, f)}>${paragraphs(x[f]).map((y) => `<p>${k.text(y, t)}</p>`).join('')}</div>`;
    const text = (x) => words(x, s.detail && !small && x.bio ? 'bio' : 'short');
    const more = (x) => (small && s.detail && x.bio ? `<details class="mt-auto group/bio"><summary class="more ${t.link}">Full biography ${icons.down('w-4 h-4 group-open/bio:rotate-180')}</summary>${words(x, 'bio')}</details>` : '');
    const tags = (x) => (s.detail && x.tags?.length ? `<ul class="flex flex-wrap gap-1.5">${x.tags.map((g, j) => `<li class="px-2.5 py-1 rounded bg-surface-lavender border border-light-outline-variant font-body text-[12.5px] leading-4 text-light-primary"${at(x, `tags.${j}`)}>${esc(g)}</li>`).join('')}</ul>` : '');
    const card = (x) => {
      if (small) return `<article class="card compact ${t.card} flex flex-col"${at(x, '@box')}><div class="flex items-center gap-gutter-md">${photo(x, 'face object-[50%_15%]')}${who(x)}</div>${text(x)}${tags(x)}${more(x)}</article>`;
      if (flip && x.bio) return `<article class="card compact bare flip rise ${t.card}" data-flip="${x.i}"${at(x, '@box')}>
          <div class="side flex flex-col">${portrait(x)}<div class="inner flex flex-col flex-1">${who(x)}${words(x, 'short')}<button type="button" class="more mt-auto ${t.link}" data-turn>Full biography<span class="sr-only"> of ${esc(x.name)}</span> ${icons.turn('w-4 h-4')}</button></div></div>
          <div class="side back inner flex flex-col">${who(x)}${words(x, 'bio')}${tags(x)}<button type="button" class="more mt-auto ${t.link}" data-turn>${icons.turn('w-4 h-4')} Back<span class="sr-only"> to the photo of ${esc(x.name)}</span></button></div></article>`;
      if (wide) return `<article class="card compact person ${t.card}"${at(x, '@box')}>${photo(x, 'w-full aspect-[4/3] sm:aspect-square object-[50%_20%] rounded-md')}<div class="flex flex-col gap-gutter-sm md:gap-3">${who(x)}<div class="max-w-4xl">${text(x)}</div>${tags(x)}</div></article>`;
      return `<article class="card compact bare lift rise ${t.card} overflow-hidden flex flex-col"${at(x, '@box')}>${portrait(x, 'zoom')}<div class="inner flex flex-col">${who(x)}${text(x)}${tags(x)}</div></article>`;
    };
    return `<section${s._attrs} class="${s._band} band">${stack(header(s, t, k, p), deck(s, t, wide ? 'flex flex-col gap-gutter-md' : size.grid, list.map(card).join(''), { per: size.per, style: size.size }))}</section>`;
  },

  news(s, k, p, t) {
    const all = sortedNews(k.ctx);
    return storySection(s, k, p, t, s.limit ? all.slice(0, s.limit) : all, { base: '/news', file: 'content/news.json' });
  },

  cases(s, k, p, t) {
    const all = sortedStories(k.ctx.cases);
    if (!all.length && k.ctx.edit) return `<section${s._attrs} class="${s._band} py-gutter-lg"><div class="shell font-body text-body-sm text-light-on-surface-variant border border-dashed border-light-outline rounded-md p-gutter-md">The Case studies section stays hidden on the website until you add one under Lists, Case studies.</div></section>`;
    return storySection(s, k, p, t, (s.limit ? all.slice(0, s.limit) : all).map((x) => ({ ...x, category: x.sector || 'Case study' })), { base: '/case-studies', file: 'content/cases.json' });
  },


  events(s, k, p, t) {
    const now = k.ctx.today;
    const list = k.ctx.events.map((x, i) => ({ ...x, i })).filter((x) => !x.hidden && x.title);
    if (!list.length) return k.ctx.edit ? `<section${s._attrs} class="${s._band} py-gutter-lg"><div class="shell font-body text-body-sm text-light-on-surface-variant border border-dashed border-light-outline rounded-md p-gutter-md">The Events section stays hidden on the website until you add an event under Lists, Events.</div></section>` : '';
    const state = (x) => (x.start > now ? 'Upcoming' : (x.end || x.start) >= now ? 'On now' : 'Past');
    const order = { 'On now': 0, Upcoming: 1, Past: 2 };
    list.sort((a, b) => order[state(a)] - order[state(b)] || (state(a) === 'Past' ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start)));
    return `<section${s._attrs} class="${s._band} band">${stack(
      header(s, t, k, p),
      `<div class="grid ${GRID[3]} gap-gutter-md md:gap-gutter-lg">${list.map((x) => {
        const at = (f) => k.ed(`items.${x.i}.${f}`, 'content/events.json');
        return `<article${at('@box')} class="card ${t.card} overflow-hidden flex flex-col">${x.image ? k.img(x.image, x.title, 'w-full aspect-[16/10] object-cover') : ''}
          <div class="p-gutter-lg flex flex-col gap-gutter-sm flex-1"><span class="eyebrow ${t.eyebrow}">${state(x)}</span><h3 class="font-headline text-headline-sm ${t.heading}"${at('title')}>${esc(x.title)}</h3>
          <p class="font-body text-label-lg ${t.heading}"${at('start')}>${esc([x.end && x.end !== x.start ? `${dayMonthYear(x.start)} to ${dayMonthYear(x.end)}` : dayMonthYear(x.start), x.place].filter(Boolean).join(' • '))}</p>
          ${x.text ? `<p class="font-body text-body-md ${t.text}"${at('text')}>${k.text(x.text, t)}</p>` : ''}${x.url ? `<div class="mt-auto">${k.more({ label: x.linkLabel || 'Event details', url: x.url }, t, '', null)}</div>` : ''}</div></article>`;
      }).join('')}</div>`
    )}</section>`;
  },

  jobs(s, k, p, t) {
    const list = k.ctx.jobs.map((x, i) => ({ ...x, i })).filter((x) => !x.hidden && x.title);
    return `<section${s._attrs} class="${s._band} band">${stack(
      header(s, t, k, p),
      list.length
        ? `<div class="flex flex-col gap-gutter-md">${list.map((x) => {
            const at = (f) => k.ed(`items.${x.i}.${f}`, 'content/jobs.json');
            const apply = x.url || `mailto:${k.ctx.settings.contact?.email}?subject=${encodeURIComponent(`Application: ${x.title}`)}`;
            return `<article${at('@box')} class="p-gutter-lg md:p-gutter-xl card ${t.card} flex flex-col md:flex-row md:items-center justify-between gap-gutter-lg"><div class="flex flex-col gap-gutter-sm max-w-3xl"><span class="eyebrow ${t.eyebrow}"${at('place')}>${esc([x.place, x.kind].filter(Boolean).join(' • '))}</span><h3 class="font-headline text-headline-sm ${t.heading}"${at('title')}>${esc(x.title)}</h3><div class="flex flex-col gap-gutter-sm font-body text-body-md ${t.text}"${at('text')}>${paragraphs(x.text).map((y) => `<p>${k.text(y, t)}</p>`).join('')}</div></div><a ${k.attrs(apply)} class="btn btn-primary shrink-0">Apply ${icons.arrow()}</a></article>`;
          }).join('')}</div>`
        : `<div class="p-gutter-lg md:p-gutter-xl card ${t.card}"><p class="font-body text-body-lg ${t.text}"${k.ed(`${p}.emptyText`)}>${k.text(s.emptyText, t)}</p></div>`
    )}</section>`;
  },

  split(s, k, p, t) {
    const words = `<div class="flex flex-col gap-gutter-lg">${header(s, t, k, p)}
        ${s.points?.length ? `<ul class="flex flex-col gap-gutter-sm">${s.points.map((x, i) => `<li class="flex gap-gutter-sm font-body text-body-md ${t.text}"${k.ed(`${p}.points.${i}`)}>${icons.check(`w-5 h-5 mt-0.5 ${t.dark ? 'text-dark-tertiary' : 'text-brand-oxblood'}`)}<span>${k.text(x, t)}</span></li>`).join('')}</ul>` : ''}
        ${k.buttons(s.buttons, t, `${p}.buttons`)}</div>`;
    if (!s.image) return `<section${s._attrs} class="${s._band} band"><div class="shell">${words}</div></section>`;
    return `<section${s._attrs} class="${s._band} band"><div class="shell grid grid-cols-1 lg:grid-cols-2 gap-gutter-xl lg:gap-gutter-2xl items-center">
        <div class="${s.flip ? 'lg:order-2' : ''}"${k.ed(`${p}.image`)}>${k.img(s.image, s.alt || '', 'w-full aspect-[4/3] object-cover rounded-md')}</div>${words}</div></section>`;
  },

  photo(s, k, p) {
    if (!s.image) return '';
    return `<section${s._attrs} class="bg-light-surface pt-gutter-lg md:pt-gutter-2xl"><div class="shell"${k.ed(`${p}.image`)}>${k.img(s.image, s.alt || '', 'w-full aspect-[4/3] md:aspect-[5/2] object-cover rounded-md')}</div></section>`;
  },

  cta(s, k, p, t) {
    const card = s.card?.title;
    const buttons = k.buttons(s.buttons, t, `${p}.buttons`);
    return `<section${s._attrs} class="${s._band} ${card ? 'band' : 'band-sm'}"><div class="shell grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl lg:gap-gutter-2xl items-center">
        <div class="lg:col-span-7">${header(s, t, k, p)}</div>
        <div class="lg:col-span-5 ${card ? `p-gutter-lg md:p-gutter-xl card ${t.dark || s.theme === 'lavender' ? t.card : 'bg-surface-lavender border-light-outline-variant'} flex flex-col gap-gutter-md` : 'lg:flex lg:justify-end'}">
          ${card ? `${s.card.label ? `<span class="eyebrow ${t.eyebrow}"${k.ed(`${p}.card.label`)}>${esc(s.card.label)}</span>` : ''}<h3 class="font-headline text-headline-sm ${t.heading}"${k.ed(`${p}.card.title`)}>${k.head(s.card.title, t)}</h3><p class="font-body text-body-md ${t.text}"${k.ed(`${p}.card.text`)}>${k.text(s.card.text, t)}</p>` : ''}
          ${buttons}
        </div>
      </div></section>`;
  },

  contact(s, k, p, t) {
    const c = k.ctx.settings.contact || {};
    const at = (f) => k.ed(`contact.${f}`, 'content/settings.json');
    const row = (icon, label, value, f) => (value ? `<div class="flex gap-gutter-md items-start"${at(f)}>${icon('w-5 h-5 mt-1 text-brand-oxblood')}<div class="flex flex-col"><dt class="font-body text-body-sm ${t.text}">${label}</dt><dd class="font-body text-body-lg ${t.heading}">${value}</dd></div></div>` : '');
    const offices = (s.offices || []).map((o, i) => `<div class="p-gutter-lg card ${t.card} flex flex-col gap-gutter-xs"><h3 class="font-body text-title-md ${t.heading}"${k.ed(`${p}.offices.${i}.title`)}>${esc(o.title)}</h3><p class="font-body text-body-md ${t.text}"${k.ed(`${p}.offices.${i}.text`)}>${esc(o.text)}</p></div>`).join('');
    const map = s.map && c.mapQuery ? `<iframe title="Map to the Risin Ventures office" src="https://www.google.com/maps?q=${encodeURIComponent(c.mapQuery)}&amp;output=embed" class="w-full h-72 lg:h-full lg:min-h-[380px] rounded-md border border-light-outline-variant bg-light-surface-dim" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>` : '';
    const side = map || (offices ? `<div class="flex flex-col gap-gutter-md">${offices}</div>` : '');
    return `<section${s._attrs} class="${s._band} band"><div class="shell grid grid-cols-1 lg:grid-cols-2 gap-gutter-xl lg:gap-gutter-2xl">
        <div class="flex flex-col gap-gutter-xl">${header(s, t, k, p)}
          <dl class="flex flex-col gap-gutter-lg">
            ${row(icons.mail, 'Email', c.email ? `<a class="inline-flex min-h-[44px] items-center underline underline-offset-4" href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '', 'email')}
            ${row(icons.phone, 'Phone', c.phone ? `<a class="inline-flex min-h-[44px] items-center underline underline-offset-4" href="tel:${esc(c.phone.replace(/[^+\d]/g, ''))}">${esc(c.phone)}</a>` : '', 'phone')}
            ${row(icons.clock, 'Office hours', esc(c.hours), 'hours')}
            ${row(icons.pin, 'Address', esc(c.address), 'address')}
          </dl>
          ${map && offices ? `<div class="flex flex-col gap-gutter-md">${offices}</div>` : ''}
          ${social(k, t)}
        </div>
        ${side ? `<div>${side}</div>` : ''}
      </div></section>`;
  },

  form(s, k, p, t) {
    const f = k.ctx.settings.forms || {};
    const c = k.ctx.settings.contact || {};
    const id = `form-${s.name || s._index}`;
    // Articles go to the private list in the editor. Everything else goes to the address set for all forms.
    const inbox = s.send === 'articles';
    const live = inbox ? '/forms/article' : safeUrl(f.endpoint);
    const own = s.send === 'server'; // never falls back to the visitor's email app
    const input = (x, i) => {
      if (x.hidden) return '';
      const only = x.roles?.length ? ` data-roles="${esc(x.roles.join('|'))}"` : '';
      if (x.kind === 'title') return `<div class="sm:col-span-2 flex flex-col gap-1 pt-gutter-lg mt-gutter-sm border-t border-light-outline-variant first:border-t-0 first:pt-0 first:mt-0 [[data-role-tabs]+&]:border-t-0 [[data-role-tabs]+&]:pt-0 [[data-role-tabs]+&]:mt-0"${only}><h3 class="font-headline text-headline-sm text-light-on-surface"${k.ed(`${p}.fields.${i}.label`)}>${esc(x.label)}</h3>${x.help ? `<p class="font-body text-body-sm text-light-on-surface-variant"${k.ed(`${p}.fields.${i}.help`)}>${esc(x.help)}</p>` : ''}</div>`;
      const fid = `${id}-${x.name}`;
      const at = k.ed(`${p}.fields.${i}.label`);
      const base = `id="${fid}" name="${esc(x.name)}"${x.required ? ' required' : ''}${x.help ? ` aria-describedby="${fid}-help"` : ''}${x.placeholder ? ` placeholder="${esc(x.placeholder)}"` : ''}${{ name: ' autocomplete="name"', email: ' autocomplete="email"', phone: ' autocomplete="tel"', company: ' autocomplete="organization"' }[x.name] || ''}`;
      if (x.kind === 'checkbox') return `<div class="sm:col-span-2 flex items-start gap-3"${only}><input type="checkbox" id="${fid}" name="${esc(x.name)}" value="Yes"${x.required ? ' required' : ''} class="form-checkbox mt-1 h-5 w-5 shrink-0 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"><label for="${fid}" class="font-body text-body-md text-light-on-surface-variant"${at}>${esc(x.label)}</label></div>`;
      const optional = x.required ? '' : ' <span class="font-normal text-light-on-surface-variant">(optional)</span>';
      const hint = x.help ? `<p id="${fid}-help" class="font-body text-body-sm text-light-on-surface-variant"${k.ed(`${p}.fields.${i}.help`)}>${esc(x.help)}</p>` : '';
      if (x.kind === 'pick' || x.kind === 'picks') {
        const one = x.kind === 'pick';
        return `<fieldset class="flex flex-col min-w-0 ${x.half ? '' : 'sm:col-span-2'}"${only}${!one && x.required ? ' data-need' : ''}${x.help ? ` aria-describedby="${fid}-help"` : ''}>
          <legend class="font-body text-label-lg text-light-on-surface mb-gutter-sm"${at}>${esc(x.label)}${optional}</legend>
          <div class="flex flex-wrap gap-gutter-sm">${(x.options || []).map((o) => `<label class="choice"><input type="${one ? 'radio' : 'checkbox'}" name="${esc(x.name)}" value="${esc(o)}"${one && x.required ? ' required' : ''}><span>${esc(o)}</span></label>`).join('')}</div>${hint ? `<div class="mt-gutter-sm">${hint}</div>` : ''}
        </fieldset>`;
      }
      const long = ['textarea', 'article', 'file'].includes(x.kind);
      const control = x.kind === 'article'
        ? `<textarea ${base} data-compose rows="14" class="field form-textarea"></textarea>`
        : x.kind === 'file'
        ? `<input type="file" ${base} accept="application/pdf,.pdf" class="upload">`
        : x.kind === 'textarea'
        ? `<textarea ${base} rows="${x.rows || 6}" class="field form-textarea"></textarea>`
        : x.kind === 'select'
          ? `<select ${base} class="field form-select"><option value="">Choose one</option>${(x.options || []).map((o) => `<option>${esc(o)}</option>`).join('')}</select>`
          : `<input type="${['email', 'tel', 'url'].includes(x.kind) ? x.kind : 'text'}" ${base} class="field">`;
      return `<div class="flex flex-col gap-gutter-sm ${(long && !x.half) || x.wide ? 'sm:col-span-2' : ''}"${only}>
          <label for="${fid}" id="${fid}-label" class="font-body text-label-lg text-light-on-surface"${at}>${esc(x.label)}${optional}</label>
          ${control}${hint}
        </div>`;
    };
    const roles = s.roles?.length ? `<div class="sm:col-span-2 flex flex-wrap gap-gutter-sm pb-gutter-lg border-b border-light-outline-variant" data-role-tabs role="group" aria-label="Type of application">${s.roles.map((r, i) => `<button type="button" data-role="${esc(r)}" aria-pressed="${i === 0}" class="w-full sm:w-auto min-h-[44px] px-gutter-md xl:px-gutter-lg rounded border font-body text-label-lg transition-colors duration-150 border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:border-light-primary aria-pressed:bg-light-primary aria-pressed:text-light-on-primary aria-pressed:border-light-primary">${esc(r)}</button>`).join('')}<input type="hidden" name="role" value="${esc(s.roles[0])}"></div>` : '';
    const form = `<form action="${live ? esc(live) : '#'}" method="post" data-form data-name="${esc(s.name)}" data-endpoint="${esc(live)}" data-email="${esc(c.email)}" data-subject="${esc(plain(s.heading))}" data-thanks="${esc(s.thanks || f.thanks)}"${inbox ? ' data-inbox' : ''}${own ? ' data-own' : ''}${(s.fields || []).some((x) => x.kind === 'file' && !x.hidden) ? ' enctype="multipart/form-data"' : ''} class="p-gutter-lg md:p-gutter-xl xl:p-gutter-2xl card bg-light-surface border-light-outline-variant grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg">
          ${roles}${(s.fields || []).map(input).join('')}
          ${inbox ? `<div class="trap" aria-hidden="true"><label>Leave this empty <input name="leave_empty" tabindex="-1" autocomplete="off"></label></div>` : ''}
          <div class="sm:col-span-2 flex flex-col gap-gutter-sm items-start">
            <button type="submit" class="btn btn-primary w-full sm:w-auto"${k.ed(`${p}.submit`)}>${esc(s.submit || 'Send')}</button>
            <p class="font-body text-body-sm text-light-on-surface-variant" data-form-note role="status">${live || own ? '' : 'This opens your email app with your answers filled in.'}</p>
          </div>
        </form>${!k.ctx.edit && (s.fields || []).some((x) => x.kind === 'article') ? '<script type="module" src="/assets/compose.js"></script>' : ''}`;
    // With an overview, the form sits in a second tab.
    const parts = (s.overview || []).map((x, i) => ({ ...x, i })).filter((x) => !x.hidden);
    const names = [s.overviewTab || 'Overview', s.formTab || 'Application'];
    const body = !parts.length ? form : `<div class="flex flex-col gap-gutter-lg">
        <div class="flex gap-gutter-lg border-b border-light-outline-variant" role="tablist" aria-label="${esc(plain(s.heading))}">${['overview', 'application'].map((x, i) => `<button type="button" role="tab" id="${id}-tab-${x}" aria-controls="${id}-${x}" data-hash="${x}" aria-selected="${!i}" tabindex="${i ? -1 : 0}" class="line-tab ${t.heading}"${k.ed(`${p}.${i ? 'formTab' : 'overviewTab'}`)}>${esc(names[i])}</button>`).join('')}</div>
        <div role="tabpanel" id="${id}-overview" aria-labelledby="${id}-tab-overview" class="flex flex-col gap-gutter-xl">
          ${parts.map((x) => `<div class="flex flex-col gap-gutter-sm"${k.ed(`${p}.overview.${x.i}.@box`)}>
            ${x.title ? `<h2 class="font-headline text-headline-sm ${t.heading}"${k.ed(`${p}.overview.${x.i}.title`)}>${k.head(x.title, t)}</h2>` : ''}
            ${x.text ? `<div class="flex flex-col gap-gutter-sm max-w-3xl font-body text-body-lg ${t.text}"${k.ed(`${p}.overview.${x.i}.text`)}>${paragraphs(x.text).map((y) => `<p>${k.text(y, t)}</p>`).join('')}</div>` : ''}
            ${x.points?.length ? `<ul class="flex flex-col gap-gutter-sm max-w-3xl font-body text-body-lg ${t.text}">${x.points.map((y, j) => `<li class="flex gap-gutter-sm"${k.ed(`${p}.overview.${x.i}.points.${j}`)}>${icons.check(`w-5 h-5 mt-1 shrink-0 ${t.dark ? 'text-dark-tertiary' : 'text-brand-oxblood'}`)}<span>${k.text(y, t)}</span></li>`).join('')}</ul>` : ''}
          </div>`).join('')}
          <div><button type="button" class="btn btn-primary w-full sm:w-auto" data-open-tab="${id}-tab-application"${k.ed(`${p}.start`)}>${esc(s.start || 'Start application')}</button></div>
        </div>
        <div role="tabpanel" id="${id}-application" aria-labelledby="${id}-tab-application" hidden>${form}</div>
        <noscript><style>#${id}-application{display:block!important}</style></noscript>
      </div>`;
    const side = s.layout === 'side';
    const words = header(s, t, k, p, { tag: s.layout === 'side' && s._index === 0 ? 'h1' : 'h2' });
    if (!side) return `<section${s._attrs} class="${s._band} band"><div class="shell"><div class="narrow flex flex-col gap-gutter-xl">${words}${body}</div></div></section>`;
    const at = (x) => k.ed(`contact.${x}`, 'content/settings.json');
    const line = (title, body, attr) => `<div class="py-gutter-md border-t border-light-outline-variant first:border-t-0 first:pt-0 last:pb-0 flex flex-col"${attr}><dt class="font-body text-title-md text-light-on-surface">${esc(title)}</dt><dd class="font-body text-body-sm text-light-on-surface-variant">${body}</dd></div>`;
    const details = s.contact ? `<div class="p-gutter-lg xl:p-gutter-xl card ${t.dark ? t.card : 'bg-surface-lavender border-light-outline-variant'} flex flex-col gap-gutter-md">
        <dl class="flex flex-col">
          ${line('Doha, headquarters', `${esc(c.address)}<br>${esc(c.hours)}`, at('address'))}
          ${line('Email and phone', `<a class="inline-flex min-h-[44px] items-center underline underline-offset-4" href="mailto:${esc(c.email)}">${esc(c.email)}</a><br><a class="inline-flex min-h-[44px] items-center underline underline-offset-4" href="tel:${esc(String(c.phone || '').replace(/[^+\d]/g, ''))}">${esc(c.phone)}</a>`, at('email'))}
          ${(s.offices || []).map((o, i) => line(o.title, esc(o.text), k.ed(`${p}.offices.${i}.title`))).join('')}
        </dl></div>` : '';
    return `<section${s._attrs} class="${s._band} band"><div class="shell grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl xl:gap-gutter-2xl items-start">
        <div class="lg:col-span-5 xl:col-span-4 flex flex-col gap-gutter-xl${parts.length ? ' lg:sticky lg:top-28' : ''}">${words}<div class="hidden lg:block">${details}</div></div>
        <div class="lg:col-span-7 xl:col-span-8">${body}</div>
        <div class="lg:hidden">${details}</div>
      </div></section>`;
  },
};

// ---------------------------------------------------------------- free sections: columns filled with any elements

const videoId = (u) => String(u || '').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{6,20})/)?.[1];
const vimeoId = (u) => String(u || '').match(/vimeo\.com\/(?:video\/)?(\d{5,12})/)?.[1];
const blocks = {
  label: (b, k, p, t) => `<span class="eyebrow ${t.eyebrow}"${k.ed(`${p}.text`)}>${esc(b.text)}</span>`,
  heading: (b, k, p, t) => {
    const tag = b.level === 'small' ? 'h3' : 'h2';
    return `<${tag} class="${{ large: 'font-display text-display-lg', small: 'font-headline text-headline-sm' }[b.level] || 'font-display text-display-md'} text-balance ${t.heading}"${k.ed(`${p}.text`)}>${k.head(b.text, t)}</${tag}>`;
  },
  text: (b, k, p, t) => `<div class="flex flex-col gap-gutter-sm font-body text-body-md ${t.text}"${k.ed(`${p}.text`)}>${paragraphs(b.text).map((x) => `<p>${k.text(x, t)}</p>`).join('')}</div>`,
  button: (b, k, p, t) => `<div class="flex">${k.button(b, t, `${p}.label`)}</div>`,
  image: (b, k, p) => {
    if (!b.image) return k.ctx.edit ? '<div class="empty-block">Choose a picture</div>' : '';
    const pic = k.img(b.image, b.alt || '', 'w-full h-auto rounded-md');
    const body = b.url ? `<a ${k.attrs(b.url)}>${pic}</a>` : pic;
    return `<figure${k.ed(`${p}.image`)}>${body}${b.caption ? `<figcaption class="card-text pt-gutter-sm opacity-80"${k.ed(`${p}.caption`)}>${esc(b.caption)}</figcaption>` : ''}</figure>`;
  },
  gallery: (b, k, p, t) => {
    const list = (b.images || []).filter((x) => x.image);
    if (!list.length) return k.ctx.edit ? '<div class="empty-block">Add pictures</div>' : '';
    return deck(b, t, `grid ${PER[b.columns] || PER[3]} gap-gutter-sm`, list.map((x) => `<div>${k.img(x.image, x.alt || '', 'w-full aspect-[4/3] object-cover rounded-md')}</div>`).join(''), { per: b.columns || 3 });
  },
  video: (b, k) => {
    const yt = videoId(b.url), vm = vimeoId(b.url), src = safeUrl(b.url);
    if (!src) return k.ctx.edit ? '<div class="empty-block">Paste a YouTube or Vimeo address</div>' : '';
    if (k.ctx.edit) return `<div class="empty-block aspect-video">${yt || vm || /\.(mp4|webm)$/i.test(src) ? 'The video plays here on the website' : 'This address is not a YouTube, Vimeo or MP4 video'}</div>`;
    if (yt || vm) return `<iframe class="w-full aspect-video rounded-md" src="${yt ? `https://www.youtube-nocookie.com/embed/${yt}` : `https://player.vimeo.com/video/${vm}?dnt=1`}" title="${esc(b.title || 'Video')}" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe>`;
    return /\.(mp4|webm)$/i.test(src) ? `<video class="w-full rounded-md" src="${esc(src)}" controls preload="none"${b.image ? ` poster="${k.src(b.image)}"` : ''}></video>` : '';
  },
  points: (b, k, p, t) => `<ul class="flex flex-col gap-gutter-sm font-body text-body-md ${t.text}">${(b.points || []).map((x, i) => `<li class="flex gap-gutter-sm"${k.ed(`${p}.points.${i}`)}>${icons.check(`w-5 h-5 mt-0.5 ${t.dark ? 'text-dark-tertiary' : 'text-brand-oxblood'}`)}<span>${k.text(x, t)}</span></li>`).join('')}</ul>`,
  number: (b, k, p, t) => `<div class="flex flex-col gap-1"><span class="font-body text-figure tabular-nums ${t.dark ? t.heading : 'text-light-primary'}" data-count${k.ed(`${p}.value`)}>${esc(fill(b.value, k.ctx.vars))}</span><span class="font-body text-body-sm ${t.text}"${k.ed(`${p}.label`)}>${esc(b.label)}</span></div>`,
  icon: (b, k, p, t) => `<span class="w-12 h-12 inline-flex items-center justify-center rounded-md ${t.dark ? 'bg-dark-surface-container text-dark-tertiary' : 'bg-light-surface-container text-brand-oxblood'}"${k.ed(`${p}.icon`)}>${(Object.hasOwn(icons, b.icon) ? icons[b.icon] : icons.check)('w-6 h-6')}</span>`,
  quote: (b, k, p, t) => `<figure class="flex flex-col gap-gutter-sm border-l-2 border-brand-oxblood pl-gutter-lg"><blockquote class="font-headline text-headline-sm ${t.heading}"${k.ed(`${p}.text`)}>${k.text(b.text, t)}</blockquote>${b.name ? `<figcaption class="card-text ${t.text}"${k.ed(`${p}.name`)}>${esc(b.name)}</figcaption>` : ''}</figure>`,
  questions: (b, k, p, t) => `<div class="flex flex-col border-t ${t.line}">${(b.items || []).filter((x) => !x.hidden).map((x) => { const i = b.items.indexOf(x); return `<details class="group/q border-b ${t.line}"><summary class="flex items-center justify-between gap-gutter-md py-gutter-md font-body text-title-md ${t.heading}"><span${k.ed(`${p}.items.${i}.title`)}>${esc(x.title)}</span>${icons.down('w-5 h-5 group-open/q:rotate-180')}</summary><div class="flex flex-col gap-gutter-sm pb-gutter-md font-body text-body-md ${t.text}"${k.ed(`${p}.items.${i}.text`)}>${paragraphs(x.text).map((y) => `<p>${k.text(y, t)}</p>`).join('')}</div></details>`; }).join('')}</div>`,
  line: (b, k, p, t) => `<hr class="w-full border-t ${t.line}">`,
  space: (b) => `<div style="height:${Math.min(400, Math.max(0, Number(b.height) || 32))}px"></div>`,
};
export const blockKinds = Object.keys(blocks);

sections.columns = (s, k, p, t) => {
  const cols = (s.cols || []).map((c, i) => ({ ...c, i })).filter((c) => !c.hidden);
  const share = cols.map((c) => `minmax(0,${Math.min(12, Math.max(1, Number(c.width) || 1))}fr)`).join(' ');
  const body = `<div class="cols grid${s.flip ? ' flip' : ''}" style="--cols:${share};--gap-x:${{ small: '16px', large: '72px' }[s.gap] || 'clamp(24px,3vw,48px)'};align-items:${{ center: 'center', bottom: 'end', stretch: 'stretch' }[s.valign] || 'start'}">${cols.map((c) => {
    const at = `${p}.cols.${c.i}`;
    const inside = (c.blocks || []).map((b, j) => (b.hidden || !Object.hasOwn(blocks, b.kind) ? '' : `<div class="block min-w-0"${k.ed(`${at}.blocks.${j}.@box`)}>${blocks[b.kind](b, k, `${at}.blocks.${j}`, t)}</div>`)).join('');
    return `<div class="col flex flex-col gap-gutter-md min-w-0"${k.ed(`${at}.@box`)}${k.ctx.edit ? ` data-drop="${esc(`${at}.blocks`)}"` : ''}>${inside || (k.ctx.edit ? '<div class="empty-block">Empty column. Add an element on the right, or drag one here.</div>' : '')}</div>`;
  }).join('')}</div>`;
  if (s.theme === 'image') return `<section${s._attrs} class="relative overflow-hidden bg-brand-plum text-dark-on-surface">${backdrop(s, k)}<div class="relative z-10 band">${stack(header(s, t, k, p), body)}</div></section>`;
  return `<section${s._attrs} class="${s._band} band">${stack(header(s, t, k, p), body)}</section>`;
};

export const sectionTypes = Object.keys(sections);

function social(k, t) {
  const s = k.ctx.settings.social || {};
  const list = ['linkedin', 'facebook', 'youtube', 'instagram'].filter((n) => s[n]);
  if (!list.length) return '';
  const label = { linkedin: 'LinkedIn', facebook: 'Facebook', youtube: 'YouTube', instagram: 'Instagram' };
  return `<ul class="flex gap-gutter-sm">${list.map((n) => `<li><a ${k.attrs(s[n])} class="w-11 h-11 inline-flex items-center justify-center rounded border ${t.line} ${t.dark ? 'text-dark-on-surface' : 'text-light-primary'} hover:border-light-primary" aria-label="Risin Ventures on ${label[n]}">${icons[n]('w-5 h-5')}</a></li>`).join('')}</ul>`;
}

/** The name on an article. Posts from a linked source use its name, and our own articles the name of the site. */
export const authorOf = (item, settings) => String(item.author || '').trim() || item.source?.name || settings.siteName || '';

/** Where a story opens: its own page here, or another website such as LinkedIn when it has a link. */
export const storyUrl = (item, base = '/news') => (item.link && isExternal(safeUrl(item.link)) ? safeUrl(item.link) : `${base}/${item.slug}`);

const sortedStories = (list) =>
  list.map((x, i) => ({ ...x, i })).filter((x) => !x.hidden && x.slug).sort((a, b) => String(b.date).localeCompare(String(a.date)));
export const sortedNews = (ctx) => sortedStories(ctx.news);

// ------------------------------------------------------------ page furniture

function siteHeader(k, current) {
  const { settings } = k.ctx;
  const ed = (path) => k.ed(path, 'content/settings.json');
  const on = (m) => current === m.url || (m.url !== '/' && current.startsWith(`${m.url}/`)) || (m.children || []).some((c) => c.url === current);
  const menu = settings.menu || [];
  const b = settings.menuButton || {};
  return `<a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-gutter-md focus:p-gutter-md bg-light-surface text-light-primary">Skip to content</a>
  <header class="sticky top-0 z-40 bg-light-surface border-b border-light-outline-variant" data-header${ed('header.@box')}>
    <div class="shell h-[72px] lg:h-[84px] flex items-center justify-between gap-gutter-md">
      <a href="/" class="flex items-center shrink-0 min-h-[44px]"${ed('logo.light')}><img src="${k.src(settings.logo?.light)}" alt="${esc(settings.siteName)}" class="h-10 lg:h-12 w-auto" width="179" height="48"></a>
      <nav aria-label="Main" class="hidden lg:flex items-center gap-gutter-lg xl:gap-gutter-2xl">${menu.map((m, i) => `<div class="relative group">
          <a ${k.attrs(m.url)} class="navlink border-b-2 ${on(m) ? 'text-light-primary border-brand-oxblood' : 'text-light-on-surface-variant border-transparent hover:text-light-primary'}"${on(m) ? ' aria-current="true"' : ''}${ed(`menu.${i}.label`)}>${esc(m.label)}${m.children?.length ? icons.down('w-3.5 h-3.5') : ''}</a>
          ${m.children?.length ? `<div class="drop">${m.children.map((c, j) => `<a ${k.attrs(c.url)} class="px-gutter-md min-h-[44px] flex items-center rounded font-body text-label-lg ${c.url === current ? 'text-light-primary bg-surface-lavender' : 'text-light-on-surface-variant'} hover:bg-surface-lavender hover:text-light-primary"${ed(`menu.${i}.children.${j}.label`)}>${esc(c.label)}</a>`).join('')}</div>` : ''}
        </div>`).join('')}</nav>
      <div class="flex items-center gap-gutter-sm">
        ${b.label ? `<a ${k.attrs(b.url)} class="btn btn-primary hidden sm:inline-flex !min-h-[44px] !px-gutter-lg !py-2"${ed('menuButton.label')}>${esc(b.label)}</a>` : ''}
        <button type="button" data-menu aria-expanded="false" aria-controls="mobile-menu" class="lg:hidden w-12 h-12 inline-flex items-center justify-center rounded border border-light-outline-variant text-light-primary"><span class="sr-only">Menu</span><span data-open>${icons.menu('w-6 h-6')}</span><span data-close hidden>${icons.close('w-6 h-6')}</span></button>
      </div>
    </div>
    <nav id="mobile-menu" hidden aria-label="Mobile" class="lg:hidden border-t border-light-outline-variant bg-light-surface max-h-[calc(100vh-72px)] overflow-y-auto overscroll-contain">
      <div class="shell py-gutter-md flex flex-col">
        ${menu.map((m) => (m.children?.length
          ? `<details class="border-t border-light-outline-variant"${on(m) ? ' open' : ''}><summary class="min-h-[52px] flex items-center justify-between font-body text-title-md text-light-primary">${esc(m.label)}${icons.down('w-5 h-5')}</summary><div class="pb-gutter-md flex flex-col">${m.children.map((c) => `<a ${k.attrs(c.url)} class="min-h-[46px] pl-gutter-md flex items-center font-body text-body-md ${c.url === current ? 'text-brand-oxblood font-semibold' : 'text-light-on-surface-variant'}">${esc(c.label)}</a>`).join('')}</div></details>`
          : `<a ${k.attrs(m.url)} class="border-t border-light-outline-variant min-h-[52px] flex items-center font-body text-title-md ${m.url === current ? 'text-brand-oxblood' : 'text-light-primary'}">${esc(m.label)}</a>`)).join('')}
        ${b.label ? `<a ${k.attrs(b.url)} class="btn btn-primary mt-gutter-md">${esc(b.label)}</a>` : ''}
      </div>
    </nav>
  </header>`;
}

function siteFooter(k) {
  const { settings } = k.ctx;
  const f = settings.footer || {};
  const c = settings.contact || {};
  const ed = (path) => k.ed(path, 'content/settings.json');
  const link = 'font-body text-body-sm text-light-on-surface-variant hover:text-light-primary min-h-[44px] lg:min-h-0 lg:py-1 flex items-center';
  const title = 'eyebrow text-light-tertiary mb-gutter-xs';
  return `<footer class="bg-light-surface-dim text-light-on-surface border-t border-light-outline-variant"${ed('footer.@box')}>
    <div class="shell py-gutter-2xl grid grid-cols-2 lg:grid-cols-12 gap-gutter-xl">
      <div class="col-span-2 lg:col-span-5 flex flex-col gap-gutter-md">
        <img src="${k.src(settings.logo?.light)}" alt="${esc(settings.siteName)}" class="h-10 w-auto self-start" loading="lazy" width="149" height="40">
        <p class="font-body text-body-sm text-light-on-surface-variant max-w-xs"${ed('footer.about')}>${esc(f.about)}</p>
        ${social(k, LIGHT)}
      </div>
      ${(f.columns || []).map((col, i) => `<nav class="lg:col-span-2 flex flex-col" aria-label="${esc(col.title)}"><span class="${title}"${ed(`footer.columns.${i}.title`)}>${esc(col.title)}</span>${(col.links || []).map((l, j) => `<a ${k.attrs(l.url)} class="${link}"${ed(`footer.columns.${i}.links.${j}.label`)}>${esc(l.label)}</a>`).join('')}</nav>`).join('')}
      <div class="col-span-2 lg:col-span-3 flex flex-col">
        <span class="${title}">Contact</span>
        <a class="${link}" href="mailto:${esc(c.email)}"${ed('contact.email')}>${esc(c.email)}</a>
        <a class="${link}" href="tel:${esc(String(c.phone || '').replace(/[^+\d]/g, ''))}"${ed('contact.phone')}>${esc(c.phone)}</a>
        <p class="font-body text-body-sm text-light-on-surface-variant py-1"${ed('contact.hours')}>${esc(c.hours)}</p>
        <p class="font-body text-body-sm text-light-on-surface-variant py-1 max-w-xs"${ed('contact.address')}>${esc(c.address)}</p>
      </div>
    </div>
    <div class="shell"><div class="py-gutter-md border-t border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
      <span class="font-body text-body-sm text-light-on-surface-variant"${ed('footer.copyright')}>${esc(f.copyright)}</span>
      <span class="eyebrow text-light-on-surface-variant"${ed('footer.locations')}>${esc(f.locations)}</span>
    </div></div>
  </footer>`;
}

export const pageUrl = (page) => (page.slug ? `/${page.slug}` : '/');

/** Runs before the page is drawn. The full loading screen shows once per visit, never to visitors who prefer less motion. */
const firstScript = (loader) => `(function(d,w){d.classList.add('js');${loader === 'none' ? '' : `try{if(w.matchMedia('(prefers-reduced-motion:reduce)').matches${loader === 'line' ? '' : `||sessionStorage.getItem('seen')`})return;sessionStorage.setItem('seen','1');d.classList.add('loading'${loader === 'line' ? ",'thin'" : ''});setTimeout(function(){d.classList.remove('loading')},4000)}catch(e){}`}})(document.documentElement,window)`;

function shell(k, { url, title, description, image, main, noindex, canonical, author, type = 'website' }) {
  const { settings } = k.ctx;
  const site = String(settings.siteUrl || '').replace(/\/$/, '');
  const share = image || settings.shareImage;
  const motion = settings.motion || {};
  const loader = motion.loader || 'none';
  const abs = (p) => (/^https?:/.test(p) ? p : site + p);
  k.section = null;
  const top = siteHeader(k, url), bottom = siteFooter(k); // drawn first, so their styles are known in <head>
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(canonical || site + url)}">`}
${author ? `<meta name="author" content="${esc(author)}">\n` : ''}<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(settings.siteName)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(site + url)}">
${share ? `<meta property="og:image" content="${esc(abs(share))}">
<meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="icon" type="image/png" href="${k.src(settings.logo?.icon)}">
<meta name="theme-color" content="${isHex(settings.design?.primary) ? settings.design.primary : '#2B204C'}">
<link rel="stylesheet" href="${esc(k.ctx.cssUrl)}">
<style id="design">${designCss(settings)}${k.css.flat().join('')}</style>
<script src="${esc(k.ctx.jsUrl)}" defer></script>
${k.ctx.edit ? '' : `<script>${firstScript(loader)}</script>\n`}</head>
<body class="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col">
${loader === 'none' ? '' : `<div class="loader${loader === 'line' ? ' line' : ''}" data-loader aria-hidden="true">${loader === 'line' ? '' : `<img src="${k.src(settings.logo?.dark)}" alt=""><i></i>`}</div>`}
${top}
<main id="main" class="flex-1" data-scroll="${esc(motion.scroll || 'none')}" data-speed="${esc(motion.speed || '')}"${motion.count ? ' data-counting' : ''}>
${main}
</main>
${bottom}
</body>
</html>`;
}

export function renderPage(page, ctx, file) {
  const k = tools(ctx, file);
  const main = (page.sections || [])
    .map((raw, i) => {
      if (raw.hidden && !ctx.edit) return '';
      const draw = sections[raw.type];
      if (!draw) return '';
      k.section = null;
      const s = {
        ...raw,
        _index: i,
        _band: band(raw),
        _attrs: `${raw.anchor ? ` id="${esc(raw.anchor)}"` : ''}${ctx.edit ? ` data-section="${i}"${raw.hidden ? ' data-hidden-section' : ''}` : ''}${raw.motion ? ` data-motion="${esc(raw.motion)}"` : ''}${sectionStyle(raw)}${raw.looks?.['@section'] ? k.ed(`sections.${i}.@section`).replace(/ data-edit="[^"]*"/, '') : ''}`,
      };
      k.section = s;
      return draw(s, k, `sections.${i}`, tone(raw));
    })
    .filter(Boolean)
    .join('\n');
  return shell(k, { url: pageUrl(page), title: page.seo?.title || `${page.navTitle} — ${ctx.settings.siteName}`, description: page.seo?.description || '', image: page.seo?.image, main, noindex: page.noindex });
}

/** The page of one article or case study. */
export function renderStory(item, ctx, kind = 'news') {
  const isCase = kind === 'cases';
  const list = isCase ? ctx.cases : ctx.news;
  const base = isCase ? '/case-studies' : '/news';
  const k = tools(ctx, `content/${kind}.json`);
  const i = list.indexOf(item);
  const at = (f) => k.ed(`items.${i}.${f}`);
  const others = sortedStories(list).filter((x) => x.slug !== item.slug).slice(0, 3);
  const label = isCase ? [item.client, item.sector] : [item.category, monthYear(item.date)];
  const results = isCase ? (item.results || []).map((r, n) => ({ ...r, n })).filter((r) => r.value) : [];
  const author = isCase ? '' : authorOf(item, ctx.settings);
  const origin = !isCase && item.source?.url && isExternal(safeUrl(item.source.url)) ? safeUrl(item.source.url) : '';
  const main = `<article class="shell !max-w-[1080px] band-sm flex flex-col gap-gutter-xl">
      <a href="/news" class="more text-brand-oxblood self-start">All insights</a>
      <div class="flex flex-col gap-gutter-md"><span class="eyebrow text-light-tertiary"${at(isCase ? 'client' : 'date')}>${esc(label.filter(Boolean).join(' • '))}</span>
      <h1 class="font-display text-display-md text-balance"${at('title')}>${esc(item.title)}</h1>
      <p class="font-body text-body-lg text-light-on-surface-variant"${at('summary')}>${esc(item.summary)}</p>${isCase ? '' : `
      <p class="font-body text-body-md text-light-on-surface-variant"${at('author')}>By <span class="font-semibold text-light-on-surface">${esc(author)}</span></p>`}</div>
      ${item.image ? `<div${at('image')}>${k.img(item.image, item.imageAlt || '', 'w-full rounded-md')}</div>` : ''}
      ${results.length ? `<dl class="grid grid-cols-2 ${results.length > 3 ? 'md:grid-cols-4' : results.length === 3 ? 'md:grid-cols-3' : ''} gap-gutter-md border-y border-light-outline-variant py-gutter-lg">${results.map((r) => `<div class="flex flex-col-reverse justify-end gap-1"><dt class="font-body text-body-sm text-light-on-surface-variant"${at(`results.${r.n}.label`)}>${esc(r.label)}</dt><dd class="font-display text-headline-md"${at(`results.${r.n}.value`)}>${esc(r.value)}</dd></div>`).join('')}</dl>` : ''}
      <div class="flex flex-col gap-gutter-md font-body text-body-lg text-light-on-surface-variant max-w-3xl"${at('body')}>${article(item.body, ctx.vars)}</div>
      ${origin ? `<p class="font-body text-body-sm text-light-on-surface-variant">First published on <a class="text-brand-oxblood underline underline-offset-4" ${k.attrs(origin)}>${esc(item.source.name || 'our blog')}</a>.</p>` : ''}
    </article>
    ${others.length ? `<section class="bg-light-surface-dim border-t border-light-outline-variant band-sm"><div class="shell flex flex-col gap-gutter-xl"><h2 class="font-headline text-headline-md">${isCase ? 'More case studies' : 'More articles'}</h2><div class="grid ${GRID[3]} gap-gutter-md">${others.map((x) => `<a ${k.attrs(storyUrl(x, base))} class="lift card ${LIGHT.card} hover:border-light-primary p-gutter-lg flex flex-col gap-gutter-sm"><span class="eyebrow text-light-tertiary">${esc(isCase ? x.sector || x.client || '' : monthYear(x.date))}</span><span class="font-headline text-headline-sm">${esc(x.title)}</span></a>`).join('')}</div></div></section>` : ''}`;
  // Search engines are pointed to the original, so a copied post does not compete with it.
  return shell(k, { url: `${base}/${item.slug}`, title: `${item.title} — ${ctx.settings.siteName}`, description: item.summary, image: item.image, main, canonical: origin, type: 'article', author });
}

export function renderMessage(ctx, { url, title, heading, text, button }) {
  const k = tools(ctx, '');
  return shell(k, { url, title: `${title} — ${ctx.settings.siteName}`, description: text, noindex: true, main: `<section class="shell py-24 md:py-36 flex flex-col items-start gap-gutter-lg"><h1 class="font-display text-display-lg">${k.head(heading, LIGHT)}</h1><p class="font-body text-body-lg text-light-on-surface-variant max-w-xl">${esc(text)}</p>${k.button(button, LIGHT, 'x')}</section>` });
}
