import { h, icon, iconButton, toast, dialog, ask, clone, getAt } from './dom.js';
import { state, api, load, catchUp, save, saveNow, unsaved, edit, undo, redo, onChange, emit, pages, address, fileName, changedFiles, changedMedia, isChanged, mediaSet, mediaUrl, recent } from './state.js';
import { SECTIONS, LAYOUTS, sectionDesign, ANCHOR, PAGE, LISTS, PARTNERS, SETTINGS } from './schema.js';
import { drawFields, list, open as unfold, drag, styling, styleKey, showStyleButtons, sectionLook } from './fields.js';
import { canvas } from './canvas.js';
import { library } from './media.js';
import { write } from './writer.js';
import { drawSubmitted } from './submitted.js';
import { makeContext, renderPage, renderStory } from '/admin/site/render.js';
import { checkContent } from '/admin/site/checks.js';
import { plain, slugify } from '/admin/site/text.js';

const app = document.getElementById('app');
// What the person is looking at: a page in the preview, and a form on the right.
const view = { page: 'content/pages/home.json', story: null, form: { kind: 'page' }, width: window.innerWidth < 900 ? 'phone' : 'desktop', screen: 'main', pane: 'edit' };
const ui = {};

// ------------------------------------------------------------------ sign-in

async function start() {
  let me;
  try { me = await api('GET', 'me'); } catch { return app.replaceChildren(h('p', { class: 'boot' }, 'The editor could not start. Check your connection and reload.')); }
  if (!me.user) return signIn(me);
  Object.assign(state, { user: me.user, weak: me.weak, branch: me.branch, production: me.production });
  if (!me.ready.github) return setup();
  try { await load(); } catch (e) { return app.replaceChildren(h('div', { class: 'gate' }, h('h1', {}, 'The editor cannot open the website content'), h('p', {}, e.message), h('button', { class: 'main', onclick: () => location.reload() }, 'Try again'))); }
  try { const live = await (await fetch('/build.json', { cache: 'no-store' })).json(); if (live.commit !== state.commit) state.media.forEach((m) => /^\/media\/(uploads|files)\//.test(m.path) && recent.add(m.path)); } catch { /* preview still works */ }
  if (!state.work[view.page]) view.page = pages()[0]?.file;
  if (!view.page) return app.replaceChildren(h('div', { class: 'gate' }, h('h1', {}, 'No pages here yet'), h('p', {}, `The branch “${state.branch}” has no website content in it. Merge the new site first, then reload.`)));
  layout();
  if (location.hash === '#submitted') screen('submitted');
  lookQuietly();
}

const setup = () => app.replaceChildren(h('div', { class: 'gate' }, h('h1', {}, 'One step left'), h('p', {}, 'The editor needs permission to publish. Add GITHUB_TOKEN to the site’s environment variables. On Netlify, these are under Project configuration. Then deploy again, or restart the server, and reload this page.'), h('p', {}, 'The README in the repository explains how to create the token.')));

function signForm(done, ready) {
  const error = h('p', { class: 'error', role: 'alert' });
  const button = h('button', { class: 'main', type: 'submit' }, 'Sign in');
  return h('form', { onsubmit: async (e) => {
    e.preventDefault(); error.textContent = ''; button.disabled = true;
    try { const d = new FormData(e.target); done(await api('POST', 'login', { name: d.get('name'), password: d.get('password') })); } catch (x) { error.textContent = x.message; }
    button.disabled = false;
  } }, h('label', {}, 'Name', h('input', { name: 'name', autocomplete: 'username', required: true, autofocus: true })), h('label', {}, 'Password', h('input', { name: 'password', type: 'password', autocomplete: 'current-password', required: true })), error, button, ready === false && h('p', { class: 'help' }, 'Sign-in is not set up yet. Add CMS_USER and CMS_PASS to the site’s environment variables, then deploy again or restart the server.'));
}
const signIn = (me) => app.replaceChildren(h('div', { class: 'gate' }, h('img', { src: '/media/brand/risin-logo-colour.png', alt: 'Risin Ventures', class: 'glogo' }), h('h1', {}, 'Website editor'), me.ready.problem && h('p', { class: 'hiddennote' }, me.ready.problem), signForm(() => start(), me.ready.signIn)));

let signing = false;
onChange((what) => {
  if (what !== 'signin' || signing || !state.user) return;
  signing = true;
  const el = dialog({ title: 'Please sign in again', body: h('div', { class: 'inline-sign' }, h('p', {}, 'Your session ended. Your changes are still here.'), signForm(() => { el.close(); save(); })) });
  el.addEventListener('close', () => { signing = false; });
});

// ------------------------------------------------------------------- layout

function layout() {
  ui.status = h('span', { class: 'status', role: 'status' });
  ui.undo = iconButton('undo', 'Undo (Ctrl+Z)', undo);
  ui.redo = iconButton('redo', 'Redo (Ctrl+Shift+Z)', redo);
  ui.publish = h('button', { type: 'button', class: 'main', onclick: publishDialog }, 'Publish');
  ui.nav = h('nav', { class: 'side', 'aria-label': 'Website content' });
  ui.frame = h('iframe', { title: 'Page preview', class: 'frame' });
  ui.stage = h('div', { class: 'stage' }, ui.frame);
  ui.where = h('div', { class: 'where' });
  ui.widths = h('div', { class: 'widths', role: 'group', 'aria-label': 'Preview size' }, [['desktop', 'Computer'], ['tablet', 'Tablet'], ['phone', 'Phone']].map(([k, l]) => iconButton(k, l, () => { view.width = k; styling.device = k; sizes(); drawForm(); })));
  ui.form = h('section', { class: 'form', 'aria-label': 'Edit' });
  ui.main = h('div', { class: 'main-area' }, h('div', { class: 'preview' }, h('div', { class: 'pbar' }, ui.where, h('button', { type: 'button', class: 'plain small play', title: 'Play the animations on this part of the page', onclick: () => play() }, icon('play', 14), 'Play'), ui.widths), ui.stage), ui.form);
  ui.full = h('div', { class: 'full', hidden: true });
  ui.panes = h('div', { class: 'panes' }, [['nav', 'Pages'], ['preview', 'Preview'], ['edit', 'Edit']].map(([k, l]) => h('button', { type: 'button', 'data-pane': k, onclick: () => pane(k) }, l)));
  app.replaceChildren(...[
    h('header', { class: 'top' },
      h('img', { src: '/media/brand/risin-symbol-colour.png', alt: '', class: 'mark' }), h('strong', { class: 'brand' }, 'Risin website'),
      !state.production && h('span', { class: 'badge', title: `Publishing here changes only the preview branch “${state.branch}”` }, 'Preview copy'),
      ui.status, h('span', { class: 'gap' }), ui.undo, ui.redo,
      h('a', { class: 'plain hide-s', href: '/', target: '_blank', rel: 'noopener' }, 'View site', icon('out', 15)), ui.publish,
      h('button', { type: 'button', class: 'plain hide-s', onclick: async () => { await saveNow().catch(() => {}); await api('POST', 'logout'); location.reload(); } }, 'Sign out')),
    state.weak ? h('div', { class: 'notice' }, icon('warn', 16), 'Your password is short. Please set one with at least 12 characters (CMS_PASS in the environment variables).') : null,
    h('div', { class: 'body' }, ui.nav, ui.main, ui.full), ui.panes].filter(Boolean));
  new ResizeObserver(sizes).observe(ui.stage);
  pane(view.pane); drawNav(); drawForm(); drawPreview(true); status();
}

function pane(k) { view.pane = k; document.body.dataset.pane = k; ui.panes?.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pane === k))); if (k === 'preview') sizes(); }

