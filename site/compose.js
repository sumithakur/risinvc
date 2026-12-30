// The article box on the “Write for us” page: type, or paste from Word, Google Docs or a web page.
// Without this script visitors still have a plain text box.
import { article, safeUrl } from './text.js';
import { fromHtml } from './blocks.js';

const link = (u) => (/^(https?:|mailto:)/i.test(u) ? safeUrl(u) : '');
const toText = (root) => fromHtml(root, { link, picture: () => '' });
const cmd = (name, value) => document.execCommand(name, false, value);

function compose(area) {
  const form = area.form, note = form.querySelector('[data-form-note]');
  const box = document.createElement('div');
  Object.assign(box, { className: 'field compose', contentEditable: 'true' });
  for (const [k, v] of Object.entries({ role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': `${area.id}-label`, 'data-placeholder': area.placeholder })) box.setAttribute(k, v);
  const bar = document.createElement('div');
  bar.className = 'compose-bar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Text style');
  const at = (sel) => { const n = getSelection().anchorNode, el = n && (n.nodeType === 1 ? n : n.parentElement)?.closest(sel); return el && box.contains(el) ? el : null; };
  const change = () => { area.value = toText(box); box.classList.toggle('empty', !box.textContent.trim()); };
  const block = (tag) => cmd('formatBlock', at(tag) ? 'p' : tag);
  for (const [label, name, run] of [['Heading', 'Heading', () => block('h2')], ['B', 'Bold', () => cmd('bold')], ['I', 'Italic', () => cmd('italic')], ['List', 'List', () => cmd('insertUnorderedList')], ['Quote', 'Quote', () => block('blockquote')]]) {
    const b = document.createElement('button');
    Object.assign(b, { type: 'button', textContent: label, title: name });
    b.setAttribute('aria-label', name);
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => { box.focus(); run(); change(); });
    bar.append(b);
  }
  box.addEventListener('focus', () => cmd('defaultParagraphSeparator', 'p'));
  box.addEventListener('input', change);
  box.addEventListener('paste', (e) => {
    e.preventDefault();
    const html = e.clipboardData.getData('text/html'), plain = e.clipboardData.getData('text/plain');
    const doc = html && new DOMParser().parseFromString(html, 'text/html');
    const text = doc ? toText(doc.body) : plain.replace(/\r/g, '').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean).join('\n\n');
    if (doc?.querySelector('img') || (!text && e.clipboardData.files.length)) note.textContent = 'Pictures cannot be sent with this form. We will ask you for them by email.';
    if (!text) return;
    const inside = article(text, {});
    // A few words stay in the line they were pasted into.
    cmd('insertHTML', /\n/.test(text) || !/^<p>/.test(inside) ? inside : inside.replace(/^<p>|<\/p>$/g, ''));
    change();
  });
  box.addEventListener('drop', (e) => e.preventDefault());
  box.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); });
  form.addEventListener('reset', () => { box.replaceChildren(); setTimeout(change); });
  box.innerHTML = article(area.value, {});
  area.hidden = true; area.required = false;
  form.querySelector(`label[for="${area.id}"]`)?.addEventListener('click', () => box.focus());
  area.before(bar, box);
  change();
}
document.querySelectorAll('textarea[data-compose]').forEach(compose);
