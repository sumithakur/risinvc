// Reads and publishes content through the GitHub API.
const base = () => (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/$/, '');
const repo = () => process.env.GITHUB_REPO || 'sumithakur/risinvc';

async function call(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${base()}/repos/${repo()}${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'risin-editor',
      'X-GitHub-Api-Version': '2022-11-28',
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body && JSON.stringify(body),
  });
  if (res.ok) return res.status === 204 ? null : res.json();
  const detail = await res.json().catch(() => ({}));
  const message =
    res.status === 401 ? 'GitHub did not accept the access token. It may have expired: create a new one and update GITHUB_TOKEN in the site’s environment variables.'
    : res.status === 403 || res.status === 404 ? 'The GitHub token cannot reach the website repository. It needs “Contents: Read and write” for it.'
    : `GitHub answered: ${detail.message || res.status}`;
  throw Object.assign(new Error(message), { status: 502, github: res.status });
}

const ref = (branch) => branch.split('/').map(encodeURIComponent).join('/');
export const head = async (branch) => (await call(`/git/ref/heads/${ref(branch)}`)).object.sha;
export const canPublish = async (branch) => { await head(branch); const { permissions } = await call(''); return permissions ? !!permissions.push : true; };
export const tree = async (commit) => {
  const t = await call(`/git/trees/${commit}?recursive=1`);
  return t.tree.filter((x) => x.type === 'blob');
};
export const blob = async (sha) => Buffer.from((await call(`/git/blobs/${sha}`)).content, 'base64');
export const commits = (branch) => call(`/commits?sha=${encodeURIComponent(branch)}&path=content&per_page=40`);

async function pool(items, size, work) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const n = i++; out[n] = await work(items[n]); }
  }));
  return out;
}

export async function readContent(commit) {
  const entries = await tree(commit);
  const files = {};
  const wanted = entries.filter((x) => /^content\/.+\.json$/.test(x.path));
  await pool(wanted, 12, async (x) => { files[x.path] = { sha: x.sha, data: JSON.parse((await blob(x.sha)).toString('utf8')) }; });
  return { commit, files, media: entries.filter((x) => x.path.startsWith('public/media/')).map((x) => ({ path: x.path.slice(6), size: x.size, sha: x.sha })) };
}

/**
 * One commit for the whole publish, so the site is rebuilt once.
 * changes: [{ path, bytes | null, base }] where null deletes the file.
 */
export async function publish(branch, changes, message, { force = false } = {}) {
  for (let attempt = 0; ; attempt++) {
    const parent = await head(branch);
    const now = new Map((await tree(parent)).map((x) => [x.path, x.sha]));
    const clash = force ? [] : changes.filter((c) => 'base' in c && (now.get(c.path) || null) !== (c.base || null)).map((c) => c.path);
    if (clash.length) throw Object.assign(new Error('Some of these were changed on the website after you started editing.'), { status: 409, clash });
    const shas = {};
    const entries = (await pool(changes, 6, async (c) => {
      if (c.bytes === null) return now.has(c.path) ? { path: c.path, mode: '100644', type: 'blob', sha: null } : null;
      const { sha } = await call('/git/blobs', { method: 'POST', body: { content: c.bytes.toString('base64'), encoding: 'base64' } });
      shas[c.path] = sha;
      return now.get(c.path) === sha ? null : { path: c.path, mode: '100644', type: 'blob', sha };
    })).filter(Boolean);
    if (!entries.length) return { commit: parent, unchanged: true, shas };
    const { sha: newTree } = await call('/git/trees', { method: 'POST', body: { base_tree: parent, tree: entries } });
    const { sha: commit } = await call('/git/commits', { method: 'POST', body: { message, tree: newTree, parents: [parent] } });
    try {
      await call(`/git/refs/heads/${ref(branch)}`, { method: 'PATCH', body: { sha: commit, force: false } });
      return { commit, shas };
    } catch (e) {
      if (e.github !== 422 || attempt >= 2) throw e;
    }
  }
}
