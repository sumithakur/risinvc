// Applications sent in through the “Build with us” page. Private: only people who can sign in here see them.
import { h, icon, toast, dialog, ask } from './dom.js';
import { state, api } from './state.js';

const when = (at) => new Date(at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const size = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`);
const about = (x) => [x.role, x.name !== x.company && x.company, when(x.at)].filter(Boolean).join(' · ');
const TABS = [['new', 'New'], ['read', 'Read'], ['archived', 'Archived']];
let tab = 'new';

/** go.count redraws the menu. */
export async function drawApplications(place, go) {
  const list = h('div', {}, h('p', {}, 'Loading…'));
  place.replaceChildren(h('h1', {}, 'Applications'), h('p', { class: 'help' }, `Sent in through the “Build with us” page${state.production ? '' : ' of this preview copy'}. Only people who can sign in here see them.`), list);
  let items;
  try { ({ items } = await api('GET', 'applications')); } catch (e) { list.replaceChildren(h('p', { class: 'error' }, e.message)); return; }

  const move = async (x, to) => { await api('POST', 'application', { id: x.id, to }); x.state = to; draw(); };
  const tried = (run) => async () => { try { await run(); } catch (e) { toast(e.message, { bad: true }); } };
  const draw = () => {
    state.applied = items.filter((x) => x.state === 'new').length; go.count();
    const shown = items.filter((x) => x.state === tab);
    list.replaceChildren(
      h('div', { class: 'apptop' }, h('div', { class: 'seg', role: 'group', 'aria-label': 'Which applications' }, TABS.map(([key, label]) => h('button', { type: 'button', 'aria-pressed': String(key === tab), onclick: () => { tab = key; draw(); } }, `${label} (${items.filter((x) => x.state === key).length})`))),
        items.length > 0 && h('button', { type: 'button', class: 'plain small', onclick: () => sheet(items) }, 'Download all as a spreadsheet')),
      shown.length ? h('div', { class: 'versions' }, shown.map(row)) : h('p', { class: 'allgood' }, icon('check', 18), { new: 'No new applications.', read: 'Nothing here yet.', archived: 'Nothing is archived.' }[tab]));
  };
  const row = (x) => h('div', { class: 'version sent' }, h('div', {}, h('strong', {}, x.name), h('small', {}, about(x)), h('small', {}, x.email)),
    h('div', { class: 'acts2' }, x.state === 'archived'
      ? [h('button', { type: 'button', class: 'plain small', onclick: tried(() => move(x, 'read')) }, 'Bring back'), h('button', { type: 'button', class: 'danger small', onclick: () => erase(x) }, 'Delete')]
      : h('button', { type: 'button', class: 'plain small', onclick: tried(() => move(x, 'archived')) }, 'Archive'),
    h('button', { type: 'button', class: 'main', onclick: () => open(x) }, 'Open')));
  const erase = async (x) => {
    if (!(await ask('Delete for good?', `The application from ${x.name}, with its files, cannot be brought back after this.`, 'Delete', true))) return;
    await tried(async () => { await api('DELETE', `application?id=${x.id}`); items = items.filter((y) => y !== x); draw(); })();
  };
  const open = (x) => {
    const web = (v) => (/^https?:\/\/\S+$/i.test(v) ? h('a', { href: v, target: '_blank', rel: 'noopener noreferrer nofollow' }, v) : v);
    dialog({ title: x.name, wide: true, body: h('div', { class: 'stack' }, h('p', { class: 'help' }, about(x)),
      h('dl', { class: 'answers' }, x.answers.map((a) => [h('dt', {}, a.label), h('dd', {}, web(a.value))]),
        x.files.map((f, n) => [h('dt', {}, f.label), h('dd', {}, h('a', { href: `/api/application-file?id=${x.id}&n=${n}`, download: f.name }, `${f.name} (${size(f.size)})`))])),
      x.files.length > 0 && h('p', { class: 'help' }, 'Files come from strangers and are not checked for viruses. Open them with care.')),
    actions: [x.state !== 'archived' && { label: 'Archive', run: (d) => { d.close(); tried(() => move(x, 'archived'))(); } }, { label: 'Close', run: (d) => d.close() }, { label: 'Reply by email', main: true, run: () => { location.href = `mailto:${encodeURIComponent(x.email)}?subject=${encodeURIComponent(`Your application to ${state.work['content/settings.json']?.siteName || 'us'}`)}&body=${encodeURIComponent(`Hello ${x.name},\n\n`)}`; } }].filter(Boolean) });
    if (x.state === 'new') tried(() => move(x, 'read'))();
  };
  draw();
}

/** One row for each application, one column for each question that was ever asked. */
function sheet(items) {
  const questions = [...new Set(items.flatMap((x) => x.answers.map((a) => a.label)))];
  // A leading = + - or @ would be run as a formula by spreadsheet programs.
  const cell = (v) => `"${String(v ?? '').replace(/^(\s*[=+\-@])/, "'$1").replace(/"/g, '""')}"`;
  const rows = [['Received', 'Type', 'List', ...questions, 'Files'], ...items.map((x) => [x.at.slice(0, 16).replace('T', ' '), x.role, TABS.find(([k]) => k === x.state)[1], ...questions.map((q) => x.answers.find((a) => a.label === q)?.value), x.files.map((f) => f.name).join(', ')])];
  const url = URL.createObjectURL(new Blob([`\ufeff${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv' }));
  h('a', { href: url, download: `applications-${new Date().toISOString().slice(0, 10)}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
