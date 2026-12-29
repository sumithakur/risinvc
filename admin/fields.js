// Draws the edit forms from the field definitions.
import { h, icon, iconButton, getAt, clone, ask, toast } from './dom.js';
import { state, edit, setValue, pages, address, mediaUrl } from './state.js';
import { pickMedia } from './media.js';
import { inline, slugify, plain } from '/admin/site/text.js';
import { isHex } from '/admin/site/design.js';

const opened = new Set(); // which list items are unfolded, kept while redrawing
export const open = (file, path) => opened.add(`${file}|${path}`);

export function drawFields(fields, file, base) {
  const value = base ? getAt(state.work[file], base) : state.work[file];
  return fields.filter((f) => !f.when || f.when(value || {})).map((f) => field(f, file, base ? `${base}.${f.name}` : f.name, value?.[f.name], value));
}

let count = 0;
const wrap = (f, control, id, extra) => h('div', { class: `field k-${f.kind}` }, h('label', { for: id }, f.label), control, f.help && h('p', { class: 'help' }, f.help), extra);

function field(f, file, path, value, parent) {
  const id = `f${++count}`;
  const set = (v) => setValue(file, path, v);
  const at = { id, 'data-path': path, 'data-file': file };
  switch (f.kind) {
    case 'rich': return wrap(f, rich(at, value, set, false), id);
    case 'long': return wrap(f, rich(at, value, set, true), id);
    case 'article': return wrap(f, article(at, value, set), id, h('p', { class: 'help' }, 'Leave an empty line between paragraphs.'));
    case 'plain': return wrap(f, counted(f, grow(h('textarea', { ...at, rows: 2, value: value ?? '', oninput: (e) => set(e.target.value) }))), id);
    case 'number': return wrap(f, h('input', { ...at, type: 'number', min: 0, value: String(value ?? 0), oninput: (e) => set(Math.max(0, parseInt(e.target.value, 10) || 0)) }), id);
    case 'date': return wrap(f, h('input', { ...at, type: 'date', value: value ?? '', oninput: (e) => set(e.target.value) }), id);
    case 'switch': return h('div', { class: 'field' }, h('label', { class: 'switch', for: id }, h('input', { ...at, type: 'checkbox', checked: !!value, onchange: (e) => { edit(file, () => put(file, path, e.target.checked)); } }), h('span', { class: 'track' }), h('span', {}, f.label)), f.help && h('p', { class: 'help' }, f.help));
    case 'choice': return wrap(f, choice(at, f.options, value ?? f.options[0][0], (v) => edit(file, () => put(file, path, v === '' ? undefined : v))), id);
    case 'colour': return wrap(f, colour(at, value, f.fallback, set, () => edit(file, () => put(file, path, undefined))), id);
    case 'group-choice': return wrap(f, choice(at, (state.work['content/partners.json']?.groups || []).map((g) => [g.key, `${g.title} (${g.items.length})`]), value, (v) => edit(file, () => put(file, path, v))), id);
    case 'figures': return figures(f, file, path, value || []);
    case 'link': return wrap(f, link(at, value, set), id);
    case 'slug': return wrap(f, h('div', { class: 'prefix' }, h('span', {}, f.prefix), h('input', { ...at, value: value ?? '', onchange: (e) => { const v = slugify(e.target.value) || value; e.target.value = v; set(v); } })), id);
    case 'image': return h('div', { class: 'field k-image' }, h('span', { class: 'label' }, f.label), image(at, value, (v) => edit(file, () => put(file, path, v))), f.help && h('p', { class: 'help' }, f.help));
    case 'strings': return strings(f, file, path, value || []);
    case 'list': return list(f, file, path, value || []);
    case 'group': return group(f, file, path, value);
    default: {
      const input = h('input', { ...at, value: value ?? '', oninput: (e) => set(e.target.value), list: f.suggest ? `${id}-list` : undefined });
      if (!f.suggest) return wrap(f, counted(f, input), id);
      const seen = [...new Set((state.work[file].items || []).map((x) => x[f.suggest]).filter(Boolean))];
      return wrap(f, [input, h('datalist', { id: `${id}-list` }, seen.map((s) => h('option', { value: s })))], id);
    }
  }
}

