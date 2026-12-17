const crypto = require('crypto');

const PAGES = [
  'index.html',
  'portfolio.html',
  'venture-studio.html',
  'programs.html',
  'team.html',
  'insights.html',
  'build-with-us.html',
];

const CMS_USER = process.env.CMS_USER || 'risin';
const CMS_PASS = process.env.CMS_PASS || 'risin';
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
const GITHUB_REPO = process.env.GITHUB_REPO || 'sumithakur/risinvc';
const GITHUB_BRANCH = process.env.GITHUB_BRANCH || 'main';
const SESSION_SECRET = process.env.SESSION_SECRET || `${CMS_USER}:${CMS_PASS}:risin-cms`;

function signToken(username) {
  const payload = Buffer.from(JSON.stringify({ u: username, t: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

function getCookieToken(headers) {
  const cookie = headers.cookie || headers.Cookie || '';
  const match = cookie.match(/risin_cms_session=([^;]+)/);
  return match ? match[1] : null;
}

function json(statusCode, body, extraHeaders = {}) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

async function githubRequest(endpoint, options = {}) {
  if (!GITHUB_TOKEN) {
    throw new Error('GITHUB_TOKEN is not configured in Netlify Environment Variables.');
  }
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Risin-Ventures-CMS',
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || `GitHub API error (${res.status})`);
  }
  return data;
}

exports.handler = async (event) => {
  const method = event.httpMethod;
  const rawPath = event.path || '';
  const route = rawPath
    .replace(/^\/\.netlify\/functions\/api/, '')
    .replace(/^\/api/, '') || '/';

  try {
    // POST /api/login
    if (method === 'POST' && route === '/login') {
      const { username, password } = JSON.parse(event.body || '{}');
      if (username === CMS_USER && password === CMS_PASS) {
        const token = signToken(username);
        return json(
          200,
          { ok: true, username },
          { 'Set-Cookie': `risin_cms_session=${token}; HttpOnly; Path=/; SameSite=Lax; Secure` }
        );
      }
      return json(401, { error: 'Invalid credentials' });
    }

    // POST /api/logout
    if (method === 'POST' && route === '/logout') {
      return json(
        200,
        { ok: true },
        { 'Set-Cookie': 'risin_cms_session=; HttpOnly; Path=/; Max-Age=0; Secure' }
      );
    }

    // GET /api/me
    if (method === 'GET' && route === '/me') {
      const token = getCookieToken(event.headers || {});
      return json(200, { authenticated: verifyToken(token) });
    }

    // Auth check for all remaining routes
    const token = getCookieToken(event.headers || {});
    if (!verifyToken(token)) {
      return json(401, { error: 'Unauthorized' });
    }

    // GET /api/pages
    if (method === 'GET' && route === '/pages') {
      return json(200, { pages: PAGES });
    }

    // GET /api/page/:name
    if (method === 'GET' && route.startsWith('/page/')) {
      const name = route.replace('/page/', '');
      if (!PAGES.includes(name)) return json(404, { error: 'Page not found' });
      const file = await githubRequest(`/contents/${name}?ref=${GITHUB_BRANCH}`);
      const html = Buffer.from(file.content, 'base64').toString('utf8');
      return json(200, { name, html });
    }

    // PUT /api/page/:name
    if (method === 'PUT' && route.startsWith('/page/')) {
      const name = route.replace('/page/', '');
      if (!PAGES.includes(name)) return json(404, { error: 'Page not found' });
      const { html } = JSON.parse(event.body || '{}');
      if (typeof html !== 'string' || !html.trim()) {
        return json(400, { error: 'Invalid HTML content' });
      }
      const current = await githubRequest(`/contents/${name}?ref=${GITHUB_BRANCH}`);
      await githubRequest(`/contents/${name}`, {
        method: 'PUT',
        body: JSON.stringify({
          message: `CMS: Update ${name}`,
          content: Buffer.from(html, 'utf8').toString('base64'),
          sha: current.sha,
          branch: GITHUB_BRANCH,
        }),
      });
      return json(200, { ok: true, name });
    }

    // POST /api/upload
    if (method === 'POST' && route === '/upload') {
      const { filename, contentBase64 } = JSON.parse(event.body || '{}');
      if (!filename || !contentBase64) {
        return json(400, { error: 'Missing filename or contentBase64' });
      }
      const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
      const assetPath = `assets/${Date.now()}-${safeName}`;
      await githubRequest(`/contents/${assetPath}`, {
        method: 'PUT',
        body: JSON.stringify({
          message: `CMS: Upload ${assetPath}`,
          content: contentBase64,
          branch: GITHUB_BRANCH,
        }),
      });
      return json(200, { path: assetPath });
    }

    return json(404, { error: 'Not found' });
  } catch (err) {
    return json(500, { error: err.message || 'Internal server error' });
  }
};
