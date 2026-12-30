// Runs the website and its editor on any computer or server with Node 20 or newer.
//   npm run dev     this computer only, http://localhost:8888
//   npm start       a real server, behind nginx or another HTTPS proxy
// Settings come from environment variables or a .env file. See README.md.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const live = process.argv.includes('--live');
if (existsSync(path.join(root, '.env')))
  for (const line of readFileSync(path.join(root, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim();
  }
process.env.EDITOR_LOCAL_STORE ||= path.join(root, '.editor-data');

const { default: api } = await import('../netlify/functions/editor.mjs');
const { default: submit } = await import('../netlify/functions/submit.mjs');
const { default: apply } = await import('../netlify/functions/apply.mjs');
const forms = { '/forms/article': submit, '/forms/application': apply };
const dist = path.join(root, 'dist');
const port = Number(process.env.PORT || 8888);
const host = process.env.HOST || '127.0.0.1';
const types = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', woff2: 'font/woff2', xml: 'application/xml', txt: 'text/plain; charset=utf-8', pdf: 'application/pdf' };
const common = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' };
// The editor's security rules are written once, in netlify.toml.
const adminPolicy = (readFileSync(path.join(root, 'netlify.toml'), 'utf8').match(/Content-Security-Policy = "([^"]+)"/) || [])[1] || "default-src 'self'";

function headers(address, file) {
  const kind = file.split('.').pop();
  const cache = address.startsWith('/assets/fonts/') ? 'public, max-age=31536000, immutable'
    : address.startsWith('/media/') ? 'public, max-age=86400'
    : address === '/build.json' ? 'no-store' : 'no-cache';
  return {
    ...common,
    'Content-Type': types[kind] || 'application/octet-stream',
    'Cache-Control': cache,
    ...(address.startsWith('/admin') ? { 'X-Robots-Tag': 'noindex, nofollow', 'Content-Security-Policy': adminPolicy } : {}),
  };
}

/** Finds the file for an address, always inside dist/. */
async function find(address) {
  const wanted = path.join(dist, decodeURIComponent(address));
  if (wanted !== dist && !wanted.startsWith(dist + path.sep)) return null;
  for (const file of [`${wanted.replace(/\/$/, '')}.html`, wanted, path.join(wanted, 'index.html')])
    if (existsSync(file) && (await stat(file)).isFile()) return file;
  return null;
}

async function redirect(address) {
  const rules = (await readFile(path.join(dist, '_redirects'), 'utf8').catch(() => '')).split('\n').filter((l) => l.startsWith('/')).map((l) => l.trim().split(/\s+/));
  return rules.find(([from]) => (from.endsWith('/*') ? address.startsWith(from.slice(0, -1)) : from === address))?.[1];
}

// On our own server nothing else rebuilds the site, so publishing does it here.
let building = false;
let again = false;
function rebuild() {
  if (building) { again = true; return; }
  building = true;
  const command = process.env.AFTER_PUBLISH || 'git pull --ff-only && npm run build';
  console.log(`Published. Running: ${command}`);
  spawn(command, { cwd: root, shell: true, stdio: 'inherit' }).on('close', (code) => {
    building = false;
    console.log(code ? `The rebuild failed (${code}). The previous version stays online.` : 'The new version is online.');
    if (again) { again = false; rebuild(); }
  });
}

const server = http.createServer(async (req, res) => {
  try {
    // Behind a proxy, set TRUST_PROXY=1 so sign-in cookies and limits use the visitor's real address.
    const proxy = process.env.TRUST_PROXY === '1';
    const scheme = proxy ? String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim() : 'http';
    const ip = proxy ? String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress : req.socket.remoteAddress;
    const url = new URL(req.url, `${scheme}://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/') || forms[url.pathname]) {
      const chunks = [];
      let size = 0;
      for await (const c of req) {
        size += c.length;
        if (size > 6_000_000) { res.writeHead(413, { ...common, Connection: 'close' }); return res.end(); }
        chunks.push(c);
      }
      const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
      const answer = await (forms[url.pathname] || api)(new Request(url, { method: req.method, headers: req.headers, body }), { ip });
      res.writeHead(answer.status, { ...common, ...Object.fromEntries(answer.headers) });
      res.end(Buffer.from(await answer.arrayBuffer()));
      if (live && answer.ok && req.method === 'POST' && (url.pathname === '/api/publish' || answer.headers.get('x-published'))) rebuild();
      return;
    }
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, common); return res.end(); }
    const file = url.pathname === '/_redirects' ? null : await find(url.pathname);
    if (!file || /\.html$/.test(url.pathname)) {
      const to = await redirect(url.pathname);
      if (to) { res.writeHead(301, { ...common, Location: to }); return res.end(); }
    }
    if (!file) {
      res.writeHead(404, { ...common, 'Content-Type': types.html });
      return res.end(await readFile(path.join(dist, '404.html')));
    }
    if (file.endsWith(`${path.sep}index.html`) && !/(\/|\.html)$/.test(url.pathname)) { res.writeHead(301, { ...common, Location: `${url.pathname.replace(/^\/+/, '/')}/` }); return res.end(); }
    const { mtimeMs, size } = await stat(file);
    const etag = `"${Math.round(mtimeMs).toString(36)}-${size.toString(36)}"`;
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ETag: etag }); return res.end(); }
    res.writeHead(200, { ...headers(url.pathname, file), ETag: etag });
    res.end(req.method === 'HEAD' ? undefined : await readFile(file));
  } catch (error) {
    const bad = error instanceof URIError || error.code === 'ERR_INVALID_URL';
    if (!bad) console.error(error);
    if (!res.headersSent) res.writeHead(bad ? 400 : 500, common);
    res.end(bad ? 'Bad request' : 'Server error');
  }
});
server.listen(port, host, () => console.log(`Website: http://${host === '127.0.0.1' ? 'localhost' : host}:${port}   Editor: /admin/`));

// On Netlify a scheduled function looks for new posts. Here the server does it itself, every hour.
if (live) {
  const { default: info } = await import('../netlify/lib/build-info.mjs');
  const { importPosts } = await import('../netlify/lib/importer.mjs');
  const { openStore } = await import('../netlify/lib/store.mjs');
  const branch = process.env.GITHUB_BRANCH || info.branch;
  const look = () => importPosts(openStore(branch), branch).then((r) => { if (r.commit) rebuild(); }, (e) => console.error(`New posts could not be brought in: ${e.message}`));
  if (branch && process.env.GITHUB_TOKEN) { setTimeout(look, 60_000); setInterval(look, 3_600_000); }
}
