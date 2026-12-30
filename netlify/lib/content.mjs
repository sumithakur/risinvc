// The website content as it is published now, kept in the store so GitHub is asked only when it changed.
import * as github from './github.mjs';
import info from './build-info.mjs';

export const branchName = () => (info.production ? process.env.GITHUB_BRANCH : '') || info.branch;

/** Which posts were already brought in. Only the importer reads and writes this file. */
export const IMPORTS = 'content/imports.json';
export const NEWS = 'content/news.json';

export async function content(store, branch) {
  const commit = await github.head(branch);
  const { value } = await store.getJSON('content-cache');
  if (value?.commit === commit) return value;
  const fresh = await github.readContent(commit);
  await store.setJSON('content-cache', fresh);
  return fresh;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * New posts can arrive while someone has unpublished changes to the articles.
 * If new posts are all that changed on the website, they are added to the draft, so nobody has to choose.
 */
export async function withNewPosts(file, live) {
  if (!file?.data || !live || !file.base || file.base === live.sha) return file;
  const before = JSON.parse((await github.blob(file.base)).toString('utf8'));
  // Posts from a linked source, and articles from the “Write for us” page, each carry a mark of their own.
  const mark = (x) => x.source?.id || x.sent;
  const known = new Set([...(before.items || []), ...(file.data.items || [])].map(mark).filter(Boolean));
  const added = (live.data.items || []).filter((x) => mark(x) && !known.has(mark(x)));
  const rest = { ...live.data, items: (live.data.items || []).filter((x) => !added.includes(x)) };
  if (!added.length || !same(rest, before)) return file;
  return { ...file, data: { ...file.data, items: [...added, ...(file.data.items || [])] }, base: live.sha };
}