function put(file, path, v) {
  const keys = path.split('.'); const last = keys.pop();
  let o = state.work[file];
  for (const k of keys) o = o[k] ??= {};
  if (v === undefined) delete o[last]; else o[last] = v;
}

function grow(t) {
  const fit = () => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
  t.addEventListener('input', fit);
  requestAnimationFrame(fit);
  return t;
}

function counted(f, input) {
  if (!f.count) return input;
  const note = h('span', { class: 'count' });
  const show = () => { note.textContent = `${input.value.length} of ${f.count}`; note.classList.toggle('over', input.value.length > f.count); };
  input.addEventListener('input', show); show();
  return h('div', { class: 'counted' }, input, note);
}

/** A colour picker and its code side by side. Empty means the original colour. */
function colour(at, value, fallback, set, clear) {
  const code = h('input', { ...at, value: value ?? '', placeholder: fallback, maxlength: 7, spellcheck: 'false', class: 'code' });
  const pick = h('input', { type: 'color', value: isHex(value) ? value : fallback, 'aria-label': 'Pick a colour' });
  pick.addEventListener('input', () => { code.value = pick.value.toUpperCase(); code.classList.remove('wrong'); set(code.value); });
  code.addEventListener('input', () => {
    const v = code.value.trim() && !code.value.trim().startsWith('#') ? `#${code.value.trim()}` : code.value.trim();
    code.classList.toggle('wrong', !!v && !isHex(v));
    if (isHex(v)) { pick.value = v; set(v.toUpperCase()); }
  });
  code.addEventListener('change', () => { if (!code.value.trim()) clear(); });
  return h('div', { class: 'colour' }, pick, code, value && h('button', { type: 'button', class: 'plain small', onclick: clear }, 'Original'));
}

const choice = (at, options, value, set) => h('select', { ...at, onchange: (e) => set(options.find((o) => String(o[0]) === e.target.value)[0]) }, options.map(([v, l]) => h('option', { value: String(v), selected: String(v) === String(value) }, l)));

// ------------------------------------------------ text with bold and accent

function toMarks(root, multi) {
  const read = (node, bold, em) => {
    if (node.nodeType === 3) {
      const t = node.nodeValue.replace(/\u00a0/g, ' ').replace(/\*/g, '').replace(/\n/g, ' ');
      if (!t.trim() || (!bold && !em)) return t;
      const [, a, b, c] = t.match(/^(\s*)(.*?)(\s*)$/s);
      return `${a}${bold ? `**${b}**` : `*${b}*`}${c}`;
    }
    if (node.nodeName === 'BR') return '\n';
    const s = node.style || {};
    const b = bold || /^(B|STRONG)$/.test(node.nodeName) || /^(bold|[6-9]00)$/.test(s.fontWeight || '');
    const e = em || /^(I|EM)$/.test(node.nodeName) || s.fontStyle === 'italic';
    return [...node.childNodes].map((n) => read(n, b, e)).join('');
  };
  const blocks = [];
  let loose = '';
  for (const n of root.childNodes) {
    if (/^(P|DIV)$/.test(n.nodeName)) { if (loose.trim()) blocks.push(loose); loose = ''; blocks.push(read(n)); } else loose += read(n);
  }
  if (loose.trim()) blocks.push(loose);
  const tidy = blocks.map((b) => b.replace(/\*\*\*\*/g, '').replace(/([^*]|^)\*\*(?=\*[^*])/g, '$1**').replace(/[ \t]+\n/g, '\n').replace(/\n$/, '').trim());
  return multi ? tidy.filter(Boolean).join('\n\n') : tidy.join(' ').replace(/\n+/g, ' ').trim();
}