function status() {
  if (!ui.status) return;
  const text = { saved: 'All changes saved', waiting: 'Saving…', saving: 'Saving…', failed: 'Not saved' }[state.saving];
  ui.status.textContent = text; ui.status.classList.toggle('bad', state.saving === 'failed');
  ui.undo.disabled = !state.undo.length; ui.redo.disabled = !state.redo.length;
  const n = changedFiles().length + changedMedia().length;
  ui.publish.disabled = !n; ui.publish.textContent = n ? `Publish (${n})` : 'Published';
}

// -------------------------------------------------------------- navigation

function drawNav() {
  const mark = (p) => isChanged(p) && h('span', { class: 'dot', title: 'Changed, not published yet' });
  const f = view.form;
  const item = (label, on, run, sign, extra = '') => h('button', { type: 'button', class: `nav ${extra}${on ? ' on' : ''}`, 'aria-current': on ? 'true' : null, onclick: run }, h('span', {}, label), sign);
  const list = pages();
  const order = ['', 'about', 'portfolio', 'venture-studio', 'fund', 'programs', 'team', 'partners', 'news', 'careers', 'contact', 'build-with-us'];
  const rank = (s) => { const i = order.indexOf(s.split('/')[0]); return i < 0 ? 99 : i; };
  list.sort((a, b) => rank(a.page.slug) - rank(b.page.slug) || a.page.slug.localeCompare(b.page.slug));
  const tool = (key, label, ic) => h('button', { type: 'button', class: `nav tool${view.screen === key ? ' on' : ''}`, onclick: () => screen(key) }, icon(ic, 17), h('span', {}, label), key === 'checks' && notes().length ? h('span', { class: 'num' }, String(notes().length)) : null);
  const settings = Object.entries(SETTINGS);
  const sid = (k) => f.kind === 'settings' && f.key === k && view.screen === 'main';
  ui.nav.replaceChildren(
    h('h2', {}, 'Pages', iconButton('plus', 'New page', newPage, { size: 16 })),
    ...list.map(({ file, page }) => item(page.navTitle || page.slug || 'Home', view.screen === 'main' && !view.story && file === view.page && ['page', 'section'].includes(f.kind), () => openPage(file), mark(file), page.slug.includes('/') ? 'sub' : '')),
    h('h2', {}, 'Lists'),
    h('button', { type: 'button', class: `nav${view.screen === 'submitted' ? ' on' : ''}`, onclick: () => screen('submitted') }, h('span', {}, 'Submitted articles'), state.submitted ? h('span', { class: 'num', title: 'Waiting for you' }, String(state.submitted)) : null),
    ...Object.entries(LISTS).map(([k, l]) => item(l.name, view.screen === 'main' && f.kind === 'list' && f.key === k, () => openList(k), mark(`content/${k}.json`))),
    item('Partners', view.screen === 'main' && f.kind === 'partners', openPartners, mark('content/partners.json')),
    ...settings.filter(([, s]) => s.group === 'lists').map(([k, s]) => item(s.name, sid(k), () => openSettings(k))),
    h('h2', {}, 'Design'),
    ...settings.filter(([, s]) => s.group === 'design').map(([k, s]) => item(s.name, sid(k), () => openSettings(k))),
    h('h2', {}, 'Whole site'),
    ...settings.filter(([, s]) => !s.group).map(([k, s]) => item(s.name, sid(k), () => openSettings(k))),
    h('h2', {}, 'Tools'), tool('media', 'Pictures and files', 'image'), tool('checks', 'Checks', 'check'), tool('history', 'Earlier versions', 'clock'));
}

const pageAt = (url) => pages().find(({ page }) => address(page) === url)?.file;
function go(form, { page, story = null } = {}) {
  view.form = form; view.screen = 'main';
  const moved = (page && page !== view.page) || story !== view.story;
  if (page) view.page = page;
  view.story = story;
  ui.full.hidden = true; ui.main.hidden = false;
  if (view.pane === 'nav') pane('edit');
  drawNav(); drawForm(); ui.form.scrollTop = 0; drawPreview(moved);
}
const openPage = (file) => go({ kind: 'page' }, { page: file });
const openSection = (i, page = view.page) => go({ kind: 'section', index: i }, { page });
const openList = (key) => go({ kind: 'list', key }, { page: pageAt(LISTS[key].page) || view.page });
const openPartners = () => go({ kind: 'partners' }, { page: pageAt('/partners') || view.page });
const openSettings = (key) => go({ kind: 'settings', key }, { page: pageAt(SETTINGS[key].page) || view.page });
const storyFile = (f = view.form) => `content/${f.list || 'news'}.json`;
const storyBase = (f = view.form) => (f.list === 'cases' ? '/case-studies' : '/news');
/** Articles that open elsewhere have no page of their own, so the Insights page is shown for them. */
const storySlug = (f) => { const x = state.work[storyFile(f)]?.items?.[f.index]; return x && !x.link ? x.slug : null; };
function openWriter(file, index) {
  const x = state.work[file]?.items?.[index], key = file.slice(8, -5);
  if (!x) return;
  write(file, x.slug, { onPublish: publishDialog, onClose: (slug) => { const i = state.work[file].items.findIndex((y) => y.slug === slug); if (i < 0) openList(key); else openStory(i, key); } });
}
document.addEventListener('write', (e) => openWriter(e.detail.file, Number(e.detail.path.split('.')[1])));
function newStory(key) {
  const file = `content/${key}.json`;
  edit(file, () => { state.work[file].items.unshift(LISTS[key].make()); });
  openWriter(file, 0);
}
function openStory(i, key = 'news') { const form = { kind: 'story', list: key, index: i }; go(form, { page: pageAt('/news') || view.page, story: storySlug(form) }); }

// ------------------------------------------------------------------- forms

