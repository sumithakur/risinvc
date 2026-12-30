// Receives articles from the public “Write for us” page. Nothing sent here is public until someone publishes it in the editor.
import { openStore } from '../lib/store.mjs';
import { branchName } from '../lib/content.mjs';
import { announce, receive } from '../lib/submissions.mjs';

// Netlify stops floods before this code runs, so they cost nothing.
export const config = { path: '/forms/article', rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] } };

const answer = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export default async function handler(request, context = {}) {
  try {
    if (request.method !== 'POST') return answer({ error: 'Not found.' }, 404);
    const site = request.headers.get('sec-fetch-site');
    if ((site && site !== 'same-origin') || !/^application\/json\b/i.test(request.headers.get('content-type') || '')) return answer({ error: 'Please use the form on our website.' }, 403);
    const text = await request.text();
    if (text.length > 300_000) return answer({ error: 'This article is too long for the form.' }, 413);
    const branch = branchName();
    if (!branch) throw new Error('No branch is set.');
    let data;
    try { data = JSON.parse(text); } catch { return answer({ error: 'This could not be read. Please try again.' }, 400); }
    const store = openStore(branch);
    const record = await receive(store, data, context.ip);
    if (record) await announce(store, record, new URL(request.url).origin).catch((e) => console.error(e));
    return answer({ ok: true });
  } catch (error) {
    if (!error.status) console.error(error);
    return answer({ error: error.status ? error.message : '' }, error.status || 500);
  }
}
