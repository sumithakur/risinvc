// A full page for writing an article: type, paste from Word, Google Docs or a web page, add pictures and links.
import { h, icon, toast, dialog } from './dom.js';
import { state, edit as change, mediaUrl, onChange, emit } from './state.js';
import { pickMedia, upload } from './media.js';
import { article, slugify, safeUrl } from '/admin/site/text.js';
import { fromHtml } from '/admin/site/blocks.js';

const NEW = /^(article|case)-[a-z0-9]{8}$/;
const cmd = (name, value) => document.execCommand(name, false, value);

/** The saved text as clean HTML, with pictures that are not on the website yet fetched through the editor. */
function toPage(text) {
  const doc = new DOMParser().parseFromString(article(text, {}), 'text/html');
  doc.body.querySelectorAll('*').forEach((x) => { for (const a of [...x.attributes]) if (!['href', 'src', 'alt', 'start'].includes(a.name)) x.removeAttribute(a.name); });
  doc.body.querySelectorAll('img').forEach((x) => { const src = x.getAttribute('src'); x.dataset.src = src; x.src = mediaUrl(src); });
  return doc.body.innerHTML;
}
const toText = (root) => fromHtml(root, { link: (u) => (/^(https?:|mailto:|tel:|\/|#)/i.test(u) ? safeUrl(u) : ''), picture: (x) => x.dataset?.src || '' });

/**
 * Opens the page for one article or case study. onPublish shows the usual publish window.
 * sent is given for an article from a visitor. It is kept apart from the website’s articles:
 * { item, info, status(), changed(), actions } where changed() saves it on its own.
 */
export function write(file, slug, { onPublish, onClose, sent } = {}) {
  let at = slug;
  // Found by its address each time, because new posts can move it down the list while someone writes.
  const item = () => (sent ? sent.item : state.work[file]?.items?.find((x) => x.slug === at));
  const edit = (f, run, key) => { if (!sent) return change(f, run, key); run(); sent.changed(); };
  if (!item()) return;
  const isCase = file === 'content/cases.json';
  const live = !sent && (state.live[file]?.data.items || []).some((x) => x.slug === slug);
  const fresh = !!sent || (!live && NEW.test(slug));
  const starter = isCase ? 'New case study' : 'New article';
  const set = (name, value) => { if (item()) edit(file, () => { item()[name] = value; }, `${file}|${name}|writer`); };

  const fit = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; };
  const text = (name, placeholder, cls, value) => {
    const t = h('textarea', { rows: 1, class: cls, placeholder, 'aria-label': placeholder, value, oninput: () => { fit(t); set(name, t.value.replace(/\n/g, ' ')); if (name === 'title') address(); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); (name === 'title' ? summary : body).focus(); } } });
    return t;
  };
  /** A new article takes its web address from its title. Once it is on the website the address stays. */
  const address = () => {
    if (!fresh) return;
    const items = state.work[file].items, x = item();
    const base = slugify(x.title) || slug;
    let next = base;
    for (let n = 2; items.some((y) => y !== x && y.slug === next); n++) next = `${base}-${n}`;
    edit(file, () => { x.slug = next; }, `${file}|title|writer`);
    at = next;
  };
  const title = text('title', 'Title', 'wtitle', item().title === starter ? '' : item().title);
  const summary = text('summary', 'A short summary for the card', 'wsummary', item().summary || '');

  const cover = h('div', { class: 'wcover' });
  const drawCover = () => {
    const path = item()?.image;
    const choose = async () => { const p = await pickMedia(path); if (p && item()) { edit(file, () => { item().image = p; }); drawCover(); } };
    cover.replaceChildren(...(path
      ? [h('img', { src: mediaUrl(path), alt: '' }), h('div', { class: 'wcoveract' }, h('button', { type: 'button', class: 'plain small', onclick: choose }, 'Change picture'), h('button', { type: 'button', class: 'plain small', onclick: () => { edit(file, () => { item().image = ''; }); drawCover(); } }, 'Remove'))]
      : [h('button', { type: 'button', class: 'add', onclick: choose }, icon('image', 17), 'Add a cover picture')]));
  };
  const date = h('input', { type: 'date', value: item().date || '', 'aria-label': 'Date', title: sent ? 'Date. If empty, the day you publish it' : 'Date', oninput: (e) => set('date', e.target.value) });
  const kindName = isCase ? 'client' : 'category';
  const kinds = isCase ? [] : [...new Set((state.work[file].items || []).map((x) => x.category).filter(Boolean))];
  const kind = h('input', { value: item()[kindName] || '', placeholder: isCase ? 'Client or startup' : 'Type, such as Insight', 'aria-label': isCase ? 'Client or startup' : 'Type', list: 'wkinds', oninput: (e) => set(kindName, e.target.value) });

  const author = !isCase && h('input', { value: item().author || '', placeholder: item().source?.name || state.work['content/settings.json']?.siteName || 'Author', 'aria-label': 'Author', title: 'Author, shown on the article', list: 'wauthors', oninput: (e) => set('author', e.target.value) });
  const authors = isCase ? [] : [...new Set((state.work[file].items || []).map((x) => x.author).filter(Boolean))];

  // ---------------------------------------------------------------- the text
  const count = h('span', { class: 'help' });
  const body = h('div', { class: 'wbody', contenteditable: 'true', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Article text', 'data-placeholder': 'Write here, or paste a whole article.', spellcheck: 'true' });
  const tally = () => {
    const n = (body.innerText.match(/\S+/g) || []).length;
    count.textContent = `${n.toLocaleString('en-GB')} ${n === 1 ? 'word' : 'words'}`;
    body.classList.toggle('empty', !n && !body.querySelector('img,li,hr'));
  };
  let timer;
  const store = () => { clearTimeout(timer); timer = null; const next = toText(body); if (item() && next !== (item().body || '')) set('body', next); };
  const changed = () => { tally(); clearTimeout(timer); timer = setTimeout(store, 350); };
  const show = (value) => { body.innerHTML = toPage(value) || '<p><br></p>'; tally(); };
  show(item().body || '');

  let range = null;
  const keep = () => { const s = getSelection(); if (s.rangeCount && body.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); };
  const back = () => { body.focus(); if (range) { const s = getSelection(); s.removeAllRanges(); s.addRange(range); } };
  const above = (sel) => { const n = getSelection().anchorNode; const el = n && (n.nodeType === 1 ? n : n.parentElement)?.closest(sel); return el && body.contains(el) && el !== body ? el : null; };
  const insert = (html) => { back(); cmd('insertHTML', html); changed(); };

  const unquote = () => {
    const q = above('blockquote');
    if (!q) return;
    const p = h('p', {}, [...q.childNodes]);
    if (!p.textContent.trim()) p.replaceChildren(h('br', {}));
    q.replaceWith(p);
    const r = document.createRange(); r.selectNodeContents(p); r.collapse(p.querySelector('br') !== null && !p.textContent.trim());
    getSelection().removeAllRanges(); getSelection().addRange(r); keep();
  };
  const styleTo = (tag) => { back(); const on = above(tag); if (above('blockquote')) unquote(); if (!on || tag !== 'blockquote') cmd('formatBlock', on ? 'p' : tag); changed(); mark(); };
  const addLink = () => {
    keep();
    const on = above('a');
    const input = h('input', { value: on?.getAttribute('href') || '', placeholder: 'https:// or a page such as /portfolio', 'aria-label': 'Web address' });
    const put = (d) => {
      let url = input.value.trim();
      if (url && !/^([a-z]+:|\/|#)/i.test(url)) url = /^[^\s@/]+@[^\s@/]+$/.test(url) ? `mailto:${url}` : `https://${url}`;
      d.close();
      if (on) { if (url) on.setAttribute('href', url); else on.replaceWith(...on.childNodes); return changed(); }
      if (!url) return;
      if (range?.collapsed !== false) insert(`<a href="${url.replace(/"/g, '%22').replace(/</g, '%3C')}">${url.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</a>&nbsp;`);
      else { back(); cmd('createLink', url); changed(); }
    };
    const d = dialog({ title: on ? 'Change the link' : 'Add a link', body: h('div', { class: 'stack' }, input), actions: [on && { label: 'Remove link', run: (x) => { input.value = ''; put(x); } }, { label: 'Save', main: true, run: put }].filter(Boolean) });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); put(d); } });
    input.focus();
  };
  const pictures = (paths) => insert(paths.map((p) => `<img src="${mediaUrl(p)}" data-src="${p}" alt="">`).join('') + '<p><br></p>');
  const addPicture = async () => { keep(); const p = await pickMedia(); if (p) pictures([p]); };
  const take = async (files) => { const wait = toast('Uploading…', { stay: true }); const paths = await upload(files); wait.remove(); if (paths.length) pictures(paths); };

  const tool = (label, name, run, test) => { const b = h('button', { type: 'button', title: name, 'aria-label': name, onmousedown: (e) => e.preventDefault(), onclick: () => { keep(); run(); } }, label); b.test = test; return b; };
  const simple = (name, value) => () => { back(); cmd('styleWithCSS', false); cmd(name, value); changed(); mark(); };
  const on = (name) => () => document.queryCommandState(name);
  const tools = [
    tool(h('b', {}, 'B'), 'Bold (Ctrl+B)', simple('bold'), on('bold')), tool(h('i', {}, 'I'), 'Italic (Ctrl+I)', simple('italic'), on('italic')),
    tool('Heading', 'Heading', () => styleTo('h2'), () => above('h2')), tool('Subheading', 'Subheading', () => styleTo('h3'), () => above('h3')),
    tool('List', 'List with dots', simple('insertUnorderedList'), on('insertUnorderedList')), tool('1. List', 'Numbered list', simple('insertOrderedList'), on('insertOrderedList')),
    tool('Quote', 'Quote', () => styleTo('blockquote'), () => above('blockquote')), tool('Link', 'Link (Ctrl+K)', addLink, () => above('a')), tool('Picture', 'Picture', addPicture),
    tool('Line', 'Dividing line', () => insert('<hr><p><br></p>')), tool(icon('undo', 16), 'Undo (Ctrl+Z)', simple('undo')), tool(icon('redo', 16), 'Redo (Ctrl+Shift+Z)', simple('redo')),
  ];
  const mark = () => tools.forEach((b) => b.test && b.classList.toggle('on', !!b.test()));

  body.addEventListener('input', (e) => {
    // Enter after a quote or a heading goes back to normal text.
    const x = e.inputType === 'insertParagraph' && above('h2,h3,blockquote');
    if (x && !x.textContent.trim()) { if (x.tagName === 'BLOCKQUOTE') unquote(); else cmd('formatBlock', 'p'); mark(); }
    changed();
  });
  body.addEventListener('keyup', mark); body.addEventListener('mouseup', mark);
  body.addEventListener('focus', () => cmd('defaultParagraphSeparator', 'p'));
  body.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'k') { e.preventDefault(); addLink(); }
    if ((e.ctrlKey || e.metaKey) && k === 'u') e.preventDefault();
  });
  body.addEventListener('paste', (e) => {
    e.preventDefault();
    const data = e.clipboardData, html = data.getData('text/html'), plain = data.getData('text/plain');
    const files = [...data.files].filter((x) => x.type.startsWith('image/'));
    keep();
    if (files.length && !plain.trim()) return take(files);
    if (/^https?:\/\/\S+$/.test(plain.trim()) && range && !range.collapsed) { cmd('createLink', plain.trim()); return changed(); }
    let lost = 0, value;
    if (html) {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const own = new Set([...state.media.map((m) => m.path), ...Object.keys(state.draftMedia)]);
      value = fromHtml(doc.body, { link: (u) => (/^(https?:|mailto:|tel:|\/|#)/i.test(u) ? safeUrl(u) : ''), picture: (x) => { const src = x.dataset?.src || ''; if (own.has(src)) return src; lost++; return ''; } });
    } else value = plain.replace(/\r/g, '').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean).join('\n\n');
    if (!value) return lost && toast('Pictures cannot be pasted this way. Save the picture, then use the Picture button.', { bad: true });
    const inside = toPage(value);
    // A few words stay in the line they were pasted into.
    insert(/\n/.test(value) || /^(#|- |> |\d+[.)] |!\[|---)/.test(value) ? inside : inside.replace(/^<p>|<\/p>$/g, ''));
    if (lost) toast(`${lost === 1 ? 'One picture was' : `${lost} pictures were`} left out. Add ${lost === 1 ? 'it' : 'them'} with the Picture button.`, { stay: true });
  });
  body.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
  body.addEventListener('drop', (e) => { const files = [...e.dataTransfer.files].filter((x) => x.type.startsWith('image/')); if (!files.length) return; e.preventDefault(); const r = document.caretRangeFromPoint?.(e.clientX, e.clientY); if (r && body.contains(r.startContainer)) range = r; take(files); });
  body.addEventListener('click', (e) => {
    if (e.target.closest('a')) e.preventDefault();
    const img = e.target.closest('img');
    if (!img) return;
    const alt = h('input', { value: img.alt, 'aria-label': 'Picture description' });
    dialog({ title: 'Picture', body: h('div', { class: 'stack' }, h('label', {}, 'What it shows, for visitors who use a screen reader', alt)), actions: [{ label: 'Remove picture', danger: true, run: (d) => { img.remove(); changed(); d.close(); } }, { label: 'Save', main: true, run: (d) => { img.alt = alt.value; changed(); d.close(); } }] });
  });

  // -------------------------------------------------------------- the window
  const status = h('span', { class: 'help', role: 'status' });
  const saved = () => { status.textContent = sent ? sent.status() : { saved: 'Saved as a draft', waiting: 'Saving…', saving: 'Saving…', failed: 'Not saved' }[state.saving]; };
  const publish = h('button', { type: 'button', class: 'main', onclick: () => { store(); if (!item()?.title.trim() || item().title === starter) return toast('Give it a title first.', { bad: true }); onPublish?.(el); } }, 'Publish');
  const el = h('dialog', { class: 'writer', 'aria-label': isCase ? 'Case study' : 'Article' },
    h('div', { class: 'wtop' }, h('button', { type: 'button', class: 'plain', onclick: () => el.close() }, icon('back', 16), 'Done'), status, h('span', { class: 'gap' }), count, sent?.actions?.(() => el.close()), publish),
    h('div', { class: 'wtools tools', role: 'toolbar', 'aria-label': 'Text style' }, tools),
    h('div', { class: 'wpage' }, h('div', { class: 'wsheet' }, sent?.info, h('div', { class: 'wmeta' }, author, date, kind, h('datalist', { id: 'wauthors' }, authors.map((k) => h('option', { value: k }))), h('datalist', { id: 'wkinds' }, kinds.map((k) => h('option', { value: k })))), title, summary, cover, body)));
  drawCover(); saved();
  const stop = onChange(saved);
  if (sent) sent.redraw = saved;
  el.addEventListener('close', () => {
    if (timer) store();
    stop?.();
    const x = item();
    // Opened and closed without writing anything.
    if (sent) { el.remove(); return onClose?.(); }
    const untouched = fresh && x && [starter, ''].includes(x.title.trim()) && !x.summary && !x.image && (isCase || !x.body);
    if (untouched) edit(file, () => { state.work[file].items = state.work[file].items.filter((y) => y !== x); });
    else if (x && !x.title.trim()) edit(file, () => { x.title = starter; });
    el.remove();
    emit('structure');
    onClose?.(untouched ? null : at);
  });
  document.body.append(el);
  el.showModal();
  [title, summary].forEach(fit);
  if (!sent) (title.value ? body : title).focus();
  return el;
}