function drawForm() {
  if (!ui.form) return;
  const f = view.form, scroll = ui.form.scrollTop;
  const active = document.activeElement?.closest?.('[data-path]');
  const keep = active && ui.form.contains(active) ? [active.dataset.file, active.dataset.path] : null;
  const back = (label, run) => h('button', { type: 'button', class: 'back', onclick: run }, icon('back', 16), label);
  const title = (t, sub) => h('div', { class: 'title' }, h('h1', {}, t), sub && h('p', { class: 'help' }, sub));
  let body = [];
  if (f.kind === 'page') body = pageForm();
  if (f.kind === 'section') {
    const s = state.work[view.page]?.sections?.[f.index];
    if (!s) { view.form = { kind: 'page' }; return drawForm(); }
    const type = SECTIONS[s.type];
    const base = `sections.${f.index}`;
    const jump = { ventures: ['Ventures', () => openList('ventures')], team: ['Team', () => openList('team')], news: ['Articles', () => openList('news')], cases: ['Case studies', () => openList('cases')], events: ['Events', () => openList('events')], jobs: ['Careers', () => openList('jobs')], testimonials: ['Quotes', () => openList('testimonials')], logos: ['Partners', openPartners], figures: ['Key numbers', () => openSettings('figures')], contact: ['Contact details', () => openSettings('contact')] }[s.type];
    body = [back(state.work[view.page].navTitle || 'Page', () => openPage(view.page)), title(type?.name || s.type, type?.about),
      jump && h('button', { type: 'button', class: 'jump', onclick: jump[1] }, icon('list', 16), `Edit the ${jump[0]} list`),
      s.hidden && h('p', { class: 'hiddennote' }, icon('eyeoff', 16), 'This section is hidden on the website.'),
      ...drawFields(type?.fields || [], view.page, base), h('details', { class: 'advanced', open: view.spacing, ontoggle: (e) => { view.spacing = e.target.open; } }, h('summary', {}, 'Spacing and animation'), drawFields(sectionDesign(s.type), view.page, base)), h('details', { class: 'advanced', open: view.looks, ontoggle: (e) => { view.looks = e.target.open; } }, h('summary', {}, 'Style of this section'), sectionLook(view.page, `${base}.@section`)), h('details', { class: 'advanced' }, h('summary', {}, 'More'), drawFields([ANCHOR], view.page, base), h('button', { type: 'button', class: 'plain small', onclick: () => { try { localStorage.setItem('risin-section', JSON.stringify(s)); toast('Copied. On any page, choose Add a section, then Paste.'); } catch { toast('This browser does not allow copying.', { bad: true }); } } }, 'Copy to another page'))];
  }
  if (f.kind === 'list') {
    const l = LISTS[f.key]; const file = `content/${f.key}.json`;
    const written = ['news', 'cases'].includes(f.key);
    body = [title(l.name, l.note), written && h('button', { type: 'button', class: 'main write', onclick: () => newStory(f.key) }, icon('pencil', 16), `Write ${/^[aeiou]/.test(l.item) ? 'an' : 'a'} ${l.item}`),
      list({ ...l, label: '', ...(written ? { make: null } : {}) }, file, 'items', state.work[file]?.items || [], written ? { onOpen: (i) => openStory(i, f.key) } : {}),
      f.key === 'news' && h('button', { type: 'button', class: 'add', onclick: () => { edit(file, () => { state.work[file].items.unshift({ ...l.make(), title: 'LinkedIn article', link: 'https://www.linkedin.com/' }); }); openStory(0, 'news'); } }, icon('plus', 15), 'Add a link to an article elsewhere, such as LinkedIn')];
  }
  if (f.kind === 'story') {
    const file = storyFile(f), l = LISTS[f.list || 'news'], x = state.work[file]?.items?.[f.index];
    if (!x) return openList(f.list || 'news');
    const show = () => edit(file, () => { const y = state.work[file].items[f.index]; delete y.hidden; delete y.held; });
    body = [back(l.name, () => openList(f.list || 'news')), title(l.item[0].toUpperCase() + l.item.slice(1), x.source && `Brought in from ${x.source.name}. You can change it here; later changes there are not copied.`),
      x.hidden && h('div', { class: 'hiddennote' }, icon('eyeoff', 16), h('span', {}, x.held ? `Held back because it mentions ${x.held}. Visitors cannot see it.` : 'Hidden on the website.'), h('button', { type: 'button', class: 'plain small', onclick: show }, 'Show on the website')),
      ...drawFields(l.fields, file, `items.${f.index}`)];
  }
  if (f.kind === 'partners') {
    const groups = state.work['content/partners.json'].groups;
    const g = groups.findIndex((x) => x.key === f.group);
    body = g < 0
      ? [title('Partners', 'Each group can be shown on any page with a “Partner logos” section.'), ...groups.map((x) => h('button', { type: 'button', class: 'big', onclick: () => go({ kind: 'partners', group: x.key }, { page: groupPage(x.key) }) }, h('span', {}, x.title), h('small', {}, `${x.items.length} logos`)))]
      : [back('Partners', openPartners), title(groups[g].title), list({ ...PARTNERS, item: 'partner', title: (x) => x.name, label: '' }, 'content/partners.json', `groups.${g}.items`, groups[g].items)];
  }
  if (f.kind === 'settings') { const s = SETTINGS[f.key]; body = [title(s.name, s.note), ...drawFields(s.fields, 'content/settings.json', ''), f.key === 'sources' && sourcesPanel(), s.reset && state.work['content/settings.json'].design && h('button', { type: 'button', class: 'plain small', onclick: () => { edit('content/settings.json', () => { delete state.work['content/settings.json'].design; }); toast('Back to the original design. Use Undo to return.'); } }, 'Back to the original design')]; }
  ui.form.replaceChildren(...body.flat(9).filter(Boolean));
  showStyleButtons(ui.form); markChosen();
  ui.form.scrollTop = scroll;
  if (keep) ui.form.querySelector(`[data-file="${keep[0]}"][data-path="${keep[1]}"]`)?.focus({ preventScroll: true });
}

