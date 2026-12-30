// Small helpers for building the interface.
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && !['list', 'form', 'type'].includes(k) && typeof v !== 'string') el[k] = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(9).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const paths = {
  page: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>', list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.800"/><path d="m4 18 5-5 4 4 3-3 4 4"/>', gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h4"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>', eyeoff: '<path d="M3 3l18 18M10 5.200A9 9 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.300 3.900M6.500 6.600A17 17 0 0 0 2 12s4 7 10 7a9 9 0 0 0 4.500-1.200"/>',
  drag: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', undo: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="m16 5 4 4-4 4"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  desktop: '<rect x="3" y="4" width="18" height="12" rx="1.500"/><path d="M8 20h8"/>', tablet: '<rect x="5" y="3" width="14" height="18" rx="2"/>', phone: '<rect x="7" y="3" width="10" height="18" rx="2"/>',
  brush: '<path d="M14 4l6 6-8.500 8.500a2 2 0 0 1-2.800 0l-3.200-3.200a2 2 0 0 1 0-2.800z"/><path d="M9 9l6 6M6 18l-3 3"/>', play: '<path d="M8 5l11 7-11 7z"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', out: '<path d="M7 17 17 7M8 7h9v9"/>', warn: '<path d="M12 4 2.500 20h19z"/><path d="M12 10v4M12 17h.01"/>', pencil: '<path d="m4 20 1-4L16 5l3 3L8 19z"/>',
};
export function icon(name, size = 18) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
  return span;
}
export const iconButton = (name, label, onclick, more = {}) => h('button', { type: 'button', class: `ib ${more.class || ''}`, title: label, 'aria-label': label, onclick, disabled: more.disabled }, icon(name, more.size || 17));

export function toast(message, { action, run, bad, stay } = {}) {
  // The article page covers everything else, so messages appear inside it while it is open.
  const place = document.querySelector('dialog.writer[open]') || document.body;
  let box = place.querySelector(':scope > .toasts');
  if (!box) place.append((box = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' })));
  const t = h('div', { class: `toast${bad ? ' bad' : ''}` }, h('span', {}, message), action && h('button', { type: 'button', onclick: () => { t.remove(); run(); } }, action), h('button', { type: 'button', class: 'x', 'aria-label': 'Dismiss', onclick: () => t.remove() }, icon('close', 14)));
  box.append(t);
  if (!stay) setTimeout(() => t.remove(), bad ? 9000 : 4500);
  return t;
}

export function dialog({ title, body, actions = [], wide }) {
  const el = h('dialog', { class: wide ? 'wide' : '' },
    h('div', { class: 'dhead' }, h('h2', {}, title), iconButton('close', 'Close', () => el.close())),
    h('div', { class: 'dbody' }, body),
    actions.length ? h('div', { class: 'dfoot' }, actions.map((a) => h('button', { type: 'button', class: a.main ? 'main' : a.danger ? 'danger' : 'plain', onclick: () => a.run(el), disabled: a.disabled }, a.label))) : null);
  el.addEventListener('close', () => el.remove());
  el.addEventListener('mousedown', (e) => { if (e.target === el) el.close(); });
  document.body.append(el);
  el.showModal();
  return el;
}

export const ask = (title, message, label, danger) => new Promise((done) => {
  let answer = false;
  const el = dialog({ title, body: h('p', {}, message), actions: [{ label: 'Cancel', run: (d) => d.close() }, { label, main: !danger, danger, run: (d) => { answer = true; d.close(); } }] });
  el.addEventListener('close', () => done(answer));
});

export const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
export const getAt = (obj, path) => (path ? path.split('.') : []).reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), obj);
export function setAt(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  let o = obj;
  keys.forEach((k, i) => { if (o[k] === undefined || o[k] === null) o[k] = /^\d+$/.test(keys[i + 1] ?? last) ? [] : {}; o = o[k]; });
  if (value === undefined) delete o[last]; else o[last] = value;
}
