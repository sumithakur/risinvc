// Tools drawn over the preview: move, copy, hide and delete sections and elements, and drag them to a new place.
import { getAt } from './dom.js';

const CSS = `
.rt{position:absolute;z-index:80;display:none;align-items:center;gap:1px;background:#2b204c;border-radius:6px;padding:2px;font:600 12px/1 system-ui,sans-serif;color:#fff;box-shadow:0 4px 14px #1a162640}
.rt.show{display:flex}.rt.item{background:#6d47e8}
.rt b{padding:0 8px;font-weight:600;white-space:nowrap;max-width:160px;overflow:hidden;text-overflow:ellipsis}
.rt button{all:unset;box-sizing:border-box;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;border-radius:4px;cursor:pointer}
.rt button:hover,.rt button:focus-visible{background:#ffffff33}.rt button[disabled]{opacity:.35;pointer-events:none}
.rt .hold{cursor:grab;touch-action:none}.dragging-now,.dragging-now *{cursor:grabbing!important;user-select:none}
.rt-add{position:absolute;z-index:79;left:50%;transform:translate(-50%,-50%);display:none;align-items:center;gap:6px;background:#6d47e8;color:#fff;border:0;border-radius:999px;padding:9px 16px;font:600 13px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px #1a162640}
.rt-add.show{display:inline-flex}
.rt-line{position:absolute;z-index:81;display:none;background:#6d47e8;border-radius:3px;pointer-events:none}.rt-line.show{display:block}
[data-edit].chosen{outline:2px solid #6d47e8!important;outline-offset:2px}`;
const ICON = {
  up: 'm6 15 6-6 6 6', down: 'm6 9 6 6 6-6', copy: 'M9 9h11v11H9zM15 9V4H4v11h5', hide: 'M3 3l18 18M10 5.2A9 9 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.3 3.9M6.500 6.600A17 17 0 0 0 2 12s4 7 10 7a9 9 0 0 0 4.500-1.200',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', hold: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
};
const BOX = '[data-edit$="@box"]';