/** Brings in new posts and shows them here. Returns what happened. */
async function bringIn() {
  await saveNow();
  const r = await api('POST', 'import');
  state.imports = r;
  if (!r.commit) return r;
  // Someone may have started typing while this ran.
  await saveNow();
  const open = view.form.kind === 'story' ? state.work[storyFile()]?.items?.[view.form.index]?.slug : null;
  await load();
  if (open) view.form.index = state.work[storyFile()].items.findIndex((x) => x.slug === open);
  // New pictures are not on the website until it is rebuilt, so the editor fetches them itself.
  state.media.forEach((m) => /^\/media\/uploads\//.test(m.path) && recent.add(m.path));
  drawNav(); drawForm(); drawPreview(false); status();
  return r;
}
const brought = (r) => [r.added && `${r.added} new ${r.added === 1 ? 'article' : 'articles'} added. The website shows ${r.added === 1 ? 'it' : 'them'} in about a minute`, r.held && `${r.held} held back for you to look at under Articles`].filter(Boolean).join('. ');

/** Linked sources that are published and switched on, but not read within the last hour. */
const waiting = () => {
  const on = (state.live['content/settings.json']?.data.sources || []).filter((s) => s.url && !s.hidden);
  const last = state.imports;
  return on.length > 0 && (!last || Date.now() - new Date(last.at) > 3_600_000 || on.some((s) => !last.sources.some((x) => x.url === s.url)));
};
/** Previews have no hourly run, so opening the editor looks for new posts too. */
async function lookQuietly() {
  if (!waiting()) return null;
  try { const r = await bringIn(); if (r.commit) toast(`${brought(r)}.`); else if (view.form.key === 'sources') drawForm(); return r; } catch (e) { console.error(e); return null; }
}

/** Tests addresses, shows when posts were last brought in, and looks for new ones on request. */
function sourcesPanel() {
  const settings = 'content/settings.json';
  const sources = (state.work[settings].sources || []).filter((s) => s.url);
  const ready = JSON.stringify(state.live[settings]?.data.sources || []) === JSON.stringify(state.work[settings].sources || []);
  const last = state.imports;
  const when = (at) => new Date(at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const rows = sources.map((s) => {
    const seen = last?.sources?.find((x) => x.url === s.url);
    const out = h('p', { class: `help${seen?.problem ? ' error' : ''}`, role: 'status' }, s.hidden ? 'Switched off. Press “Switch on”, then publish.' : seen ? seen.problem || `Working. Last checked ${when(last.at)}.` : 'Not checked yet');
    const test = h('button', { type: 'button', class: 'plain small', onclick: async () => {
      test.disabled = true; out.classList.remove('error'); out.textContent = 'Looking…';
      try { const r = await api('POST', 'source', { url: s.url }); out.textContent = `Found “${r.title}” with ${r.count} ${r.count === 1 ? 'post' : 'posts'}${r.latest[0] ? `. Newest: “${r.latest[0].title}”` : ''}.`; } catch (e) { out.textContent = e.message; out.classList.add('error'); }
      test.disabled = false;
    } }, 'Test');
    const on = s.hidden && h('button', { type: 'button', class: 'plain small', onclick: () => edit(settings, () => { delete s.hidden; }) }, 'Switch on');
    return h('div', { class: 'version' }, h('div', {}, h('strong', {}, s.name || s.url), out), on || test);
  });
  if (!rows.length) return null;
  const now = h('button', { type: 'button', class: 'main', disabled: !ready, onclick: async () => {
    now.disabled = true; now.textContent = 'Looking for new posts…';
    try {
      const r = await bringIn();
      if (!r.commit) drawForm();
      const bad = r.sources.filter((x) => x.problem), text = brought(r);
      toast(text ? `${text}.` : bad.length ? bad[0].problem : 'No new posts.', { bad: !text && !!bad.length, stay: !!text });
    } catch (e) { toast(e.message, { bad: true }); now.disabled = false; now.textContent = 'Look for new posts now'; }
  } }, 'Look for new posts now');
  return h('div', { class: 'stack' }, h('h2', {}, 'Status'), h('div', { class: 'versions' }, rows), h('div', {}, now),
    h('p', { class: 'help' }, !ready ? 'Publish your changes first. Then new posts can come in.' : state.production ? 'The website also looks by itself every hour.' : 'On this preview copy, new posts come in when you open the editor, publish a new source or press the button. The live website looks by itself every hour.'));
}

const groupPage = (key) => (pages().find(({ page }) => page.sections?.some((s) => s.type === 'logos' && s.group === key && !s.hidden))?.file) || view.page;

function pageForm() {
  const file = view.page, page = state.work[file];
  const change = (fn) => edit(file, () => { page.sections ||= []; fn(state.work[file].sections); });
  const move = (a, b) => { if (b >= 0 && b < page.sections.length && a !== b) change((s) => s.splice(b, 0, s.splice(a, 1)[0])); };
  const rows = (page.sections || []).map((s, i) => {
    const label = plain(s.heading) || SECTIONS[s.type]?.name || s.type;
    const row = h('div', { class: `row${s.hidden ? ' off' : ''}`, onmouseenter: () => glow(i), onmouseleave: () => glow(-1) }, h('div', { class: 'rowhead' }, h('span', { class: 'grip', title: 'Drag to move' }, icon('drag', 16)),
      h('button', { type: 'button', class: 'rowname', onclick: () => openSection(i) }, label, h('small', {}, SECTIONS[s.type]?.name)),
      h('span', { class: 'acts' }, iconButton('up', `Move ${label} up`, () => move(i, i - 1), { disabled: !i, size: 15 }), iconButton('down', `Move ${label} down`, () => move(i, i + 1), { disabled: i === page.sections.length - 1, size: 15 }),
      iconButton(s.hidden ? 'eyeoff' : 'eye', s.hidden ? `Show ${label}` : `Hide ${label}`, () => change((l) => { if (l[i].hidden) delete l[i].hidden; else l[i].hidden = true; }), { size: 15 }),
      iconButton('copy', `Copy ${label}`, () => change((l) => { const c = clone(l[i]); delete c.anchor; l.splice(i + 1, 0, c); }), { size: 15 }),
      iconButton('trash', `Delete ${label}`, () => { change((l) => l.splice(i, 1)); toast(`Deleted “${label}”. Use Undo to bring it back.`); }, { size: 15 }))));
    drag(row, i, move);
    return row;
  });
  return [h('div', { class: 'title' }, h('h1', {}, page.navTitle), h('p', { class: 'help' }, 'Click any text in the preview to edit it, or pick a section here.')),
    h('div', { class: 'field k-list' }, h('span', { class: 'label' }, 'Sections'), h('div', { class: 'rows' }, rows), h('button', { type: 'button', class: 'add', onclick: () => addSection(page.sections?.length || 0) }, icon('plus', 15), 'Add a section')),
    h('details', { class: 'advanced', open: view.form.settings }, h('summary', {}, 'Page settings'), ...drawFields(PAGE, file, ''),
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Web address'), h('div', { class: 'addr' }, h('code', {}, address(page)), page.slug && h('button', { type: 'button', class: 'plain small', onclick: () => renamePage(file) }, 'Change'))),
      h('div', { class: 'pair' }, h('button', { type: 'button', class: 'plain small', onclick: () => newPage(file) }, 'Copy this page'), page.slug && h('button', { type: 'button', class: 'danger small', onclick: () => deletePage(file) }, 'Delete this page')))];
}

function addSection(at) {
  const put = (made) => { el.close(); edit(view.page, () => { (state.work[view.page].sections ||= []).splice(at, 0, made); }); openSection(at); };
  const choice = (name, about, make) => h('button', { type: 'button', onclick: () => put(make()) }, h('strong', {}, name), h('span', {}, about));
  let copied = null;
  try { copied = JSON.parse(localStorage.getItem('risin-section')); } catch { /* nothing copied */ }
  const el = dialog({ title: 'Add a section', wide: true, body: h('div', { class: 'stack' },
    copied && SECTIONS[copied.type] && h('div', { class: 'gallery' }, choice('Paste the copied section', plain(copied.heading) || SECTIONS[copied.type].name, () => { const c = clone(copied); delete c.anchor; return c; })),
    h('h3', {}, 'Build your own'), h('div', { class: 'gallery' }, LAYOUTS.map(([name, about, make]) => choice(name, about, make))),
    h('h3', {}, 'Ready-made'), h('div', { class: 'gallery' }, Object.entries(SECTIONS).filter(([, s]) => !s.free).map(([type, s]) => choice(s.name, s.about, () => ({ type, ...s.make() }))))) });
}

// ------------------------------------------------------------------- pages

const validSlug = (raw) => raw.split('/').map(slugify).filter(Boolean).slice(0, 3).join('/');
const taken = (slug, except) => pages().some(({ file, page }) => file !== except && page.slug === slug) || ['admin', 'api', 'assets', 'media', 'forms'].includes(slug.split('/')[0]) || /^news\/./.test(slug);

function newPage(from) {
  const source = typeof from === 'string' ? state.work[from] : null;
  const name = h('input', { value: source ? `${source.navTitle} copy` : '', required: true });
  const slug = h('input', { value: '' });
  const error = h('p', { class: 'error', role: 'alert' });
  let own = false;
  const sync = () => { if (!own) slug.value = slugify(name.value); };
  name.addEventListener('input', sync); slug.addEventListener('input', () => { own = true; }); sync();
  const make = (el) => {
    const s = validSlug(slug.value);
    if (!name.value.trim() || !s) { error.textContent = 'Give the page a name.'; return; }
    if (taken(s)) { error.textContent = 'That address is already in use. Try another.'; return; }
    const file = `content/pages/${s.replace(/\//g, '--')}.json`;
    const title = name.value.trim();
    const page = source ? { ...clone(source), slug: s, navTitle: title } : { slug: s, navTitle: title, seo: { title: `${title} — Risin Ventures`, description: '', image: '' }, sections: [{ type: 'hero', ...SECTIONS.hero.make(), heading: title }, { type: 'split', ...SECTIONS.split.make() }, { type: 'cta', ...SECTIONS.cta.make() }] };
    edit(file, () => { state.work[file] = page; });
    el.close(); openPage(file);
    toast('Page created. Add it to the menu under Whole site, Menu.');
  };
  dialog({ title: source ? 'Copy page' : 'New page', body: h('div', { class: 'stack' }, h('label', {}, 'Name', name), h('label', {}, 'Web address', h('div', { class: 'prefix' }, h('span', {}, '/'), slug)), h('p', { class: 'help' }, 'To put a page under Programs, start the address with programs/'), error), actions: [{ label: 'Cancel', run: (d) => d.close() }, { label: 'Create page', main: true, run: make }] });
}

/** Changes every link to an address, everywhere on the site. */
function relink(from, to) {
  const touched = Object.keys(state.work).filter((p) => { const t = JSON.stringify(state.work[p]); return t.includes(`"${from}"`) || t.includes(`"${from}#`) || t.includes(`"${from}?`); });
  const swap = (v) => (typeof v === 'string' ? (v === from || v.startsWith(`${from}#`) || v.startsWith(`${from}?`) ? to + v.slice(from.length) : v) : Array.isArray(v) ? v.map(swap) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)])) : v);
  return { touched, run: () => touched.forEach((p) => { state.work[p] = swap(state.work[p]); }) };
}

