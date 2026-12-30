// Turns the design settings (content/settings.json, "design" and "motion") into CSS variables.
// An empty setting keeps the original look, which is written in site.css.

export const COLOURS = { primary: '#2B204C', accent: '#952828', highlight: '#8B68F6', tint: '#FAF9FF' };
export const FONTS = {
  playfair: ['Playfair Display', '"Playfair Display Variable", "Playfair Display", Georgia, serif'],
  fraunces: ['Fraunces', '"Fraunces Variable", Georgia, serif'],
  lora: ['Lora', '"Lora Variable", Georgia, serif'],
  jakarta: ['Plus Jakarta Sans', '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", system-ui, sans-serif'],
  inter: ['Inter', '"Inter Variable", system-ui, sans-serif'],
  manrope: ['Manrope', '"Manrope Variable", system-ui, sans-serif'],
  dmsans: ['DM Sans', '"DM Sans Variable", system-ui, sans-serif'],
};
const CORNERS = { square: [0, 0, 0, 0], round: [6, 10, 16, 20] };
const SPACING = { compact: 0.7, roomy: 1.3 };
const HEADINGS = { small: 0.86, large: 1.14 };
const SPEED = { slow: 1.6, fast: 0.6 };

export const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v || '');
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, part) => a.map((x, i) => Math.round(x + (b[i] - x) * part));
const WHITE = [255, 255, 255], BLACK = [0, 0, 0], INK = [9, 14, 26];
const light = (c) => {
  const [r, g, b] = c.map((x) => { const v = x / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const between = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
export const contrast = (a, b) => between(rgb(a), rgb(b));
export const isDark = (hex) => between(rgb(hex), WHITE) >= between(rgb(hex), INK);
/** Darkens a colour until it can be read as text on white. */
const readable = (c, need = 4.6) => { let out = c; for (let i = 0; i < 40 && between(out, WHITE) < need; i++) out = mix(out, BLACK, 0.06); return out; };

const line = (name, value) => `--${name}:${Array.isArray(value) ? value.join(' ') : value}`;

/** The panels, borders and text that sit on a dark background. */
function onDark(base) {
  return [line('primary', base), line('dark-dim', mix(base, BLACK, 0.25)), line('dark-panel', mix(base, WHITE, 0.05)), line('dark-line', mix(base, WHITE, 0.15))];
}

export function designCss(settings = {}) {
  const d = settings.design || {}, m = settings.motion || {};
  const vars = [];
  const pick = (name) => (isHex(d[name]) && d[name].toLowerCase() !== COLOURS[name].toLowerCase() ? rgb(d[name]) : null);
  const primary = pick('primary'), accent = pick('accent'), highlight = pick('highlight'), tint = pick('tint');
  if (primary) vars.push(...onDark(primary));
  if (accent) vars.push(line('accent', accent), line('accent-hover', mix(accent, BLACK, 0.18)), line('accent-text', readable(accent)), line('on-accent', between(accent, WHITE) >= 4 ? WHITE : INK));
  if (highlight) vars.push(line('highlight', highlight), line('highlight-text', readable(mix(highlight, BLACK, 0.25), 6)), line('highlight-soft', mix(highlight, WHITE, 0.57)));
  if (tint || highlight) { const t = tint || rgb(COLOURS.tint); vars.push(line('tint', t), line('tint-strong', mix(t, highlight || rgb(COLOURS.highlight), 0.05))); }
  if (FONTS[d.headingFont]) vars.push(line('font-display', FONTS[d.headingFont][1]));
  if (FONTS[d.bodyFont]) vars.push(line('font-body', FONTS[d.bodyFont][1]));
  if (CORNERS[d.corners]) ['r-sm', 'r', 'r-md', 'r-lg'].forEach((n, i) => vars.push(line(n, `${CORNERS[d.corners][i]}px`)));
  if (d.buttons === 'pill') vars.push(line('r-btn', '999px'));
  if (SPACING[d.spacing]) vars.push(line('space', SPACING[d.spacing]));
  if (HEADINGS[d.headings]) vars.push(line('head', HEADINGS[d.headings]));
  if (SPEED[m.speed]) vars.push(line('slow', SPEED[m.speed]));
  if (m.hover === 'none') vars.push('--lift:0px', '--zoom:1', '--nudge:0px', '--rise-shadow:none');
  if (m.hover === 'strong') vars.push('--lift:-8px', '--zoom:1.07', '--lift-shadow:0 18px 40px rgb(var(--primary) / .16)');
  // Browsers without this feature simply open the next page as usual.
  const fade = m.pages === 'none' ? '' : '@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}';
  return `${vars.length ? `:root{${vars.join(';')}}` : ''}${fade}`;
}

const PAD = { none: 0, tight: 0.55, roomy: 1.4 };
/** Choices made for one section: its own background and spacing. */
export function sectionStyle(s) {
  const out = [];
  if (s.theme === 'custom' && isHex(s.bg)) { out.push(`background-color:${s.bg}`); if (isDark(s.bg)) out.push(...onDark(rgb(s.bg))); }
  if (s.pad in PAD) out.push(line('pad', PAD[s.pad]));
  return out.length ? ` style="${out.join(';')}"` : '';
}