/** act: { section(action, index), item(action, file, array, index), move(file, fromArray, from, toArray, to), add(index), name(index), work() } */
export function canvas(doc, act) {
  const win = doc.defaultView;
  doc.head.append(Object.assign(doc.createElement('style'), { textContent: CSS }));
  const make = (tag, cls) => { const el = doc.createElement(tag); el.className = cls; doc.documentElement.append(el); return el; };
  const button = (name, label, run) => {
    const b = doc.createElement('button');
    Object.assign(b, { type: 'button', title: label, innerHTML: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICON[name]}"/></svg>` });
    b.setAttribute('aria-label', label);
    b.dataset.act = name;
    if (run) b.addEventListener('click', run);
    return b;
  };
  let section = null, item = null, drag = null;
  const bar = make('div', 'rt'), small = make('div', 'rt item'), add = make('button', 'rt-add'), line = make('div', 'rt-line');
  add.type = 'button'; add.textContent = '+ Add a section here';
  const title = doc.createElement('b');
  const si = () => Number(section.dataset.section);
  bar.append(title, ...[['up', 'Move section up'], ['down', 'Move section down'], ['copy', 'Copy section'], ['hide', 'Hide or show section'], ['trash', 'Delete section']].map(([a, l]) => button(a, l, () => section && act.section(a, si()))));
  add.addEventListener('click', () => section && act.add(si() + 1));
  const spot = (el) => { const [file, path] = el.dataset.edit.split('|'); const parts = path.split('.').slice(0, -1); const index = Number(parts.pop()); return { file, list: parts.join('.'), index }; };
  const hold = button('hold', 'Drag to a new place');
  hold.className = 'hold';
  small.append(hold, ...[['up', 'Move back'], ['down', 'Move forward'], ['copy', 'Copy'], ['hide', 'Hide'], ['trash', 'Delete']].map(([a, l]) => button(a, l, () => { if (item) { const s = spot(item); act.item(a, s.file, s.list, s.index); } })));

  const place = () => {
    const live = (el) => el && el.isConnected;
    const y = win.scrollY;
    if (live(section) && !drag) {
      const r = section.getBoundingClientRect();
      title.textContent = act.name(si());
      bar.style.top = `${Math.max(r.top + y + 6, y + 92)}px`; bar.style.right = '10px';
      add.style.top = `${r.bottom + y}px`;
    }
    bar.classList.toggle('show', !!live(section) && !drag); add.classList.toggle('show', !!live(section) && !drag);
    if (live(item)) {
      const r = item.getBoundingClientRect(), { file, list, index } = spot(item);
      const all = getAt(act.work()[file], list) || [];
      small.style.top = `${Math.max(0, r.top + y - 15)}px`; small.style.left = `${Math.max(4, r.left + 6)}px`;
      small.querySelector('[data-act=up]').disabled = index === 0;
      small.querySelector('[data-act=down]').disabled = index >= all.length - 1;
      const own = file.startsWith('content/pages/'); // lists such as Ventures are shared by several pages
      small.querySelector('[data-act=trash]').hidden = !own; small.querySelector('[data-act=trash]').style.display = own ? '' : 'none';
      small.querySelector('[data-act=copy]').style.display = own ? '' : 'none';
    }
    small.classList.toggle('show', !!live(item));
  };
  doc.addEventListener('mouseover', (e) => {
    if (drag || e.target.closest('.rt,.rt-add')) return;
    section = e.target.closest('[data-section]') || section;
    item = e.target.closest(BOX);
    place();
  });
  win.addEventListener('scroll', place, { passive: true });
  win.addEventListener('resize', place);

  // Dragging works between places of the same kind: cards in one list, or elements in any column of the page.
  const fits = (a, file, list) => a.file === file && (a.list === list || (a.list.endsWith('.blocks') && list.endsWith('.blocks')));
  const target = (x, y) => {
    const under = doc.elementsFromPoint(x, y);
    for (const el of under) {
      const box = el.closest(BOX);
      for (let b = box; b; b = b.parentElement?.closest(BOX)) {
        const s = spot(b);
        if (!fits(drag, s.file, s.list)) continue;
        const r = b.getBoundingClientRect();
        // Cards in a carousel or list sit inside an <li>, so look at the row they are in.
        const cell = b.parentElement.matches('li') ? b.parentElement : b;
        const across = [cell.nextElementSibling, cell.previousElementSibling].some((x) => x && Math.abs(x.getBoundingClientRect().top - cell.getBoundingClientRect().top) < 8);
        const after = across ? x > r.left + r.width / 2 : y > r.top + r.height / 2;
        return { ...s, to: s.index + (after ? 1 : 0), line: across ? [after ? r.right + 4 : r.left - 8, r.top, 4, r.height] : [r.left, after ? r.bottom + 4 : r.top - 8, r.width, 4] };
      }
      const drop = el.closest('[data-drop]');
      const file = drop?.closest('[data-section]') && drop.dataset.edit.split('|')[0];
      if (drop && fits(drag, file, drop.dataset.drop)) {
        const r = drop.getBoundingClientRect();
        return { file, list: drop.dataset.drop, to: (getAt(act.work()[file], drop.dataset.drop) || []).length, line: [r.left, r.bottom - 4, r.width, 4] };
      }
    }
    return null;
  };
  hold.addEventListener('pointerdown', (e) => {
    if (!item) return;
    e.preventDefault();
    drag = spot(item); item.style.opacity = '.4'; doc.documentElement.classList.add('dragging-now'); small.style.pointerEvents = 'none';
    hold.setPointerCapture(e.pointerId);
    place();
  });
  hold.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (e.clientY < 110) win.scrollBy({ top: -18, behavior: 'instant' }); else if (e.clientY > win.innerHeight - 70) win.scrollBy({ top: 18, behavior: 'instant' });
    drag.at = target(e.clientX, e.clientY);
    line.classList.toggle('show', !!drag.at);
    if (drag.at) { const [l, t, w, hh] = drag.at.line; Object.assign(line.style, { left: `${l}px`, top: `${t + win.scrollY}px`, width: `${w}px`, height: `${hh}px` }); }
  });
  const end = (drop) => {
    if (!drag) return;
    const { file, list, index, at } = drag;
    drag = null; line.classList.remove('show'); doc.documentElement.classList.remove('dragging-now'); small.style.pointerEvents = '';
    if (item) item.style.opacity = '';
    if (drop && at) act.move(file, list, index, at.list, at.to);
    place();
  };
  hold.addEventListener('pointerup', () => end(true));
  hold.addEventListener('pointercancel', () => end(false));
  doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') end(false); });

  return {
    /** After the page was drawn again, the elements under the tools are new ones. */
    refresh() { section = section && doc.querySelector(`[data-section="${section.dataset.section}"]`); item = null; place(); },
    choose(file, path) { doc.querySelectorAll('.chosen').forEach((x) => x.classList.remove('chosen')); if (path) doc.querySelectorAll(`[data-edit="${file}|${path}"]`).forEach((x) => x.classList.add('chosen')); },
  };
}
