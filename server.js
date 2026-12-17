require('dotenv').config();
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;
const CMS_USER = process.env.CMS_USER || 'risin';
const CMS_PASS = process.env.CMS_PASS || 'risin';

const PAGES = [
  'index.html',
  'portfolio.html',
  'venture-studio.html',
  'programs.html',
  'team.html',
  'insights.html',
  'build-with-us.html',
];

const sessions = new Set();

app.use(express.json({ limit: '5mb' }));

// Parse cookies simply without extra dependencies
function getSessionToken(req) {
  const cookie = req.headers.cookie || '';
  const match = cookie.match(/risin_cms_session=([^;]+)/);
  return match ? match[1] : null;
}

function requireAuth(req, res, next) {
  const token = getSessionToken(req);
  if (!token || !sessions.has(token)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

// Multer config for image uploads to assets/
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, 'assets')),
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  },
});
const upload = multer({ storage });

// Auth routes
app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  if (username === CMS_USER && password === CMS_PASS) {
    const token = crypto.randomBytes(32).toString('hex');
    sessions.add(token);
    res.setHeader(
      'Set-Cookie',
      `risin_cms_session=${token}; HttpOnly; Path=/; SameSite=Lax`
    );
    return res.json({ ok: true, username });
  }
  return res.status(401).json({ error: 'Invalid credentials' });
});

app.post('/api/logout', (req, res) => {
  const token = getSessionToken(req);
  if (token) sessions.delete(token);
  res.setHeader('Set-Cookie', 'risin_cms_session=; HttpOnly; Path=/; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => {
  const token = getSessionToken(req);
  res.json({ authenticated: Boolean(token && sessions.has(token)) });
});

// CMS API routes
app.get('/api/pages', requireAuth, (req, res) => {
  res.json({ pages: PAGES });
});

app.get('/api/page/:name', requireAuth, (req, res) => {
  const { name } = req.params;
  if (!PAGES.includes(name)) {
    return res.status(404).json({ error: 'Page not found' });
  }
  const html = fs.readFileSync(path.join(__dirname, name), 'utf8');
  res.json({ name, html });
});

app.put('/api/page/:name', requireAuth, (req, res) => {
  const { name } = req.params;
  const { html } = req.body || {};
  if (!PAGES.includes(name)) {
    return res.status(404).json({ error: 'Page not found' });
  }
  if (typeof html !== 'string' || !html.trim()) {
    return res.status(400).json({ error: 'Invalid HTML content' });
  }
  fs.writeFileSync(path.join(__dirname, name), html, 'utf8');
  res.json({ ok: true, name });
});

app.post('/api/upload', requireAuth, upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  res.json({ path: `assets/${req.file.filename}` });
});

// Serve /admin
app.get(['/admin', '/admin/'], (req, res) => {
  res.sendFile(path.join(__dirname, 'admin', 'index.html'));
});

// Serve static website files
app.use(express.static(__dirname));

app.listen(PORT, () => {
  console.log(`Risin Ventures server running at http://localhost:${PORT}`);
  console.log(`Admin CMS available at http://localhost:${PORT}/admin`);
});