const toHtml = (text, multi) => {
  const parts = multi ? String(text ?? '').split(/\n{2,}/) : [String(text ?? '')];
  const one = (p) => inline(p, {}).replace(/ class="[^"]*"/g, '');
  return multi ? parts.map((p) => `<p>${one(p) || '<br>'}</p>`).join('') : one(parts[0]);
};

function rich(at, value, set, multi) {
  const box = h('div', { ...at, class: `rich${multi ? ' multi' : ''}`, contenteditable: 'true', role: 'textbox', 'aria-multiline': String(multi), spellcheck: 'true' });
  box.innerHTML = toHtml(value, multi);
  const send = () => set(toMarks(box, multi));
  const run = (cmd) => { box.focus(); document.execCommand('styleWithCSS', false, false); document.execCommand(cmd); send(); mark(); };
  const b = h('button', { type: 'button', title: 'Bold (Ctrl+B)', 'aria-label': 'Bold', onmousedown: (e) => e.preventDefault(), onclick: () => run('bold') }, h('b', {}, 'B'));
  const i = h('button', { type: 'button', title: 'Accent in italics (Ctrl+I)', 'aria-label': 'Accent in italics', onmousedown: (e) => e.preventDefault(), onclick: () => run('italic') }, h('i', {}, 'I'));
  const mark = () => { try { b.classList.toggle('on', document.queryCommandState('bold')); i.classList.toggle('on', document.queryCommandState('italic')); } catch { /* not focused */ } };
  box.addEventListener('input', send);
  box.addEventListener('keyup', mark); box.addEventListener('mouseup', mark);
  box.addEventListener('focus', () => { try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* older browsers */ } });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !multi) e.preventDefault();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') e.preventDefault();
  });
  box.addEventListener('paste', (e) => {
    e.preventDefault();
    const t = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, multi ? t : t.replace(/\s+/g, ' '));
  });
  const holder = h('div', { class: 'richwrap' }, h('div', { class: 'tools' }, b, i), box);
  holder.querySelector('.rich').getMarks = () => toMarks(box, multi);
  return holder;
}

function article(at, value, set) {
  const t = grow(h('textarea', { ...at, rows: 12, value: value ?? '', oninput: (e) => set(e.target.value) }));
  const around = (a, b = a, sample = 'text') => {
    const [s, e] = [t.selectionStart, t.selectionEnd];
    const word = t.value.slice(s, e) || sample;
    t.setRangeText(a + word + b, s, e, 'select'); t.focus(); t.dispatchEvent(new Event('input'));
  };
  const line = (mark) => {
    const s = t.value.lastIndexOf('\n', t.selectionStart - 1) + 1;
    t.setRangeText(mark, s, s, 'end'); t.focus(); t.dispatchEvent(new Event('input'));
  };
  const b = (label, run) => h('button', { type: 'button', onclick: run }, label);
  return h('div', { class: 'richwrap' }, h('div', { class: 'tools' }, b(h('b', {}, 'B'), () => around('**')), b(h('i', {}, 'I'), () => around('*')), b('Heading', () => line('## ')), b('List', () => line('- ')), b('Link', () => around('[', '](https://)', 'link words'))), t);
}

// ------------------------------------------------ links and pictures