function renamePage(file) {
  const page = state.work[file], old = address(page);
  const input = h('input', { value: page.slug }), error = h('p', { class: 'error', role: 'alert' });
  dialog({ title: 'Change the web address', body: h('div', { class: 'stack' }, h('label', {}, 'New address', h('div', { class: 'prefix' }, h('span', {}, '/'), input)), h('p', { class: 'help' }, 'Links on the site are updated for you, and the old address will lead to the new one.'), error), actions: [{ label: 'Cancel', run: (d) => d.close() }, { label: 'Change address', main: true, run: (el) => {
    const s = validSlug(input.value);
    if (!s || taken(s, file)) { error.textContent = 'Choose an address that is not in use.'; return; }
    const next = `content/pages/${s.replace(/\//g, '--')}.json`;
    const links = relink(old, `/${s}`);
    const settings = 'content/settings.json';
    edit([...new Set([file, next, settings, ...links.touched])], () => {
      links.run();
      const moved = { ...state.work[file], slug: s };
      delete state.work[file]; state.work[next] = moved;
      const list = (state.work[settings].redirects || []).filter((r) => r.from !== `/${s}` && r.from !== old);
      state.work[settings].redirects = [...list, { from: old, to: `/${s}` }];
    });
    el.close(); view.page = next; openPage(next);
  } }] });
}

async function deletePage(file) {
  const page = state.work[file];
  const used = relink(address(page), '').touched.filter((p) => p !== file);
  if (!(await ask(`Delete “${page.navTitle}”?`, used.length ? `These still link to it: ${used.map(fileName).join(', ')}. Change those links too. The page stays on the website until you publish.` : 'The page stays on the website until you publish.', 'Delete page', true))) return;
  edit(file, () => { delete state.work[file]; });
  openPage(pages()[0].file);
  toast('Page deleted. Use Undo to bring it back.');
}

// ----------------------------------------------------------------- preview

const WIDTH = { desktop: 1280, tablet: 820, phone: 390 };
function sizes() {
  if (!ui.stage) return;
  const room = ui.stage.clientWidth - (view.width === 'desktop' ? 0 : 32), tall = ui.stage.clientHeight;
  if (!room) return;
  const w = view.width === 'desktop' ? Math.max(1100, room) : WIDTH[view.width];
  const k = Math.min(1, room / w);
  Object.assign(ui.frame.style, { width: `${w}px`, height: `${tall / k}px`, transform: `scale(${k})`, left: `${(ui.stage.clientWidth - w * k) / 2}px` });
  ui.widths.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(Object.keys(WIDTH)[i] === view.width)));
}

