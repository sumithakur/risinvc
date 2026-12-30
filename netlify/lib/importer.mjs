// Brings new posts from the linked sources into the articles list. Runs every hour and from the editor.
import * as github from './github.mjs';
import { content, IMPORTS, NEWS } from './content.mjs';
import { coverPicture, readSource, toStory } from './feeds.mjs';

const bytes = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

/** One commit for all new posts, and none when there is nothing new, so the site is rebuilt only when needed. */
export async function importPosts(store, branch) {
  const live = await content(store, branch);
  const sources = (live.files['content/settings.json']?.data.sources || []).filter((s) => s.url && !s.hidden);
  const at = new Date().toISOString();
  if (!sources.length) return { at, added: 0, held: 0, sources: [] };

  const news = live.files[NEWS]?.data || { items: [] };
  const items = news.items || [];
  const seen = new Set([...(live.files[IMPORTS]?.data.seen || []), ...items.map((x) => x.source?.id).filter(Boolean)]);
  const taken = new Set(items.map((x) => x.slug));
  const { value: list } = await store.getJSON('words');

  const read = await Promise.all(sources.map((s) => readSource(s.url).then((r) => ({ s, r }), (e) => ({ s, problem: e.message }))));
  const report = [];
  const fresh = [];
  for (const { s, r, problem } of read) {
    const row = { url: s.url, name: s.name || r?.title || '', added: 0, held: 0, ...(problem ? { problem } : {}) };
    for (const post of r?.posts || []) {
      if (seen.has(post.id)) continue;
      seen.add(post.id);
      const story = toStory(post, { ...s, name: s.name || r.title }, { words: list?.list, taken });
      fresh.push(story);
      if (story.held) row.held++; else row.added++;
    }
    report.push(row);
  }
  const result = { at, added: fresh.filter((x) => !x.held).length, held: fresh.filter((x) => x.held).length, sources: report };
  if (fresh.length) {
    const pictures = [];
    // A few at a time: a first import can bring in twenty posts, and a function may run for only 30 seconds.
    const until = Date.now() + 12_000;
    for (let i = 0; i < fresh.length && Date.now() < until; i += 5)
      await Promise.all(fresh.slice(i, i + 5).map(async (x) => {
        // A held post leaves nothing on the public site, not even its picture.
        const p = x.image && !x.held && (await coverPicture(x.image, x.slug));
        if (p) { x.image = p.path; pictures.push({ path: `public${p.path}`, bytes: p.bytes }); }
      }));
    fresh.sort((a, b) => b.date.localeCompare(a.date));
    const title = fresh.length === 1 ? `New article: ${fresh[0].title}`.slice(0, 120) : `${fresh.length} new articles`;
    const { commit } = await github.publish(branch, [
      { path: NEWS, base: live.files[NEWS]?.sha, bytes: bytes({ ...news, items: [...fresh, ...items] }) },
      { path: IMPORTS, base: live.files[IMPORTS]?.sha, bytes: bytes({ seen: [...seen] }) },
      ...pictures,
    ], `${title}\n\nBrought in from ${[...new Set(report.filter((r) => r.added + r.held).map((r) => r.name || r.url))].join(', ')}`);
    result.commit = commit;
  }
  await store.setJSON('imports', result);
  return result;
}
