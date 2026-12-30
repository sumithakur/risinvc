// Turns HTML into the simple text format articles are kept in. Used for Substack posts on the server,
// and in the editor for what is typed or pasted from Word, Google Docs or a web page.

const BLOCK = /^(address|article|aside|blockquote|details|div|dl|dd|dt|figure|footer|form|h[1-6]|header|hr|iframe|img|li|main|nav|ol|p|picture|pre|section|table|tbody|td|th|tr|ul)$/;
const SKIP = /^(script|style|form|button|svg|iframe|head|title|meta|link|noscript|input|textarea|select|video|audio)$/;
const tagOf = (n) => (n.nodeType === 1 ? String(n.tagName || '').toLowerCase() : '');
const attr = (n, name) => n.getAttribute?.(name) || '';
const clean = (t) => t.replace(/[\u200b\ufeff]/g, '').replace(/\s+/g, ' ');
const paren = (u) => u.replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/\s/g, '%20');

/**
 * link(address) and picture(node) say what to keep: an address, or '' to leave it out.
 */
export function fromHtml(root, { link, picture }) {
  const out = [];
  const add = (t) => { const v = t.replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{2,}/g, '\n').trim(); if (v) out.push(v); };

  const words = (node, bold = false, em = false) => {
    if (node.nodeType === 3) {
      const t = clean(node.textContent).replace(/\*/g, '').replace(/\{(\w+)\}/g, '($1)');
      if (!t.trim() || (!bold && !em)) return t;
      const [, a, b, c] = t.match(/^(\s*)([\s\S]*?)(\s*)$/);
      const mark = bold ? '**' : '*';
      return `${a}${mark}${b}${mark}${c}`;
    }
    const tag = tagOf(node);
    if (!tag || SKIP.test(tag) || tag === 'img' || /mso-list:\s*ignore/i.test(attr(node, 'style'))) return '';
    if (tag === 'br') return '\n';
    const style = attr(node, 'style');
    // Google Docs wraps everything in <b style="font-weight:normal">.
    const plainWeight = /font-weight:\s*(normal|[1-4]00)/i.test(style), heavy = /font-weight:\s*(bold|[6-9]00)/i.test(style);
    const b = plainWeight ? false : bold || heavy || tag === 'b' || tag === 'strong';
    const i = /font-style:\s*normal/i.test(style) ? false : em || /font-style:\s*italic/i.test(style) || tag === 'i' || tag === 'em';
    if (tag === 'a') {
      const url = link(attr(node, 'href'));
      const label = [...node.childNodes].map((n) => words(n)).join('').replace(/[[\]\n*]/g, ' ').replace(/\s+/g, ' ');
      if (!url || !label.trim()) return label;
      const [, x, y, z] = label.match(/^(\s*)([\s\S]*?)(\s*)$/);
      return `${x}[${y}](${paren(url)})${z}`;
    }
    return [...node.childNodes].map((n) => words(n, b, i)).join('');
  };
  // Neighbouring bold pieces become one.
  const line = (nodes) => nodes.map((n) => words(n)).join('').replace(/\*\*(\s*)\*\*/g, '$1');
  const image = (node, caption = '') => {
    const src = picture(node);
    if (!src) return;
    const alt = clean(attr(node, 'alt') || caption).replace(/[[\]*]/g, ' ').trim();
    out.push(`![${alt}](${paren(src)})`);
    if (caption) add(`*${caption.replace(/\*/g, '')}*`);
  };
  const items = (list, found = []) => {
    for (const li of list.childNodes) {
      const tag = tagOf(li);
      if (tag === 'ul' || tag === 'ol') { items(li, found); continue; }
      if (tag !== 'li') continue;
      const own = [...li.childNodes].filter((n) => !/^[uo]l$/.test(tagOf(n)));
      const text = own.map((n) => (BLOCK.test(tagOf(n)) ? `${words(n)} ` : words(n))).join('').replace(/\*\*(\s*)\*\*/g, '$1').replace(/\s+/g, ' ').trim();
      if (text) found.push(text);
      [...li.childNodes].filter((n) => /^[uo]l$/.test(tagOf(n))).forEach((n) => items(n, found));
    }
    return found;
  };
  let word = []; // a list pasted from Word arrives as separate paragraphs
  const endWord = () => { if (word.length) out.push(word.map((x, n) => (x.number ? `${n + 1}. ${x.text}` : `- ${x.text}`)).join('\n')); word = []; };

  const walk = (parent) => {
    let loose = [];
    const flush = () => { if (loose.length) { endWordIfText(loose); add(line(loose)); } loose = []; };
    const endWordIfText = (nodes) => { if (nodes.some((n) => n.textContent?.trim())) endWord(); };
    for (const node of [...parent.childNodes]) {
      const tag = tagOf(node);
      if (node.nodeType === 3) { loose.push(node); continue; }
      if (!tag || SKIP.test(tag)) continue;
      const deep = !BLOCK.test(tag) && tag !== 'br' && [...node.querySelectorAll('*')].some((x) => BLOCK.test(tagOf(x)));
      if (!BLOCK.test(tag) && !deep) { loose.push(node); continue; }
      flush();
      if (/MsoListParagraph/.test(attr(node, 'class')) && tag === 'p') {
        const sign = [...node.querySelectorAll('span')].find((x) => /mso-list:\s*ignore/i.test(attr(x, 'style')))?.textContent || '';
        const text = line([...node.childNodes]).replace(/\s+/g, ' ').trim();
        if (text) word.push({ number: /\d/.test(sign), text });
        continue;
      }
      if (node.textContent?.trim() || tag === 'img') endWord();
      if (/^h[1-6]$/.test(tag)) { const t = words(node).replace(/[*\n]/g, ' ').replace(/\s+/g, ' ').trim(); if (t) add(`${tag > 'h2' ? '###' : '##'} ${t}`); }
      else if (tag === 'ul' || tag === 'ol') add(items(node).map((t, n) => (tag === 'ol' ? `${n + 1}. ${t}` : `- ${t}`)).join('\n'));
      else if (tag === 'img') image(node);
      else if (tag === 'figure') { const img = node.querySelector('img'); if (img) image(img, clean(node.querySelector('figcaption')?.textContent || '').trim()); else walk(node); }
      else if (tag === 'hr') { if (out.length) out.push('---'); }
      else if (tag === 'blockquote') { const start = out.length; walk(node); const inside = out.splice(start).filter((x) => !x.startsWith('![')).join('\n'); if (inside) out.push(inside.split('\n').map((l) => `> ${l.replace(/^(#+|-|>)\s/, '')}`).join('\n')); }
      else if (tag === 'tr') add([...node.childNodes].filter((n) => n.nodeType === 1).map((n) => words(n).trim()).filter(Boolean).join(' | '));
      else walk(node);
    }
    flush();
  };
  walk(root);
  endWord();
  while (out.at(-1) === '---') out.pop();
  return out.join('\n\n');
}
