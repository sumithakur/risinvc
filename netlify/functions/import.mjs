// Netlify runs this every hour on the live site (not on previews) to bring in new posts.
import { openStore } from '../lib/store.mjs';
import { branchName } from '../lib/content.mjs';
import { importPosts } from '../lib/importer.mjs';

export const config = { schedule: '@hourly' };

export default async function handler() {
  const branch = branchName();
  if (!branch || !process.env.GITHUB_TOKEN) return;
  const { added, held, sources } = await importPosts(openStore(branch), branch);
  console.log(`New posts: ${added} shown, ${held} held for review. ${sources.filter((s) => s.problem).map((s) => `${s.url}: ${s.problem}`).join(' ')}`);
}
