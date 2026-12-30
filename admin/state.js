// Content, drafts, undo and saving.
import { clone, getAt, setAt, toast } from './dom.js';

export const state = {
  submitted: 0, user: null, weak: false, branch: '', production: true,
  commit: '', live: {}, work: {}, revs: {}, drafted: new Set(), media: [], draftMedia: {}, words: [], imports: null,
  saving: 'saved', undo: [], redo: [],
};
const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const emit = (what) => listeners.forEach((fn) => fn(what));

export async function api(method, path, body, raw) {
  const res = await fetch(`/api/${path}`, { method, headers: { 'X-Editor': '1', ...(raw || !body ? {} : { 'Content-Type': 'application/json' }) }, body: raw || (body && JSON.stringify(body)), credentials: 'same-origin' });
  const data = await res.json().catch(() => ({ error: 'The server gave an unexpected answer.' }));
  if (res.ok) return data;
  if (res.status === 401 && path !== 'login') emit('signin');
  throw Object.assign(new Error(data.error || 'Something went wrong.'), { status: res.status, data });
}

export async function load(d) {
  d ||= await api('GET', 'content');
  state.commit = d.commit;
  state.live = d.files;
  state.words = d.words;
  state.imports = d.imports || null;
  state.submitted = d.submitted || 0;
  state.media = d.media;
  state.draftMedia = d.draft.media || {};
  state.work = {}; state.revs = {}; state.drafted = new Set(); state.bases = {}; state.undo = []; state.redo = [];
  for (const [p, f] of Object.entries(d.files)) state.work[p] = clone(f.data);
  for (const [p, f] of Object.entries(d.draft.files || {})) {
    state.revs[p] = f.rev;
    state.drafted.add(p);
    if (f.data === null) delete state.work[p]; else state.work[p] = clone(f.data);
    // Remember which published version this draft started from.
    state.bases[p] = f.base;
  }
  state.saving = 'saved';
}
state.bases = {};

/** Takes in what others published since this window was opened. The server has already put the draft on top of it. */
export async function catchUp() {
  await saveNow();
  const d = await api('GET', 'content');
  if (d.commit === state.commit) return false;
  await load(d);
  return true;
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export const isChanged = (p) => !same(state.work[p], state.live[p]?.data);
export const changedFiles = () => [...new Set([...Object.keys(state.work), ...Object.keys(state.live)])].filter(isChanged).sort();
export const changedMedia = () => Object.entries(state.draftMedia);

const dirty = new Set();
let timer, busy = false;
export const unsaved = () => dirty.size > 0 || busy;

function touch(files) {
  files.forEach((p) => dirty.add(p));
  state.saving = 'waiting';
  clearTimeout(timer);
  timer = setTimeout(save, 900);
}

export async function save() {
  clearTimeout(timer);
  if (busy) { timer = setTimeout(save, 400); return; }
  if (!dirty.size) return;
  const files = [...dirty];
  dirty.clear();
  busy = true; state.saving = 'saving'; emit('status');
  try {
    const changes = files.filter((p) => isChanged(p) || state.drafted.has(p)).map((p) => (isChanged(p)
      ? { path: p, data: state.work[p] ?? null, base: state.drafted.has(p) ? state.bases[p] : state.live[p]?.sha || null, rev: state.revs[p] || 0 }
      : { path: p, discard: true, rev: state.revs[p] || 0 }));
    if (changes.length) {
      const { revs } = await api('PUT', 'draft', { changes });
      for (const c of changes) {
        state.revs[c.path] = revs[c.path];
        if (c.discard) { state.drafted.delete(c.path); delete state.bases[c.path]; } else { state.drafted.add(c.path); state.bases[c.path] = c.base; }
      }
    }
    state.saving = dirty.size ? 'waiting' : 'saved';
  } catch (e) {
    files.forEach((p) => dirty.add(p));
    state.saving = 'failed';
    if (e.status === 409) toast(e.message, { bad: true, stay: true, action: 'Reload', run: () => { dirty.clear(); location.reload(); } });
    else if (e.status !== 401) { toast(`Not saved yet: ${e.message}`, { bad: true, action: 'Try again', run: save }); }
  }
  busy = false;
  emit('status');
}

export async function saveNow() {
  while (unsaved()) {
    await save();
    if (state.saving === 'failed') throw new Error('Your latest changes could not be saved, so nothing was published.');
    if (busy) await new Promise((r) => setTimeout(r, 150));
  }
}

let lastEdit = { key: '', at: 0 };
/** Every change goes through here, so undo always works. key groups quick typing in one box. */
export function edit(files, change, key = '') {
  const list = [].concat(files);
  const now = Date.now();
  const join = key && key === lastEdit.key && now - lastEdit.at < 1200 && state.undo.length;
  if (!join) {
    state.undo.push(list.map((p) => [p, clone(state.work[p])]));
    if (state.undo.length > 150) state.undo.shift();
  }
  state.redo = [];
  lastEdit = { key, at: now };
  change();
  touch(list);
  emit(key ? 'typing' : 'structure');
}
export const setValue = (file, path, value) => edit(file, () => setAt(state.work[file], path, value), `${file}|${path}`);

function step(from, to) {
  const entry = from.pop();
  if (!entry) return;
  to.push(entry.map(([p]) => [p, clone(state.work[p])]));
  for (const [p, v] of entry) if (v === undefined) delete state.work[p]; else state.work[p] = v;
  lastEdit = { key: '', at: 0 };
  touch(entry.map(([p]) => p));
  emit('structure');
}
export const undo = () => step(state.undo, state.redo);
export const redo = () => step(state.redo, state.undo);

export const mediaSet = () => {
  const s = new Set(state.media.map((m) => m.path));
  for (const [p, m] of Object.entries(state.draftMedia)) if (m.remove) s.delete(p); else s.add(p);
  return s;
};
/** Pictures that are not on the live site yet are fetched through the editor. */
export const recent = new Set();
export const mediaUrl = (p) => (p && p.startsWith('/media/') && (state.draftMedia[p] || recent.has(p)) ? `/api/media?path=${encodeURIComponent(p)}` : p);

export const pages = () => Object.entries(state.work).filter(([p]) => p.startsWith('content/pages/')).map(([file, page]) => ({ file, page }))
  .sort((a, b) => (a.page.slug || '').localeCompare(b.page.slug || ''));
export const address = (page) => (page.slug ? `/${page.slug}` : '/');
export const fileName = (p) => {
  if (p.startsWith('content/pages/')) return (state.work[p] || state.live[p]?.data)?.navTitle || p.slice(14, -5);
  return { settings: 'Site settings', ventures: 'Ventures', team: 'Team', testimonials: 'Quotes', events: 'Events', jobs: 'Careers', news: 'Articles', cases: 'Case studies', partners: 'Partners' }[p.slice(8, -5)] || p;
};
export { getAt };
