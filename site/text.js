// Text helpers shared by the site build and the editor preview.
// Writers use *accent* for italic accents and **bold** for emphasis.

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const plain = (v) => String(v ?? '').replace(/\*+/g, '').trim();

/** Only web addresses, email, phone and links inside the site are allowed. */
export function safeUrl(url) {
  const u = String(url ?? '').trim();
  if (!u) return '';
  if (/^(https?:|mailto:|tel:)/i.test(u)) return u;
  if (/^[/#]/.test(u) && !u.startsWith('//')) return u;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return '';
  return '/' + u;
}

export const isExternal = (u) => /^https?:/i.test(u);

export function fill(text, vars = {}) {
  return String(text ?? '').replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

export function inline(text, vars, { em = 'italic', strong = 'font-semibold' } = {}) {
  return esc(fill(text, vars))
    .replace(/\*\*(.+?)\*\*/g, `<strong class="${strong}">$1</strong>`)
    .replace(/\*(.+?)\*/g, `<em class="${em}">$1</em>`)
    .replace(/\n/g, '<br>');
}

export const paragraphs = (text) =>
  String(text ?? '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

/** Small, safe subset of Markdown for long articles. */
export function article(text, vars) {
  const withLinks = (s) =>
    inline(s, vars, { strong: 'font-semibold text-light-on-surface' }).replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
      const href = safeUrl(url.replace(/&amp;/g, '&'));
      if (!href) return label;
      const ext = isExternal(href) ? ' target="_blank" rel="noopener"' : '';
      return `<a class="text-brand-oxblood underline underline-offset-4" href="${esc(href)}"${ext}>${label}</a>`;
    });
  return paragraphs(text)
    .map((block) => {
      if (/^#{2,3}\s/.test(block)) {
        const [first, ...rest] = block.split('\n');
        const [tag, size] = first.startsWith('###') ? ['h3', 'text-headline-sm'] : ['h2', 'text-headline-md pt-gutter-md'];
        const head = `<${tag} class="font-headline ${size} text-light-on-surface">${withLinks(first.replace(/^#+\s*/, ''))}</${tag}>`;
        return head + (rest.length ? `<p>${withLinks(rest.join('\n'))}</p>` : '');
      }
      if (block === '---') return '<hr class="border-light-outline-variant my-gutter-md">';
      const picture = block.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
      if (picture) {
        const src = safeUrl(picture[2]);
        return src ? `<img src="${esc(src)}" alt="${esc(picture[1])}" class="w-full rounded-md" loading="lazy" decoding="async">` : '';
      }
      const lines = block.split('\n');
      if (lines.every((l) => /^[-•]\s/.test(l)))
        return `<ul class="list-disc pl-6 flex flex-col gap-gutter-sm">${lines.map((l) => `<li>${withLinks(l.replace(/^[-•]\s*/, ''))}</li>`).join('')}</ul>`;
      if (lines.every((l) => /^\d{1,2}[.)]\s/.test(l)))
        return `<ol class="list-decimal pl-6 flex flex-col gap-gutter-sm" start="${parseInt(lines[0], 10)}">${lines.map((l) => `<li>${withLinks(l.replace(/^\d+[.)]\s*/, ''))}</li>`).join('')}</ol>`;
      if (lines.every((l) => /^>\s?/.test(l)))
        return `<blockquote class="border-l-2 border-brand-violet pl-gutter-md italic text-light-on-surface">${withLinks(lines.map((l) => l.replace(/^>\s?/, '')).join('\n'))}</blockquote>`;
      return `<p>${withLinks(block)}</p>`;
    })
    .join('\n');
}

export const slugify = (s) =>
  String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

export function monthYear(iso) {
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(+d) ? '' : d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function dayMonthYear(iso) {
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(+d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
