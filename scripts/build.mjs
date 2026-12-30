// Turns content/ and site/ into the finished website in dist/.
import { cp, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import { makeContext, renderMessage, renderPage, renderStory, storyUrl, pageUrl, visible } from '../site/render.js';
import { checkContent } from '../site/checks.js';

const root = path.resolve(import.meta.dirname, '..');
// Built beside the live folder and swapped in at the end, so visitors never see a half-built site.
const finished = path.join(root, 'dist');
const out = path.join(root, 'dist.next');
const at = (...p) => path.join(root, ...p);

async function list(dir, base = dir) {
  const found = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) found.push(...(await list(full, base)));
    else found.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return found;
}

const files = {};
for (const f of await list(at('content'))) if (f.endsWith('.json')) files[`content/${f}`] = JSON.parse(await readFile(at('content', f), 'utf8'));
const media = new Set((await list(at('public'))).map((f) => `/${f}`));

const problems = checkContent(files, { media });
for (const p of problems) console.log(`${p.level.toUpperCase()}  ${p.file}  ${p.path}  ${p.message}`);
if (process.argv.includes('--check')) process.exit(problems.some((p) => p.level === 'error') ? 1 : 0);

await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, 'assets/fonts'), { recursive: true });
await cp(at('public'), out, { recursive: true });

// Fonts are served from the site itself.
const fonts = [
  ['playfair-display', 'Playfair Display Variable', '400 900', ['normal', 'italic']],
  ['plus-jakarta-sans', 'Plus Jakarta Sans Variable', '200 800', ['normal', 'italic']],
  ['source-code-pro', 'Source Code Pro Variable', '200 900', ['normal']],
  // Choices in the editor. Visitors only download the fonts a page uses.
  ['fraunces', 'Fraunces Variable', '100 900', ['normal', 'italic']],
  ['lora', 'Lora Variable', '400 700', ['normal', 'italic']],
  ['inter', 'Inter Variable', '100 900', ['normal', 'italic']],
  ['manrope', 'Manrope Variable', '200 800', ['normal']],
  ['dm-sans', 'DM Sans Variable', '100 1000', ['normal', 'italic']],
];
let faces = '';
for (const [pkg, family, weight, styles] of fonts)
  for (const style of styles)
    for (const [subset, range] of [
      ['latin', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'],
      ['latin-ext', 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0,U+2C60-2C7F,U+A720-A7FF'],
    ]) {
      const name = `${pkg}-${subset}-wght-${style}.woff2`;
      const from = at('node_modules/@fontsource-variable', pkg, 'files', name);
      if (!existsSync(from)) continue;
      await cp(from, path.join(out, 'assets/fonts', name));
      faces += `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};font-display:swap;src:url(/assets/fonts/${name}) format("woff2");unicode-range:${range}}\n`;
    }
const css = await postcss([tailwind({ config: at('tailwind.config.cjs') })]).process(await readFile(at('site/site.css'), 'utf8'), { from: at('site/site.css') });
await writeFile(path.join(out, 'assets/site.css'), faces + css.css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '\n'));
await cp(at('site/client.js'), path.join(out, 'assets/site.js'));
// The article box on the “Write for us” page. Only that page loads these.
for (const f of ['compose.js', 'text.js', 'blocks.js']) await cp(at('site', f), path.join(out, 'assets', f));
// Netlify Forms reads this page after each deploy. It only carries the email notice about a new article.
await writeFile(path.join(out, '__forms.html'), '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Notices</title></head><body><form name="new-article" method="POST" data-netlify="true" hidden><input type="hidden" name="subject" data-remove-prefix><input name="title"><input name="author"><input name="review"></form></body></html>\n');

const commit = process.env.COMMIT_REF || tryGit('git rev-parse HEAD');
const production = !process.env.CONTEXT || process.env.CONTEXT === 'production';
const version = (commit || String(Date.now())).slice(0, 10);
const ctx = makeContext(files, { cssUrl: `/assets/site.css?v=${version}`, jsUrl: `/assets/site.js?v=${version}` });

async function page(url, html) {
  const file = path.join(out, url === '/' ? 'index.html' : `${url.slice(1)}.html`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, html.replace(/^\s*\n/gm, ''));
}
const urls = [];
for (const { path: file, page: p } of ctx.pages) {
  await page(pageUrl(p), renderPage(p, ctx, file));
  if (!p.noindex) urls.push(pageUrl(p));
}
for (const [kind, stories] of [['news', ctx.news], ['cases', ctx.cases]])
  for (const story of visible(stories)) {
    const url = storyUrl(story, kind === 'cases' ? '/case-studies' : '/news');
    // Stories that open on another website have no page here.
    if (!story.slug || !url.startsWith('/')) continue;
    await page(url, renderStory(story, ctx, kind));
    if (!story.source?.url) urls.push(url);
  }
await writeFile(path.join(out, '404.html'), renderMessage(ctx, { url: '/404', title: 'Page not found', heading: 'We could not find *that page*.', text: 'The address may have changed. Try the menu above, or go back to the home page.', button: { label: 'Go to the home page', url: '/' } }));

const site = String(ctx.settings.siteUrl || '').replace(/\/$/, '');
await writeFile(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.sort().map((u) => `<url><loc>${site}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
await writeFile(path.join(out, 'robots.txt'), production ? `User-agent: *\nDisallow: /admin\nSitemap: ${site}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
const own = (ctx.settings.redirects || []).filter((r) => /^\/[^\s]*$/.test(r.from || '') && /^(\/|https:\/\/)[^\s]*$/.test(r.to || '')).map((r) => `${r.from} ${r.to} 301`);
await writeFile(path.join(out, '_redirects'), `${own.join('\n')}\n${await readFile(at('scripts/redirects.txt'), 'utf8')}`);

// The editor, with the same templates the site uses.
await cp(at('admin'), path.join(out, 'admin'), { recursive: true });
await mkdir(path.join(out, 'admin/site'), { recursive: true });
for (const f of ['render.js', 'design.js', 'looks.js', 'text.js', 'blocks.js', 'icons.js', 'checks.js']) await cp(at('site', f), path.join(out, 'admin/site', f));

await writeFile(path.join(out, 'build.json'), JSON.stringify({ commit, builtAt: new Date().toISOString() }));
// Tells the editor which branch it is working on, so previews never publish to the live site.
const branch = production ? process.env.GITHUB_BRANCH || process.env.BRANCH || 'main' : process.env.HEAD || process.env.BRANCH || '';
await writeFile(at('netlify/lib/build-info.mjs'), `export default ${JSON.stringify({ branch, production })};\n`);

await rm(finished, { recursive: true, force: true });
await rename(out, finished);
console.log(`Built ${urls.length} pages${problems.length ? `, ${problems.length} content notes above` : ''}.`);

function tryGit(cmd) {
  try { return execSync(cmd, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; }
}
