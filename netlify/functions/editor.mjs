// The editor's API. Everything except sign-in needs a valid session.
import { openStore, update } from '../lib/store.mjs';
import { cookie, logIn, people, whoIs } from '../lib/auth.mjs';
import * as github from '../lib/github.mjs';
import info from '../lib/build-info.mjs';
import { branchName, content, withNewPosts, IMPORTS, NEWS } from '../lib/content.mjs';
import { importPosts } from '../lib/importer.mjs';
import { readSource } from '../lib/feeds.mjs';
import * as submissions from '../lib/submissions.mjs';
import * as applications from '../lib/applications.mjs';

export const config = { path: '/api/*' };

const FILE = /^content\/(?:(?:settings|ventures|team|testimonials|events|jobs|news|cases|partners)|pages\/[a-z0-9-]{1,120})\.json$/;
const UPLOAD = /^\/media\/(?:uploads|files)\/[a-z0-9][a-z0-9-]{0,90}\.(?:png|jpg|webp|gif|pdf)$/;
const MEDIA = /^\/media\/[a-zA-Z0-9/_-]+\.[a-z0-9]{2,5}$/;
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf' };
const SIGNS = { png: [0x89, 0x50, 0x4e, 0x47], jpg: [0xff, 0xd8, 0xff], webp: [0x52, 0x49, 0x46, 0x46], gif: [0x47, 0x49, 0x46], pdf: [0x25, 0x50, 0x44, 0x46] };
const emptyDraft = () => ({ counter: 0, files: {}, media: {} });

const fail = (status, message, extra) => Object.assign(new Error(message), { status, extra });
const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

/** What the editor may see: everything except the importer's own notes. */
const editable = (files) => Object.fromEntries(Object.entries(files).filter(([p]) => p !== IMPORTS));

/** Says whether drafts can be kept and GitHub can be reached. Checked at most every five minutes. */
async function health(store, branch) {
  try {
    const { value } = await store.getJSON('health');
    if (value && value.until > Date.now()) return value.result;
    const result = { drafts: true, github: !!process.env.GITHUB_TOKEN, problem: '' };
    if (result.github) await github.canPublish(branch).then((ok) => { if (!ok) result.problem = 'The GitHub token can read the website but not publish. Give it “Contents: Read and write”.'; }, (e) => { result.problem = e.status ? e.message : 'GitHub cannot be reached right now.'; });
    await store.setJSON('health', { until: Date.now() + (result.problem ? 30_000 : 300_000), result });
    return result;
  } catch (error) {
    console.error(error);
    return { drafts: false, github: !!process.env.GITHUB_TOKEN, problem: 'Drafts cannot be saved right now. Deploy the site again or restart the server, then reload.' };
  }
}

