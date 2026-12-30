// Receives applications from the public “Build with us” page. They are private: only people who can sign in to the editor see them.
import { openStore } from '../lib/store.mjs';
import { branchName } from '../lib/content.mjs';
import { receive } from '../lib/applications.mjs';

// Netlify stops floods before this code runs, so they cost nothing.
export const config = { path: '/forms/application', rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] } };

const answer = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export default async function handler(request, context = {}) {
  try {
    if (request.method !== 'POST') return answer({ error: 'Not found.' }, 404);
    const site = request.headers.get('sec-fetch-site');
    if ((site && site !== 'same-origin') || !/^multipart\/form-data\b/i.test(request.headers.get('content-type') || '')) return answer({ error: 'Please use the form on our website.' }, 403);
    if (Number(request.headers.get('content-length')) > 5_000_000) return answer({ error: 'The files are too large. The limit is 4 MB in total.' }, 413);
    const branch = branchName();
    if (!branch) throw new Error('No branch is set.');
    let data, files;
    try {
      const form = await request.formData();
      data = JSON.parse(form.get('data'));
      files = await Promise.all([...form].filter(([k, v]) => k.startsWith('file:') && typeof v !== 'string').map(async ([k, v]) => ({ label: k.slice(5), name: v.name, bytes: Buffer.from(await v.arrayBuffer()) })));
    } catch { return answer({ error: 'This could not be read. Please try again.' }, 400); }
    await receive(openStore(branch), data, files, context.ip);
    return answer({ ok: true });
  } catch (error) {
    if (!error.status) console.error(error);
    return answer({ error: error.status ? error.message : '' }, error.status || 500);
  }
}