function link(at, value, set) {
  const id = `${at.id}-options`;
  const options = pages().map(({ page }) => [address(page), page.navTitle]);
  const stories = (state.work['content/news.json']?.items || []).map((x) => [`/news/${x.slug}`, `News: ${x.title}`]);
  const note = h('span', { class: 'linknote' });
  const show = (v) => { const hit = [...options, ...stories].find(([u]) => u === String(v).split(/[?#]/)[0]); note.textContent = hit ? hit[1] : /^https?:/.test(v) ? 'Opens in a new tab' : ''; };
  show(value ?? '');
  return h('div', {}, h('input', { ...at, value: value ?? '', placeholder: 'Pick a page or paste a web address', list: id, oninput: (e) => { set(e.target.value.trim()); show(e.target.value); } }), note, h('datalist', { id }, [...options, ...stories].map(([u, l]) => h('option', { value: u }, l))));
}

function image(at, value, set) {
  const choose = async () => { const p = await pickMedia(value); if (p) set(p); };
  return h('div', { class: 'image', 'data-path': at['data-path'], 'data-file': at['data-file'], tabindex: '-1' },
    value ? h('button', { type: 'button', class: 'thumb', onclick: choose, 'aria-label': 'Change picture' }, h('img', { src: mediaUrl(value), alt: '' })) : h('button', { type: 'button', class: 'thumb empty', onclick: choose }, icon('image', 22), 'Choose a picture'),
    value && h('div', { class: 'imgactions' }, h('button', { type: 'button', class: 'plain small', onclick: choose }, 'Change'), h('button', { type: 'button', class: 'plain small', onclick: () => set('') }, 'Remove')));
}

// ------------------------------------------------ lists

function strings(f, file, path, value) {
  const change = (fn) => edit(file, () => { const a = clone(getAt(state.work[file], path) || []); fn(a); put(file, path, a); });
  return h('div', { class: 'field' }, h('span', { class: 'label' }, f.label), f.help && h('p', { class: 'help' }, f.help),
    h('div', { class: 'strings' }, value.map((s, i) => h('div', { class: 'string' },
      h('input', { value: s, 'aria-label': `${f.label} ${i + 1}`, 'data-path': `${path}.${i}`, 'data-file': file, oninput: (e) => setValue(file, `${path}.${i}`, e.target.value) }),
      iconButton('up', 'Move up', () => change((a) => a.splice(i - 1, 0, a.splice(i, 1)[0])), { disabled: i === 0, size: 15 }),
      iconButton('trash', 'Remove', () => change((a) => a.splice(i, 1)), { size: 15 })))),
    h('button', { type: 'button', class: 'add', onclick: () => change((a) => a.push('')) }, icon('plus', 15), 'Add'));
}

function figures(f, file, path, value) {
  const all = state.work['content/settings.json'].figures || [];
  return h('div', { class: 'field' }, h('span', { class: 'label' }, f.label), h('div', { class: 'checks' }, all.map((x) => h('label', {}, h('input', { type: 'checkbox', checked: value.includes(x.key), onchange: (e) => edit(file, () => put(file, path, e.target.checked ? [...value, x.key] : value.filter((k) => k !== x.key))) }), `${x.value}  ${x.label}`))), h('p', { class: 'help' }, f.help));
}

function group(f, file, path, value) {
  const on = !f.optional || (value && Object.values(value).some((v) => v !== '' && v !== undefined));
  if (!on) return h('div', { class: 'field' }, h('button', { type: 'button', class: 'add', onclick: () => edit(file, () => put(file, path, Object.fromEntries(f.fields.map((x) => [x.name, x.kind === 'link' ? '/contact' : 'New text'])))) }, icon('plus', 15), `Add: ${f.label.toLowerCase()}`));
  return h('fieldset', {}, h('legend', {}, f.label), drawFields(f.fields, file, path), f.optional && h('button', { type: 'button', class: 'plain small', onclick: () => edit(file, () => put(file, path, undefined)) }, 'Remove'));
}

export function list(f, file, path, value, { onOpen } = {}) {
  const change = (fn) => edit(file, () => { const a = getAt(state.work[file], path) || []; fn(a); put(file, path, a); });
  const move = (from, to) => { if (to < 0 || to >= value.length || from === to) return; swapOpen(file, path, from, to); change((a) => a.splice(to, 0, a.splice(from, 1)[0])); };
  const rows = value.map((x, i) => {
    const key = `${file}|${path}.${i}`;
    const isOpen = opened.has(key) && !onOpen;
    const name = plain(f.title?.(x) || '') || `${f.item} ${i + 1}`;
    const row = h('div', { class: `row${isOpen ? ' open' : ''}${x.hidden ? ' off' : ''}`, 'data-row': `${path}.${i}`, 'data-file': file },
      h('div', { class: 'rowhead' },
        h('span', { class: 'grip', title: 'Drag to move' }, icon('drag', 16)),
        h('button', { type: 'button', class: 'rowname', 'aria-expanded': String(isOpen), onclick: () => { if (onOpen) return onOpen(i); if (isOpen) opened.delete(key); else opened.add(key); document.dispatchEvent(new CustomEvent('redraw')); } }, name, f.sub && h('small', {}, f.sub(x))),
        h('span', { class: 'acts' }, iconButton('up', `Move ${name} up`, () => move(i, i - 1), { disabled: i === 0, size: 15 }),
        iconButton('down', `Move ${name} down`, () => move(i, i + 1), { disabled: i === value.length - 1, size: 15 }),
        iconButton(x.hidden ? 'eyeoff' : 'eye', x.hidden ? `Show ${name}` : `Hide ${name}`, () => change((a) => { if (a[i].hidden) delete a[i].hidden; else a[i].hidden = true; }), { size: 15 }),
        iconButton('copy', `Copy ${name}`, () => change((a) => { const c = clone(a[i]); if (c.slug) c.slug = `${c.slug}-copy`; if (c.key) c.key = `n${Date.now().toString(36)}`; a.splice(i + 1, 0, c); }), { size: 15, disabled: f.max && value.length >= f.max }),
        iconButton('trash', `Delete ${name}`, async () => { change((a) => a.splice(i, 1)); opened.delete(key); toast(`Deleted “${name}”. Use Undo to bring it back.`); }, { size: 15 }))),
      isOpen && h('div', { class: 'rowbody' }, drawFields(f.fields, file, `${path}.${i}`)));
    drag(row, i, move);
    return row;
  });
  const adding = !f.max || value.length < f.max;
  return h('div', { class: 'field k-list' }, f.label && h('span', { class: 'label' }, f.label), f.help && h('p', { class: 'help' }, f.help), h('div', { class: 'rows' }, rows),
    adding && f.make && h('button', { type: 'button', class: 'add', onclick: () => { const n = f.newest ? 0 : value.length; if (f.newest) [...opened].filter((k) => k.startsWith(`${file}|${path}.`)).forEach((k) => opened.delete(k)); opened.add(`${file}|${path}.${n}`); change((a) => (f.newest ? a.unshift(f.make()) : a.push(f.make()))); } }, icon('plus', 15), `Add ${/^[aeiou]/.test(f.item) ? 'an' : 'a'} ${f.item}`));
}

function swapOpen(file, path, a, b) {
  const ka = `${file}|${path}.${a}`, kb = `${file}|${path}.${b}`;
  const [oa, ob] = [opened.has(ka), opened.has(kb)];
  if (oa) opened.add(kb); else opened.delete(kb);
  if (Math.abs(a - b) === 1 && ob) opened.add(ka); else opened.delete(ka);
}

let dragged = null;
export function drag(row, i, move) {
  const grip = row.querySelector('.grip');
  grip.addEventListener('mousedown', () => { row.draggable = true; });
  row.addEventListener('dragstart', (e) => { e.stopPropagation(); dragged = { i, parent: row.parentElement }; row.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); });
  row.addEventListener('dragend', () => { row.draggable = false; row.classList.remove('dragging'); dragged = null; document.querySelectorAll('.over').forEach((x) => x.classList.remove('over')); });
  row.addEventListener('dragover', (e) => { if (dragged?.parent === row.parentElement) { e.preventDefault(); e.stopPropagation(); row.classList.add('over'); } });
  row.addEventListener('dragleave', () => row.classList.remove('over'));
  row.addEventListener('drop', (e) => { if (dragged?.parent === row.parentElement) { e.preventDefault(); e.stopPropagation(); move(dragged.i, i); } });
}
export { ask };
