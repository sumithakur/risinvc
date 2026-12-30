// Applications sent in by founders. They hold personal details, so they stay in the private store and never reach the repository.
import { count, fail, isEmail, newId, oneLine, remember, sha, tidy } from './limits.mjs';

const PLACES = { new: 'app/new/', read: 'app/read/', archived: 'app/old/' };
const FILES = 'app/file/';
const ID = /^[a-z0-9]{6,12}-[a-f0-9]{16}$/;
const EACH = 5, ALL = 60, WAITING = 500, TOTAL = 4_000_000;

const checkId = (id) => { if (!ID.test(id || '')) throw fail(400, 'Unknown application.'); return id; };
const fileName = (v) => `${oneLine(v, 200).replace(/\.pdf$/i, '').replace(/[^\w .-]+/g, '-').replace(/^[. -]+/, '').slice(0, 80).trim() || 'file'}.pdf`;

/** Checks and stores one application. Returns the stored record, or null when there was nothing to store. */
export async function receive(store, data, files, ip) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.answers)) throw fail(400, 'This could not be read. Please try again.');
  if (data.leave_empty) return null; // only programs fill in the hidden question
  if (!(Number(data.elapsed) >= 3000)) throw fail(400, 'That was very quick. Please wait a few seconds and press the button again.');
  // Each answer is kept with its question, so it still makes sense after someone changes the questions.
  const answers = data.answers.slice(0, 60).filter((a) => a && typeof a === 'object' && typeof a.value === 'string' && a.value.trim())
    .map((a) => ({ name: oneLine(a.name, 60), label: oneLine(a.label, 300), value: tidy(a.value).slice(0, 8000), kind: oneLine(a.kind, 20) }));
  const named = (n) => answers.find((a) => a.name === n)?.value || '';
  // Questions can be replaced in the editor, so the kind of question counts too.
  const first = (kind) => answers.find((a) => a.kind === kind)?.value || '';
  const name = oneLine(named('name') || first('text'), 120), email = oneLine(named('email') || first('email'), 200);
  if (!name) throw fail(400, 'Please add your name.');
  if (!isEmail(email)) throw fail(400, 'Please check your email address.');
  if (files.length > 4 || files.reduce((n, f) => n + f.bytes.length, 0) > TOTAL) throw fail(413, 'The files are too large. The limit is 4 MB in total.');
  if (files.some((f) => f.bytes.subarray(0, 5).toString('latin1') !== '%PDF-')) throw fail(400, 'Please attach PDF files only.');

  const print = sha(JSON.stringify([answers, files.map((f) => sha(f.bytes))]));
  if ((await store.list(PLACES.new)).length >= WAITING) throw fail(503, 'We cannot take more applications here at the moment. Please try again in a few days.');
  if (await count(store, 'app-limits', { ip, print, each: EACH, all: ALL, tooMany: 'You have sent several applications today. Please send the next one tomorrow.', full: 'We have received many applications today. Please try again tomorrow.' })) return null;

  const now = Date.now(), id = newId(now);
  const record = { id, at: new Date(now).toISOString(), role: oneLine(data.role, 100), name, email, company: oneLine(named('company') || named('organization'), 160), answers, files: files.map((f) => ({ label: oneLine(f.label, 300), name: fileName(f.name), size: f.bytes.length })) };
  try {
    for (const [n, f] of files.entries()) await store.setBytes(`${FILES}${id}-${n}`, f.bytes);
    if (!(await store.setJSON(PLACES.new + id, record, null))) throw fail(500, 'This could not be saved. Please try again.');
  } catch (e) {
    await Promise.all(files.map((_, n) => store.remove(`${FILES}${id}-${n}`).catch(() => {})));
    throw e;
  }
  await remember(store, 'app-limits', print);
  return record;
}

// ---------------------------------------------------------- for the editor

export const waiting = async (store) => (await store.list(PLACES.new)).length;

export async function listAll(store) {
  const groups = await Promise.all(Object.entries(PLACES).map(async ([state, prefix]) => (await Promise.all((await store.list(prefix)).map((key) => store.getJSON(key).then((r) => r.value)))).filter(Boolean).map((x) => ({ ...x, state }))));
  // While one is being moved it can be in two places for a moment.
  const seen = new Map(groups.flat().map((x) => [x.id, x]));
  return { items: [...seen.values()].sort((a, b) => b.at.localeCompare(a.at)) };
}

async function find(store, id) {
  checkId(id);
  for (const [state, prefix] of Object.entries(PLACES)) { const { value } = await store.getJSON(prefix + id); if (value) return { state, value }; }
  throw fail(404, 'This application is no longer here. Someone may have deleted it.');
}

export async function move(store, id, to) {
  if (!Object.hasOwn(PLACES, to)) throw fail(400, 'Unknown list.');
  const { state, value } = await find(store, id);
  if (state !== to) { await store.setJSON(PLACES[to] + id, value); await store.remove(PLACES[state] + id); }
  return { state: to };
}

export async function erase(store, id) {
  const { value } = await find(store, id);
  await Promise.all(value.files.map((_, n) => store.remove(`${FILES}${id}-${n}`)));
  await Promise.all(Object.values(PLACES).map((prefix) => store.remove(prefix + id)));
}

export async function file(store, id, n) {
  const { value } = await find(store, id);
  const bytes = Number.isInteger(n) && value.files[n] ? await store.getBytes(`${FILES}${id}-${n}`) : null;
  if (!bytes) throw fail(404, 'That file is not here.');
  return { name: value.files[n].name, bytes };
}
