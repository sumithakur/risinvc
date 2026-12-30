// Articles sent in through the “Write for us” page: read, edit, publish or reject. Private until published.
import { h, icon, toast, dialog, ask } from './dom.js';
import { state, api } from './state.js';
import { write } from './writer.js';

const when = (at) => new Date(at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const mail = (to, subject, body) => `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
const NEWS = 'content/news.json';

/** go.count redraws the menu, go.published loads the website content again, go.building waits for the website. */
export async function drawSubmitted(place, go) {
  const list = h('div', {}, h('p', {}, 'Loading…'));
  place.replaceChildren(h('h1', {}, 'Submitted articles'), h('p', { class: 'help' }, 'Sent in through the “Write for us” page. Only people who can sign in here see them until you publish one.'), list);
  const again = () => { if (list.isConnected) drawSubmitted(place, go); };
  let d;
  try { d = await api('GET', 'submissions'); } catch (e) { list.replaceChildren(h('p', { class: 'error' }, e.message)); return; }
  state.submitted = d.items.length; go.count();

  const row = (x) => h('div', { class: 'version sent' }, h('div', {}, h('strong', {}, x.title), h('small', {}, `${x.author} · ${when(x.at)} · ${x.words.toLocaleString('en-GB')} words`),
    x.summary && h('p', {}, x.summary), x.mentions > 0 && h('p', { class: 'flag' }, 'Has words to check before publishing')),
  h('div', { class: 'acts2' }, h('button', { type: 'button', class: 'plain small', onclick: () => reject(x.id, x.title).then((done) => done && again()) }, 'Reject'), h('button', { type: 'button', class: 'main', onclick: () => review(x.id, go, again) }, 'Read and publish')));
  const old = (x) => h('div', { class: 'version sent' }, h('div', {}, h('strong', {}, x.title), h('small', {}, `${x.author} · rejected ${when(x.rejectedAt)}`)),
    h('div', { class: 'acts2' }, h('button', { type: 'button', class: 'plain small', onclick: async () => { try { await api('POST', 'restore', { id: x.id }); again(); } catch (e) { toast(e.message, { bad: true }); } } }, 'Bring back'),
      h('button', { type: 'button', class: 'danger small', onclick: async () => { if (await ask('Delete for good?', `“${x.title}” cannot be brought back after this.`, 'Delete', true)) { try { await api('DELETE', `submission?id=${x.id}`); again(); } catch (e) { toast(e.message, { bad: true }); } } } }, 'Delete')));
  list.replaceChildren(...[
    d.items.length ? h('div', { class: 'versions' }, d.items.map(row)) : h('p', { class: 'allgood' }, icon('check', 18), 'Nothing is waiting for you.'),
    d.notice?.problem && h('p', { class: 'hiddennote' }, icon('warn', 16), `The last email notice could not be sent (${d.notice.problem}). Check that form detection is on under Forms in Netlify.`),
    d.rejected.length > 0 && h('details', { class: 'advanced' }, h('summary', {}, `Rejected (${d.rejected.length})`), h('p', { class: 'help' }, 'Deleted by themselves after 30 days.'), h('div', { class: 'versions' }, d.rejected.map(old))),
  ].filter(Boolean));
}

async function reject(id, title) {
  if (!(await ask('Reject this article?', `“${title}” will not be published. The writer is not told. You can bring it back for 30 days.`, 'Reject', true))) return false;
  try { await api('POST', 'reject', { id }); toast('Rejected.'); return true; } catch (e) { toast(e.message, { bad: true }); return false; }
}

async function review(id, go, again) {
  let x;
  try { x = await api('GET', `submission?id=${id}`); } catch (e) { toast(e.message, { bad: true }); return again(); }
  // Saved on its own, apart from the draft of the website, so it never goes out with other changes.
  let saving = 'saved', timer = null, running = null, dirty = false;
  const flush = async () => {
    clearTimeout(timer); timer = null;
    if (running) await running;
    if (!dirty) return;
    dirty = false; saving = 'saving'; sent.redraw?.();
    running = api('PUT', 'submission', { id, rev: x.rev, article: x.article }).then((r) => { x.rev = r.rev; x.mentions = r.mentions; saving = dirty ? 'waiting' : 'saved'; drawWarning(); }, (e) => { dirty = true; saving = 'failed'; if (e.status !== 401) toast(`Not saved: ${e.message}`, { bad: true }); });
    await running; running = null; sent.redraw?.();
  };
  const asked = Object.fromEntries((state.work['content/pages/write-for-us.json']?.sections || []).flatMap((s) => s.fields || []).map((f) => [f.name, f]));
  const warning = h('div', {});
  const drawWarning = () => warning.replaceChildren(...(x.mentions.length ? [h('div', { class: 'hiddennote' }, h('strong', {}, 'Check these words before you publish:'), h('ul', {}, x.mentions.map((m) => h('li', {}, m.near))))] : []));
  const web = (v) => (/^https?:\/\/\S+$/i.test(v) ? h('a', { href: v, target: '_blank', rel: 'noopener noreferrer nofollow' }, v) : v);
  const info = h('div', { class: 'sender' },
    h('p', {}, 'Sent by ', h('strong', {}, x.from.name), ', ', h('a', { href: mail(x.from.email, `Your article “${x.article.title}”`, `Hello ${x.from.name},\n\n`) }, x.from.email), `, ${when(x.at)}. The email address is never published.`),
    x.from.answers.map(([k, v]) => (asked[k]?.kind === 'checkbox' ? h('p', {}, `Ticked: “${asked[k].label}”`) : h('p', {}, h('strong', {}, `${asked[k]?.label || k}: `), web(v)))),
    x.links.length > 0 && h('details', {}, h('summary', {}, `Links in the text (${x.links.length})`), h('ul', {}, x.links.map((l) => h('li', {}, l)))), warning);
  drawWarning();
  const sent = {
    item: x.article, info,
    status: () => ({ saved: 'Saved privately', waiting: 'Saving…', saving: 'Saving…', failed: 'Not saved' }[saving]),
    changed: () => { dirty = true; saving = 'waiting'; sent.redraw?.(); clearTimeout(timer); timer = setTimeout(flush, 900); },
    actions: (close) => h('button', { type: 'button', class: 'danger', onclick: async () => { if (await reject(id, x.article.title)) { dirty = false; clearTimeout(timer); close(); } } }, 'Reject'),
  };
  write(NEWS, x.article.slug, { sent, onClose: async () => { await flush(); again(); }, onPublish: async (page) => { await flush(); if (saving === 'failed') return; confirm(page); } });

  function confirm(page) {
    const found = x.mentions;
    const el = dialog({ title: state.production ? 'Publish this article?' : 'Publish this article to the preview copy?', body: h('div', { class: 'stack' },
      h('p', {}, h('strong', {}, x.article.title), h('br', {}), `By ${x.article.author.trim() || state.work['content/settings.json']?.siteName || ''}`),
      found.length > 0 && h('div', { class: 'sender words' }, h('strong', {}, 'This article has words to check:'), h('ul', {}, found.map((m) => h('li', {}, m.near)))),
      h('p', { class: 'help' }, 'Only this article goes out. Other changes you have not published stay as they are.')),
    actions: [{ label: 'Keep editing', run: (z) => z.close() }, { label: found.length ? 'Publish anyway' : 'Publish now', main: !found.length, danger: found.length > 0, run: (z) => send(z, page, found.length > 0) }] });
    return el;
  }
  async function send(el, page, sure) {
    const body = el.querySelector('.dbody'), foot = el.querySelector('.dfoot');
    const step = (title, text) => body.replaceChildren(h('div', { class: 'progress' }, h('span', { class: 'spin' }), h('strong', {}, title), h('p', { class: 'help' }, text)));
    foot.hidden = true;
    step('Publishing…', 'Please keep this window open.');
    let r;
    try { r = await api('POST', 'approve', { id, rev: x.rev, sure }); } catch (e) {
      if (e.data?.mentions) x.mentions = e.data.mentions;
      foot.hidden = false; foot.replaceChildren(h('button', { type: 'button', class: 'plain', onclick: () => el.close() }, 'Close'));
      return body.replaceChildren(h('p', { class: 'error' }, e.message));
    }
    dirty = false; clearTimeout(timer);
    try { await go.published(); } catch (e) { toast(`The article was published, but the editor could not refresh: ${e.message} Reload this page.`, { bad: true, stay: true }); }
    page.close();
    const url = `/news/${r.slug}`, full = `${String(state.work['content/settings.json']?.siteUrl || location.origin).replace(/\/$/, '')}${url}`;
    const tell = h('a', { class: 'plain', href: mail(x.from.email, 'Your article is online', `Hello ${x.from.name},\n\nThank you for writing for us. Your article is now online:\n${state.production ? full : location.origin + url}\n\nRisin Ventures`) }, 'Email the writer');
    step('Building the website…', 'The article was published. You can close this window; the site updates by itself in about a minute.');
    const live = await go.building(el, r.commit);
    if (el.open) body.replaceChildren(h('div', { class: 'progress' }, h('span', { class: 'tick' }, icon('check', 26)), h('strong', {}, live ? 'The article is live.' : 'Published. The website is still building.'), h('div', { class: 'acts2 pair' }, h('a', { class: 'main', href: url, target: '_blank', rel: 'noopener' }, 'View the article'), tell)));
  }
}