const PREVIEW_CSS = `[data-edit]{cursor:pointer}[data-edit]:hover{outline:2px solid #8B68F6;outline-offset:3px;border-radius:2px}[data-hidden-section]{opacity:.35}[data-section]{scroll-margin-top:90px}[data-section].picked{box-shadow:inset 0 0 0 3px #8B68F6}`;
let drawn = '';
let moves = '';
/** What moves on this page, to replay it when a choice changes. */
const movement = () => JSON.stringify([state.work['content/settings.json']?.motion, (state.work[view.page]?.sections || []).map((s) => s.motion)]);
const loaderOn = () => state.work['content/settings.json']?.motion?.loader || '';
let lastLoader = '';
function play() { ui.frame.contentWindow?.playMotion?.(loaderOn() && view.form.key === 'motion'); }
function html() {
  const ctx = makeContext(state.work, { edit: true, media: mediaUrl });
  if (view.story) { const kind = view.form.list || 'news', x = ctx[kind].find((n) => n.slug === view.story) || ctx[kind][view.form.index]; if (x) return renderStory(x, ctx, kind); }
  return state.work[view.page] ? renderPage(state.work[view.page], ctx, view.page) : '';
}

function drawPreview(fresh) {
  if (!ui.frame) return;
  const page = state.work[view.page];
  ui.where.replaceChildren(h('span', {}, view.story ? `${storyBase()}/${view.story}` : page ? address(page) : ''));
  sizes();
  let text;
  try { text = html(); } catch (e) { console.error(e); return toast('This page cannot be drawn. Undo your last change.', { bad: true }); }
  const doc = ui.frame.contentDocument;
  if (fresh || !doc?.body?.dataset.ready) {
    drawn = text; moves = movement(); lastLoader = loaderOn();
    ui.frame.onload = () => ready();
    ui.frame.srcdoc = text;
    return;
  }
  if (text === drawn) { showStyleButtons(ui.form); return pick(); }
  drawn = text;
  const next = new DOMParser().parseFromString(text, 'text/html');
  const style = doc.getElementById('design'), fresher = next.getElementById('design')?.textContent || '';
  if (style && style.textContent !== fresher) style.textContent = fresher;
  const y = ui.frame.contentWindow.scrollY;
  const tabs = [...doc.querySelectorAll('[role="tab"][aria-selected="true"]')].map((t) => t.id);
  doc.body.replaceChildren(...[...next.body.childNodes].map((n) => doc.importNode(n, true)));
  ui.frame.contentWindow.refreshSite?.();
  tabs.forEach((id) => doc.getElementById(id)?.click());
  ui.frame.contentWindow.scrollTo({ top: y, behavior: 'instant' });
  tools?.refresh(); showStyleButtons(ui.form); markChosen();
  if (movement() !== moves) { const loader = loaderOn() !== lastLoader && loaderOn(); moves = movement(); lastLoader = loaderOn(); ui.frame.contentWindow.playMotion?.(!!loader); }
  pick(true);
}

// ------------------------------------------------ tools over the preview

let tools = null;
styling.page = () => view.page;
styling.find = (file, path) => ui.frame?.contentDocument?.querySelector(`[data-edit="${file}|${path}"]${path.endsWith('@section') ? `,[data-section="${path.split('.')[1]}"]` : ''}`) || null;
const markChosen = () => { const [file, path] = styling.key.split('|'); tools?.choose(file, path); };

const act = {
  work: () => state.work,
  name: (i) => SECTIONS[state.work[view.page]?.sections?.[i]?.type]?.name || 'Section',
  add: (i) => addSection(i),
  section(what, i) {
    const all = state.work[view.page].sections, label = plain(all[i].heading) || act.name(i);
    const to = { up: i - 1, down: i + 1 }[what];
    if (to !== undefined) { if (to < 0 || to >= all.length) return; edit(view.page, () => all.splice(to, 0, all.splice(i, 1)[0])); return openSection(to); }
    if (what === 'copy') { edit(view.page, () => { const c = clone(all[i]); delete c.anchor; all.splice(i + 1, 0, c); }); return openSection(i + 1); }
    if (what === 'hide') return edit(view.page, () => { if (all[i].hidden) delete all[i].hidden; else all[i].hidden = true; });
    if (what === 'trash') { edit(view.page, () => all.splice(i, 1)); openPage(view.page); toast(`Deleted “${label}”. Use Undo to bring it back.`); }
  },
  item(what, file, path, i) {
    const all = getAt(state.work[file], path);
    if (what === 'up' || what === 'down') return act.move(file, path, i, path, what === 'up' ? i - 1 : i + 2);
    if (what === 'copy') edit(file, () => all.splice(i + 1, 0, clone(all[i])));
    if (what === 'hide') { edit(file, () => { all[i].hidden = true; }); toast('Hidden on the website. Show it again with the eye in the list, or use Undo.'); }
    if (what === 'trash') { styling.key = ''; edit(file, () => all.splice(i, 1)); toast('Deleted. Use Undo to bring it back.'); }
  },
  move(file, from, i, to, at) {
    if (from === to && (at === i || at === i + 1)) return;
    styling.key = '';
    edit(file, () => {
      const target = getAt(state.work[file], to) || [];
      const [x] = getAt(state.work[file], from).splice(i, 1);
      target.splice(from === to && at > i ? at - 1 : at, 0, x);
    });
  },
};

function ready() {
  const doc = ui.frame.contentDocument;
  if (!doc?.body) return;
  doc.body.dataset.ready = '1';
  doc.head.append(Object.assign(doc.createElement('style'), { textContent: PREVIEW_CSS }));
  doc.addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); }, true);
  doc.addEventListener('click', (e) => {
    if (!e.isTrusted || e.target.closest('.rt,.rt-add')) return;
    const link = e.target.closest('a,button[type="submit"]');
    if (link) e.preventDefault();
    if (e.target.closest('[data-menu],summary,[data-filter],.pill,.round,[data-turn]')) return;
    const spot = e.target.closest('[data-edit]');
    if (spot) return follow(spot.dataset.edit);
    const section = e.target.closest('[data-section]');
    if (section && !e.target.closest('button')) openSection(+section.dataset.section);
  }, true);
  doc.addEventListener('keydown', keys);
  tools = canvas(doc, act);
  showStyleButtons(ui.form); markChosen();
  pick();
}

