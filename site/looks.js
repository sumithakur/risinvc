// The style of single elements: what the editor's Style panel saves, turned into CSS.
// A style is kept beside the words it belongs to, in "looks", so it moves when they move:
//   { "title": "…", "looks": { "title": { "size": 30, "phone": { "size": 22 } } } }
// A section's "looks" can also style every card in it at once, with names such as "all-items-title".
import { FONTS, isHex } from './design.js';

const number = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null);
const SHADOWS = { none: 'none', soft: '0 2px 10px rgb(20 12 40 / .07)', medium: '0 10px 30px rgb(20 12 40 / .12)', strong: '0 20px 50px rgb(20 12 40 / .22)' };
const SIDE = { left: 'flex-start', center: 'center', right: 'flex-end' };

function rules(at, l) {
  const own = [], inside = [], picture = [], accent = [], shell = [];
  const px = (list, name, css, min = 0, max = 2000, unit = 'px') => { const v = number(l[name], min, max); if (v !== null) list.push(...[].concat(css).map((c) => `${c}:${v}${unit}`)); };
  // words
  if (FONTS[l.font]) own.push(`font-family:${FONTS[l.font][1]}`);
  px(own, 'size', 'font-size', 8, 200);
  px(own, 'weight', 'font-weight', 100, 900, '');
  px(own, 'leading', 'line-height', 0.7, 3, '');
  px(own, 'tracking', 'letter-spacing', -10, 30);
  if (l.caps === true) own.push('text-transform:uppercase');
  if (l.caps === false) own.push('text-transform:none');
  if (SIDE[l.align]) own.push(`text-align:${l.align}`, `align-items:${SIDE[l.align]}`, `justify-content:${SIDE[l.align]}`);
  if (isHex(l.color)) { own.push(`color:${l.color}`); inside.push(`color:${l.color}`); }
  if (isHex(l.accent)) accent.push(`color:${l.accent}`);
  // boxes
  if (isHex(l.bg)) own.push(isHex(l.bg2) ? `background:linear-gradient(135deg,${l.bg},${l.bg2})` : `background:${l.bg}`);
  if (l.clear) own.push('background:transparent');
  if (isHex(l.border)) own.push(`border-color:${l.border}`);
  const line = number(l.borderW, 0, 20);
  if (line !== null) own.push(`border-width:${line}px`, 'border-style:solid');
  px(own, 'radius', 'border-radius', 0, 999);
  px(own, 'pad', 'padding');
  px(own, 'padX', ['padding-left', 'padding-right']);
  px(own, 'padT', 'padding-top');
  px(own, 'padB', 'padding-bottom');
  if (l.shadow in SHADOWS) own.push(`box-shadow:${SHADOWS[l.shadow]}`);
  px(own, 'minH', 'min-height');
  px(own, 'max', 'max-width', 40, 2400);
  px(own, 'top', 'margin-top', -300, 600);
  px(own, 'bottom', 'margin-bottom', -300, 600);
  if (l.full) own.push('width:100%');
  px(shell, 'inner', 'max-width', 300, 2400);
  // pictures
  px(picture, 'height', 'height', 8, 1400);
  if (number(l.height, 8, 1400) !== null) picture.push('max-height:none', 'aspect-ratio:auto');
  px(picture, 'width', 'width', 5, 100, '%');
  px(picture, 'round', 'border-radius', 0, 999);
  if (['cover', 'contain'].includes(l.fit)) picture.push(`object-fit:${l.fit}`);
  if (l.grey === 'yes') picture.push('filter:grayscale(1)');
  if (l.grey === 'no') picture.push('filter:none');
  const rule = (sel, list) => (list.length ? `${sel}{${list.join(';')}}` : '');
  // Buttons inside a box keep their own colours.
  return rule(at, own) + rule(`${at} :where(:not(.btn,.btn *,svg *))`, inside) + rule(`${at} em`, accent) + rule(`${at} img,img${at}`, picture) + rule(`${at}>.shell`, shell);
}

export function lookCss(id, look, edit) {
  const at = `[data-el~="${id}"][data-el]`;
  let css = rules(at, look);
  if (look.tablet) { const r = rules(at, look.tablet); if (r) css += `@media (max-width:1023px){${r}}`; }
  if (look.phone) { const r = rules(at, look.phone); if (r) css += `@media (max-width:767px){${r}}`; }
  const gone = edit ? 'opacity:.28;outline:1px dashed #8B68F6' : 'display:none!important';
  if (look.show === 'none') css += `${at}{${gone}}`;
  if (look.show === 'computer') css += `@media (max-width:1023px){${at}{${gone}}}`;
  if (look.show === 'mobile') css += `@media (min-width:1024px){${at}{${gone}}}`;
  return css;
}

/** Where the style of a piece of content is kept: the nearest object around it, and a name inside its "looks". */
export function lookAt(data, path) {
  const parts = path.split('.');
  let cut = parts.length - 1;
  const read = (n) => parts.slice(0, n).reduce((o, k) => (o === undefined || o === null ? o : o[k]), data);
  let owner = read(cut);
  while (cut > 0 && Array.isArray(owner)) owner = read(--cut);
  const name = parts.slice(cut).filter((x) => !/^\d+$/.test(x)).join('-');
  return { owner, base: parts.slice(0, cut).join('.'), name };
}

/** The name that styles every similar element in a section, or '' when there is only one of it. */
export function groupName(path) {
  const parts = path.replace(/^sections\.\d+\.?/, '').split('.');
  if (parts[0] === 'columns' || parts[0] === 'buttons' || !parts.some((x) => /^\d+$/.test(x))) return '';
  return `all-${parts.filter((x) => !/^\d+$/.test(x)).join('-')}`;
}
