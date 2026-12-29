// Local preview: serves dist/ and the editor API on this computer only.
// Usage: npm run build && npm run dev
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
if (existsSync(path.join(root, '.env')))
  for (const line of readFileSync(path.join(root, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim();
  }
process.env.EDITOR_LOCAL_STORE ||= path.join(root, '.editor-data');

const { default: api } = await import('../netlify/functions/editor.mjs');
const types = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2', xml: 'application/xml', txt: 'text/plain' };
const redirects = readFileSync(path.join(root, 'scripts/redirects.txt'), 'utf8').split('\n').filter((l) => l.startsWith('/')).map((l) => l.trim().split(/\s+/));
const port = Number(process.env.PORT || 8888);

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
      const answer = await api(new Request(url, { method: req.method, headers: req.headers, body }), { ip: '127.0.0.1' });
      res.writeHead(answer.status, Object.fromEntries(answer.headers));
      return res.end(Buffer.from(await answer.arrayBuffer()));
    }
    const dist = path.join(root, 'dist');
    let file = path.join(dist, decodeURIComponent(url.pathname));
    if (!file.startsWith(dist)) throw new Error('outside');
    if (existsSync(`${file}.html`)) file += '.html';
    else if (existsSync(file) && (await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file)) {
      const rule = redirects.find(([from]) => (from.endsWith('/*') ? url.pathname.startsWith(from.slice(0, -1)) : from === url.pathname));
      if (rule) { res.writeHead(301, { Location: rule[1] }); return res.end(); }
      res.writeHead(404, { 'Content-Type': types.html });
      return res.end(await readFile(path.join(dist, '404.html')));
    }
    res.writeHead(200, { 'Content-Type': types[file.split('.').pop()] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch (error) {
    console.error(error);
    res.writeHead(500); res.end('Server error');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port} and http://localhost:${port}/admin/`));