function pick(quiet) {
  const doc = ui.frame.contentDocument;
  doc?.querySelectorAll('.picked').forEach((x) => x.classList.remove('picked'));
  if (view.form.kind !== 'section' || view.screen !== 'main') return;
  const el = doc?.querySelector(`[data-section="${view.form.index}"]`);
  if (!el) return;
  el.classList.add('picked');
  if (!quiet) { const r = el.getBoundingClientRect(), tall = ui.frame.contentWindow.innerHeight; if (r.top > tall * 0.7 || r.bottom < tall * 0.3) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
}
function glow(i) { ui.frame.contentDocument?.querySelectorAll('[data-section]').forEach((x) => x.classList.toggle('picked', +x.dataset.section === i)); }

/** Opens the right form for a piece of text that was clicked in the preview. */
function follow(spot) {
  const [file, path] = spot.split('|');
  const parts = path.split('.');
  // A list of short lines, such as bullet points, shares one style.
  const lines = /^\d+$/.test(parts.at(-1));
  styling.key = styleKey(file, lines ? [...parts.slice(0, -1), '0'].join('.') : path); styling.one = false;
  for (let i = 1; i < parts.length; i++) if (/^\d+$/.test(parts[i])) unfold(file, parts.slice(0, i + 1).join('.'));
  if (file.startsWith('content/pages/')) go({ kind: 'section', index: +parts[1] }, { page: file });
  else if (file === 'content/news.json' || file === 'content/cases.json') {
    openStory(+parts[1], file.slice(8, -5));
    if (parts[2] === 'body') return openWriter(file, +parts[1]);
  }
  else if (file === 'content/partners.json') go({ kind: 'partners', group: state.work[file].groups[+parts[1]].key }, {});
  else if (file === 'content/settings.json') go({ kind: 'settings', key: { figures: 'figures', figuresNote: 'figures', design: 'design', motion: 'motion', header: 'menu', contact: 'contact', social: 'contact', menu: 'menu', menuButton: 'menu', footer: 'footer', forms: 'forms', logo: 'site' }[parts[0]] || 'site' }, {});
  else go({ kind: 'list', key: file.slice(8, -5) }, {});
  if (view.pane !== 'edit') pane('edit');
  requestAnimationFrame(() => {
    const box = ui.form.querySelector(`[data-file="${file}"][data-path="${path}"]`) || ui.form.querySelector(`[data-file="${file}"][data-row="${parts.slice(0, -1).join('.')}"]`);
    if (!box) return;
    box.scrollIntoView({ block: 'center' });
    box.focus({ preventScroll: true });
    box.classList.add('flash'); setTimeout(() => box.classList.remove('flash'), 900);
  });
}

// ----------------------------------------------------------- tools screens

const notes = () => checkContent(state.work, { media: mediaSet(), words: state.words });

function screen(key) {
  view.screen = key;
  ui.main.hidden = true; ui.full.hidden = false;
  if (view.pane !== 'edit') pane('edit');
  drawNav();
  ({ media: () => ui.full.replaceChildren(h('h1', {}, 'Pictures and files'), library()), checks: drawChecks, history: drawHistory, submitted: () => drawSubmitted(ui.full, { count: drawNav, building: waitForSite, published: async () => { await saveNow(); await load(); state.media.forEach((m) => /^\/media\/uploads\//.test(m.path) && recent.add(m.path)); drawNav(); drawForm(); drawPreview(false); status(); } }) })[key]();
}

function drawChecks() {
  const found = notes();
  const words = h('textarea', { rows: 5, value: state.words.join('\n'), 'aria-label': 'Words to avoid' });
  const card = (n) => h('button', { type: 'button', class: `note ${n.level}`, onclick: () => { ui.full.hidden = true; ui.main.hidden = false; view.screen = 'main'; if (n.path.startsWith('sections.')) follow(`${n.file}|${n.path}`); else if (n.file.startsWith('content/pages/')) { go({ kind: 'page', settings: true }, { page: n.file }); } else follow(`${n.file}|${n.path}`); } }, icon('warn', 17), h('span', {}, h('strong', {}, fileName(n.file)), n.message));
  ui.full.replaceChildren(h('h1', {}, 'Checks'),
    found.length ? h('div', { class: 'notes' }, found.map(card)) : h('p', { class: 'allgood' }, icon('check', 18), 'No missing pictures, dead links or words to avoid.'),
    h('h2', {}, 'Words to avoid'), h('p', { class: 'help' }, 'One per line. The editor warns you when any of these appear on the site. This list is private and never published.'), words,
    h('div', {}, h('button', { type: 'button', class: 'main', onclick: async () => { const r = await api('PUT', 'words', { list: words.value.split('\n') }); state.words = r.list; drawNav(); drawChecks(); toast('Saved.'); } }, 'Save list')));
}

async function drawHistory() {
  ui.full.replaceChildren(h('h1', {}, 'Earlier versions'), h('p', { class: 'help' }, 'Bring back the content of an earlier version as a draft. Nothing changes on the website until you publish.'), h('p', {}, 'Loading…'));
  try {
    const { versions } = await api('GET', 'history');
    ui.full.lastChild.replaceWith(h('div', { class: 'versions' }, versions.map((v, i) => h('div', { class: 'version' }, h('div', {}, h('strong', {}, v.title), h('small', {}, `${new Date(v.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}, ${v.by}`)), i === 0 ? h('span', { class: 'help' }, 'Latest') : h('button', { type: 'button', class: 'plain small', onclick: () => restore(v) }, 'Bring back')))));
  } catch (e) { ui.full.lastChild.textContent = e.message; }
}

async function restore(v) {
  if (!(await ask('Bring back this version?', `Your draft will be replaced with “${v.title}”. You can undo this.`, 'Bring back'))) return;
  try {
    const { files } = await api('GET', `version?commit=${v.commit}`);
    const all = [...new Set([...Object.keys(files), ...Object.keys(state.work)])];
    edit(all, () => { all.forEach((p) => { if (files[p]) state.work[p] = clone(files[p]); else delete state.work[p]; }); });
    if (!state.work[view.page]) view.page = pages()[0].file;
    openPage(view.page);
    toast('That version is now your draft. Look it over, then publish.');
  } catch (e) { toast(e.message, { bad: true }); }
}

// ----------------------------------------------------------------- publish

function differences(a, b, path = '', out = []) {
  if (JSON.stringify(a) === JSON.stringify(b)) return out;
  const both = a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b);
  if (both && !(Array.isArray(a) && a.length !== b.length)) new Set([...Object.keys(a), ...Object.keys(b)]).forEach((k) => differences(a[k], b[k], path ? `${path}.${k}` : k, out));
  else if (both) out.push({ path, text: `${path.split('.').pop() === 'sections' ? 'Sections' : 'Items'}: ${a.length} before, ${b.length} now` });
  else out.push({ path, from: a, to: b });
  return out;
}
const short = (v) => (v === undefined || v === '' ? 'empty' : typeof v === 'string' ? `“${plain(v).slice(0, 90)}${plain(v).length > 90 ? '…' : ''}”` : typeof v === 'boolean' ? (v ? 'on' : 'off') : typeof v === 'object' ? 'changed' : String(v));

async function publishDialog() {
  try {
    if (await catchUp()) {
      if (!state.work[view.page]) view.page = pages()[0].file;
      drawNav(); drawForm(); drawPreview(false); status();
    }
  } catch (e) { return toast(e.message, { bad: true }); }
  if (!changedFiles().length && !changedMedia().length) return toast('Everything you changed is already on the website.');
  const files = changedFiles(), media = changedMedia(), found = notes().filter((n) => n.level === 'error');
  const note = h('input', { placeholder: 'What changed? (optional)', 'aria-label': 'What changed', maxlength: 120 });
  const rows = files.map((p) => {
    const before = state.live[p]?.data, after = state.work[p];
    const diff = before && after ? differences(before, after) : [];
    return h('details', { class: 'change' }, h('summary', {}, h('strong', {}, fileName(p)), h('span', {}, !before ? 'New page' : !after ? 'Deleted' : `${diff.length} ${diff.length === 1 ? 'change' : 'changes'}`)),
      h('ul', {}, diff.slice(0, 12).map((d) => h('li', {}, d.text || `${short(d.from)} → ${short(d.to)}`)), diff.length > 12 && h('li', {}, `and ${diff.length - 12} more`)),
      h('button', { type: 'button', class: 'plain small', onclick: async () => { if (await ask('Undo these changes?', `“${fileName(p)}” will go back to what is on the website now.`, 'Undo changes', true)) { el.close(); edit(p, () => { if (before) state.work[p] = clone(before); else delete state.work[p]; }); if (!state.work[view.page]) openPage(pages()[0].file); } } }, 'Undo these changes'));
  });
  if (media.length) rows.push(h('details', { class: 'change' }, h('summary', {}, h('strong', {}, 'Pictures and files'), h('span', {}, `${media.length}`)), h('ul', {}, media.map(([p, m]) => h('li', {}, `${m.remove ? 'Delete' : 'Add'} ${p.split('/').pop()}`)))));
  const el = dialog({ title: state.production ? 'Publish to the website' : 'Publish to the preview copy', body: h('div', { class: 'stack' },
    found.length ? h('p', { class: 'hiddennote' }, icon('warn', 16), `${found.length} ${found.length === 1 ? 'problem was' : 'problems were'} found. See Checks before you publish.`) : null,
    h('div', { class: 'changes' }, rows), note, h('p', { class: 'help' }, 'Everything here goes out together as one update, usually live in about a minute.')),
    actions: [{ label: 'Keep editing', run: (d) => d.close() }, { label: 'Publish now', main: true, run: (d) => send(d, note.value) }] });
}

/** Waits until the website shows a commit. Returns false when the window was closed or it takes too long. */
async function waitForSite(el, commit) {
  const began = Date.now();
  while (el.open && Date.now() - began < 6 * 60000) {
    await new Promise((r) => setTimeout(r, 4000));
    const live = await fetch('/build.json', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({}));
    if (live.commit === commit) return true;
  }
  return false;
}

async function send(el, note, prefer = '') {
  const body = el.querySelector('.dbody'), foot = el.querySelector('.dfoot');
  const step = (title, text) => body.replaceChildren(h('div', { class: 'progress' }, h('span', { class: 'spin' }), h('strong', {}, title), h('p', { class: 'help' }, text)));
  foot.hidden = true;
  step('Sending your changes…', 'Please keep this window open.');
  try {
    await saveNow();
    const sent = Object.fromEntries(changedFiles().map((p) => [p, true]));
    Object.entries(state.draftMedia).forEach(([p, m]) => { if (!m.remove) recent.add(p); });
    let { commit } = await api('POST', 'publish', { note, prefer });
    await load(); // everything published is now the live version
    if (waiting()) { step('Bringing in posts…', 'Reading the sources you linked.'); commit = (await lookQuietly())?.commit || commit; }
    drawNav(); drawForm(); drawPreview(false); status();
    step('Building the website…', `${Object.keys(sent).length ? 'Your changes were sent. ' : ''}You can close this window; the site updates by itself.`);
    if (await waitForSite(el, commit)) return body.replaceChildren(h('div', { class: 'progress' }, h('span', { class: 'tick' }, icon('check', 26)), h('strong', {}, 'Your changes are live.'), h('a', { class: 'main', href: state.work[view.page] ? address(state.work[view.page]) : '/', target: '_blank', rel: 'noopener' }, 'View the page')));
    if (el.open) step('Still building', 'This is taking longer than usual. If the site has not changed in a few minutes, check Deploys in Netlify, or the server log.');
  } catch (e) {
    foot.hidden = false;
    const both = e.data?.clashes;
    const place = (c) => `${fileName(c.file)}${c.path ? `, ${c.path.split('.').pop().replace(/^@/, '')}` : ''}`;
    body.replaceChildren(h('div', { class: 'stack' }, h('p', { class: 'error' }, e.message),
      both && h('ul', { class: 'changes' }, both.slice(0, 12).map((c) => h('li', {}, h('strong', {}, place(c)), h('br'), `On the website: ${short(c.site)}`, h('br'), `Yours: ${short(c.mine)}`)), both.length > 12 && h('li', {}, `and ${both.length - 12} more`)),
      both && h('p', { class: 'help' }, 'Choose which to keep in these places. Everything else you changed is published either way, and nothing else on the website is replaced.')));
    foot.replaceChildren(h('button', { type: 'button', class: 'plain', onclick: () => el.close() }, 'Close'), ...(both ? [h('button', { type: 'button', class: 'plain', onclick: () => send(el, note, 'mine') }, 'Use mine'), h('button', { type: 'button', class: 'main', onclick: () => send(el, note, 'site') }, 'Keep the website’s')] : [h('button', { type: 'button', class: 'main', onclick: () => send(el, note) }, 'Try again')]));
  }
}

// -------------------------------------------------------------- everything

let soon;
onChange((what) => {
  if (!ui.nav) return;
  status();
  if (what === 'typing') { clearTimeout(soon); soon = setTimeout(() => { if (view.form.kind === 'story') view.story = storySlug(view.form); drawPreview(false); drawNav(); }, 140); }
  if (what === 'structure') { if (!state.work[view.page]) view.page = pages()[0].file; drawForm(); drawNav(); drawPreview(false); }
  if (what === 'media') drawNav();
});
document.addEventListener('redraw', drawForm);

function keys(e) {
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k === 's') { e.preventDefault(); save(); }
  if (document.querySelector('dialog[open]')) return;
  if (k === 'z') { e.preventDefault(); document.activeElement?.blur?.(); if (e.shiftKey) redo(); else undo(); }
  if (k === 'y') { e.preventDefault(); redo(); }
}
document.addEventListener('keydown', keys);
window.addEventListener('beforeunload', (e) => { if (unsaved()) { save(); e.preventDefault(); } });
start();