const routes = {
  async 'GET content'({ store, branch }) {
    const [live, draft, words, imports, submitted, applied] = await Promise.all([content(store, branch), store.getJSON('draft'), store.getJSON('words'), store.getJSON('imports'), submissions.waiting(store).catch(() => 0), applications.waiting(store).catch(() => 0)]);
    const d = draft.value || emptyDraft();
    if (d.files[NEWS]) d.files[NEWS] = await withNewPosts(d.files[NEWS], live.files[NEWS]);
    return json({ ...live, files: editable(live.files), draft: d, words: words.value?.list || [], imports: imports.value, submitted, applied });
  },

  /** Saves edits to the shared draft. Nothing here touches the website. */
  async 'PUT draft'({ request, store, user }) {
    const { changes } = await request.json();
    if (!Array.isArray(changes) || !changes.length || changes.length > 200) throw fail(400, 'Nothing to save.');
    for (const c of changes) {
      if (!FILE.test(c.path)) throw fail(400, `${c.path} cannot be edited here.`);
      if (!c.discard && c.data !== null && (typeof c.data !== 'object' || Array.isArray(c.data))) throw fail(400, 'That content is not valid.');
      if (JSON.stringify(c.data ?? null).length > 1_000_000) throw fail(413, 'That page is too large to save.');
    }
    let clash = [];
    const draft = await update(store, 'draft', (value) => {
      const d = value || emptyDraft();
      clash = changes.filter((c) => (d.files[c.path]?.rev || 0) !== (c.rev || 0)).map((c) => ({ path: c.path, by: d.files[c.path]?.by || '' }));
      if (clash.length) return undefined;
      for (const c of changes) {
        if (c.discard) delete d.files[c.path];
        else d.files[c.path] = { data: c.data, base: c.base || null, rev: ++d.counter, by: user, at: new Date().toISOString() };
      }
      return d;
    });
    if (clash.length) throw fail(409, `${clash[0].by === user ? 'You changed this in another window' : `${clash[0].by || 'Someone'} also changed this`}. Reload to see the latest draft.`, { clash });
    return json({ revs: Object.fromEntries(changes.map((c) => [c.path, draft.files[c.path]?.rev || 0])) });
  },

  async 'DELETE draft'({ store }) {
    const { value } = await store.getJSON('draft');
    await store.remove('draft');
    await Promise.all(Object.keys(value?.media || {}).map((p) => store.remove(`media:${p}`)));
    return json({ ok: true });
  },

  async 'PUT media'({ request, store, url, user }) {
    const path = url.searchParams.get('path') || '';
    if (!UPLOAD.test(path)) throw fail(400, 'Use a PNG, JPG, WebP, GIF or PDF file.');
    const bytes = Buffer.from(await request.arrayBuffer());
    if (!bytes.length || bytes.length > 4_300_000) throw fail(413, 'That file is too large. The limit is 4 MB.');
    const kind = path.split('.').pop();
    if (!SIGNS[kind].every((b, i) => bytes[i] === b)) throw fail(400, 'That file does not match its type.');
    await store.setBytes(`media:${path}`, bytes);
    await update(store, 'draft', (v) => { const d = v || emptyDraft(); d.media[path] = { size: bytes.length, by: user, at: new Date().toISOString() }; return d; });
    return json({ path, size: bytes.length });
  },

  async 'DELETE media'({ store, url }) {
    const path = url.searchParams.get('path') || '';
    if (!MEDIA.test(path)) throw fail(400, 'Unknown file.');
    await store.remove(`media:${path}`);
    await update(store, 'draft', (v) => {
      const d = v || emptyDraft();
      if (url.searchParams.get('live') === '1') d.media[path] = { remove: true }; else delete d.media[path];
      return d;
    });
    return json({ ok: true });
  },

  /** Shows a picture that is still in the draft or not deployed yet. */
  async 'GET media'({ store, branch, url }) {
    const path = url.searchParams.get('path') || '';
    if (!MEDIA.test(path)) throw fail(400, 'Unknown file.');
    let bytes = await store.getBytes(`media:${path}`);
    if (!bytes) {
      const item = (await content(store, branch)).media.find((m) => m.path === path);
      if (item) bytes = await github.blob(item.sha);
    }
    if (!bytes) throw fail(404, 'That file is not here.');
    return new Response(bytes, { headers: { 'Content-Type': TYPES[path.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff' } });
  },

  async 'POST publish'({ request, store, branch, user }) {
    const { note, force } = await request.json();
    const { value: draft } = await store.getJSON('draft');
    if (draft?.files[NEWS]) draft.files[NEWS] = await withNewPosts(draft.files[NEWS], (await content(store, branch)).files[NEWS]);
    const files = Object.entries(draft?.files || {});
    const media = Object.entries(draft?.media || {});
    if (!files.length && !media.length) throw fail(400, 'There is nothing new to publish.');
    const changes = files.map(([path, f]) => ({ path, base: f.base, bytes: f.data === null ? null : Buffer.from(`${JSON.stringify(f.data, null, 2)}\n`) }));
    for (const [path, m] of media) {
      const bytes = m.remove ? null : await store.getBytes(`media:${path}`);
      if (m.remove || bytes) changes.push({ path: `public${path}`, bytes });
    }
    const names = files.map(([p]) => p.replace(/^content\/(pages\/)?|\.json$/g, '').replace(/--/g, '/'));
    const title = String(note || '').replace(/\s+/g, ' ').trim().slice(0, 120) || `Update ${names.slice(0, 4).join(', ') || 'pictures'}${names.length > 4 ? ` and ${names.length - 4} more` : ''}`;
    const result = await github.publish(branch, changes, `${title}\n\nPublished from the editor by ${user}`, { force: !!force });
    // Keep anything a colleague saved while this was publishing.
    await update(store, 'draft', (v) => {
      const d = v || emptyDraft();
      for (const [path, f] of files) if (d.files[path]?.rev === f.rev) delete d.files[path]; else if (d.files[path]) d.files[path].base = result.shas[path] || null;
      for (const [path, m] of media) if (d.media[path]?.at === m.at) delete d.media[path];
      return d;
    });
    await Promise.all(media.map(([path]) => store.remove(`media:${path}`)));
    return json({ commit: result.commit, unchanged: !!result.unchanged });
  },

  async 'GET history'({ branch }) {
    const list = await github.commits(branch);
    return json({ versions: list.map((c) => ({ commit: c.sha, title: c.commit.message.split('\n')[0], by: c.commit.message.match(/from the editor by (.+)$/m)?.[1] || c.commit.author.name, at: c.commit.author.date })) });
  },

  async 'GET version'({ url }) {
    const commit = url.searchParams.get('commit') || '';
    if (!/^[0-9a-f]{40}$/.test(commit)) throw fail(400, 'Unknown version.');
    const { files } = await github.readContent(commit);
    return json({ commit, files: Object.fromEntries(Object.entries(editable(files)).map(([p, f]) => [p, f.data])) });
  },

  /** Tries a Substack or blog address before it is saved. Changes nothing. */
  async 'POST source'({ request }) {
    const { title, feed, posts } = await readSource((await request.json()).url);
    return json({ title, feed, count: posts.length, latest: posts.slice(0, 3).map((p) => ({ title: p.title, date: p.date })) });
  },

  /** Looks for new posts now instead of waiting for the hourly run. */
  async 'POST import'({ store, branch }) {
    const result = await importPosts(store, branch);
    return json(result, 200, result.commit ? { 'X-Published': '1' } : {});
  },

  // Articles sent in through the “Write for us” page.
  async 'GET submissions'({ store }) { return json(await submissions.listAll(store)); },
  async 'GET submission'({ store, url }) { return json(await submissions.open(store, url.searchParams.get('id'))); },
  async 'PUT submission'({ request, store }) { return json(await submissions.change(store, await request.json())); },
  async 'DELETE submission'({ store, url }) { await submissions.erase(store, url.searchParams.get('id')); return json({ ok: true }); },
  async 'POST reject'({ request, store }) { await submissions.reject(store, (await request.json()).id); return json({ ok: true }); },
  async 'POST restore'({ request, store }) { await submissions.bringBack(store, (await request.json()).id); return json({ ok: true }); },
  async 'POST approve'({ request, store, branch, user }) { return json(await submissions.publishOne(store, branch, await request.json(), user), 200, { 'X-Published': '1' }); },

  // Applications sent in through the “Build with us” page.
  async 'GET applications'({ store }) { return json(await applications.listAll(store)); },
  async 'POST application'({ request, store }) { const { id, to } = await request.json(); return json(await applications.move(store, id, to)); },
  async 'DELETE application'({ store, url }) { await applications.erase(store, url.searchParams.get('id')); return json({ ok: true }); },
  /** Always a download, never opened inside the editor's own address. */
  async 'GET application-file'({ store, url }) {
    const { name, bytes } = await applications.file(store, url.searchParams.get('id'), Number(url.searchParams.get('n')));
    return new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  },

  async 'PUT words'({ request, store }) {
    const { list } = await request.json();
    const words = [...new Set((Array.isArray(list) ? list : []).map((w) => String(w).trim()).filter(Boolean))].slice(0, 100).map((w) => w.slice(0, 60));
    await store.setJSON('words', { list: words });
    return json({ list: words });
  },
};

export default async function handler(request, context = {}) {
  try {
    const url = new URL(request.url);
    const name = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '');
    const branch = branchName();
    if (!branch) throw fail(503, 'The editor does not know which branch to use. Set GITHUB_BRANCH in the environment variables.');
    if (request.method !== 'GET' && request.headers.get('x-editor') !== '1') throw fail(403, 'This request did not come from the editor.');
    const store = openStore(branch);

    if (request.method === 'POST' && name === 'login') {
      const { user, weak, token } = await logIn(store, await request.json(), context.ip || 'unknown');
      return json({ user, weak }, 200, { 'Set-Cookie': cookie(token, request) });
    }
    if (request.method === 'POST' && name === 'logout') return json({ ok: true }, 200, { 'Set-Cookie': cookie('', request) });

    const session = await whoIs(store, request);
    if (name === 'me') return json({ user: session?.user || null, weak: !!session?.weak, ready: { signIn: people().length > 0, ...(await health(store, branch)) }, production: info.production, ...(session ? { branch } : {}) });
    if (!session) throw fail(401, 'Please sign in again.');
    if (!process.env.GITHUB_TOKEN) throw fail(503, 'Publishing is not set up yet. Add GITHUB_TOKEN to the environment variables.');

    const route = routes[`${request.method} ${name}`];
    if (!route) throw fail(404, 'Not found.');
    return await route({ request, store, branch, url, user: session.user });
  } catch (error) {
    if (!error.status) console.error(error);
    return json({ error: error.status ? error.message : 'Something went wrong. Please try again.', ...(error.extra || {}), ...(error.clash ? { clash: error.clash.map((path) => ({ path })) } : {}) }, error.status || 500);
  }
}
