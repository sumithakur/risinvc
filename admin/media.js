// The picture library: choose, upload and tidy up.
import { h, icon, dialog, toast, ask } from './dom.js';
import { state, api, mediaUrl, mediaSet, emit } from './state.js';
import { slugify } from '/admin/site/text.js';

const PICTURE = /\.(png|jpe?g|webp|gif|svg)$/i;

export function usage(path) {
  return Object.entries(state.work).filter(([, v]) => JSON.stringify(v).includes(`"${path}"`)).map(([p]) => p);
}

/** Large photos are made smaller in the browser, so pages stay quick and uploads always fit. */
async function prepare(file) {
  if (file.type === 'application/pdf') return { blob: file, ext: 'pdf', dir: 'files' };
  if (file.type === 'image/gif') return { blob: file, ext: 'gif', dir: 'uploads' };
  if (!/^image\/(png|jpeg|webp|avif|bmp|heic|heif)$/.test(file.type)) throw new Error(`${file.name} is not a picture this editor can use. Try PNG, JPG or WebP.`);
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error(`${file.name} could not be opened. Save it as JPG or PNG and try again.`); });
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const q of [0.88, 0.75, 0.6]) {
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', q));
    if (blob?.type === 'image/webp' && blob.size < 1_500_000) return { blob, ext: 'webp', dir: 'uploads' };
    if (blob && blob.type !== 'image/webp') break;
  }
  const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const blob = await new Promise((r) => canvas.toBlob(r, type, 0.8));
  return { blob, ext: type === 'image/png' ? 'png' : 'jpg', dir: 'uploads' };
}

export async function upload(files) {
  const done = [];
  for (const file of files) {
    try {
      const { blob, ext, dir } = await prepare(file);
      if (blob.size > 4_000_000) throw new Error(`${file.name} is too large. The limit is 4 MB.`);
      const taken = mediaSet();
      const name = slugify(file.name.replace(/\.[^.]+$/, '')).slice(0, 70) || 'picture';
      let path = `/media/${dir}/${name}.${ext}`;
      for (let n = 2; taken.has(path) || state.draftMedia[path]; n++) path = `/media/${dir}/${name}-${n}.${ext}`;
      const r = await api('PUT', `media?path=${encodeURIComponent(path)}`, null, blob);
      state.draftMedia[path] = { size: r.size, at: new Date().toISOString() };
      done.push(path);
    } catch (e) { toast(e.message, { bad: true }); }
  }
  if (done.length) emit('media');
  return done;
}

export function library({ choose, current } = {}) {
  let query = '', filter = 'all';
  const grid = h('div', { class: 'grid' });
  const input = h('input', { type: 'file', accept: 'image/*,application/pdf', multiple: !choose, hidden: true, onchange: () => take([...input.files]) });
  const take = async (files) => {
    if (!files.length) return;
    const wait = toast(`Uploading ${files.length === 1 ? files[0].name : `${files.length} files`}…`, { stay: true });
    const paths = await upload(files);
    wait.remove(); input.value = '';
    if (choose && paths[0] && PICTURE.test(paths[0])) return choose(paths[0]);
    draw();
  };
  const draw = () => {
    const all = [...mediaSet()].map((p) => ({ p, fresh: !!state.draftMedia[p], at: state.draftMedia[p]?.at || '' })).filter(({ p }) => (!choose || PICTURE.test(p)) && p.toLowerCase().includes(query.toLowerCase()));
    const shown = all.map((x) => ({ ...x, uses: usage(x.p) })).filter((x) => filter === 'all' || !x.uses.length).sort((a, b) => b.at.localeCompare(a.at) || a.p.localeCompare(b.p));
    grid.replaceChildren(...shown.map(({ p, fresh, uses }) => {
      const name = p.split('/').pop();
      const pic = PICTURE.test(p) ? h('img', { src: mediaUrl(p), alt: '', loading: 'lazy' }) : h('span', { class: 'pdf' }, 'PDF');
      const card = h('div', { class: `pic${p === current ? ' on' : ''}` },
        choose ? h('button', { type: 'button', class: 'frame', onclick: () => choose(p), 'aria-label': `Use ${name}` }, pic) : h('div', { class: 'frame' }, pic),
        h('div', { class: 'cap' }, h('span', { title: p }, name), h('small', {}, fresh ? 'Not published yet' : uses.length ? `Used in ${uses.length === 1 ? '1 place' : `${uses.length} places`}` : 'Not used')),
        !choose && h('div', { class: 'capact' },
          h('button', { type: 'button', class: 'plain small', onclick: async () => { await navigator.clipboard.writeText(p); toast('Address copied. Paste it into any link box.'); } }, 'Copy address'),
          !uses.length && h('button', { type: 'button', class: 'plain small', onclick: async () => {
            if (!(await ask('Delete this file?', `${name} will be removed from the website when you next publish.`, 'Delete', true))) return;
            const live = state.media.some((m) => m.path === p);
            await api('DELETE', `media?path=${encodeURIComponent(p)}${live ? '&live=1' : ''}`);
            if (live) state.draftMedia[p] = { remove: true }; else delete state.draftMedia[p];
            emit('media'); draw();
          } }, 'Delete')));
      return card;
    }), ...(shown.length ? [] : [h('p', { class: 'empty' }, 'Nothing here.')]));
  };
  draw();
  const box = h('div', { class: 'library', ondragover: (e) => { e.preventDefault(); box.classList.add('drop'); }, ondragleave: () => box.classList.remove('drop'), ondrop: (e) => { e.preventDefault(); box.classList.remove('drop'); take([...e.dataTransfer.files]); } },
    h('div', { class: 'libbar' },
      h('button', { type: 'button', class: 'main', onclick: () => input.click() }, icon('plus', 16), choose ? 'Upload a picture' : 'Upload files'),
      h('input', { type: 'search', placeholder: 'Search by name', 'aria-label': 'Search pictures', oninput: (e) => { query = e.target.value; draw(); } }),
      !choose && h('select', { 'aria-label': 'Show', onchange: (e) => { filter = e.target.value; draw(); } }, h('option', { value: 'all' }, 'All files'), h('option', { value: 'unused' }, 'Not used anywhere')), input),
    h('p', { class: 'help' }, 'You can also drop files here. Large photos are made smaller automatically.'), grid);
  return box;
}

export const pickMedia = (current) => new Promise((done) => {
  let picked = null;
  const el = dialog({ title: 'Choose a picture', wide: true, body: library({ current, choose: (p) => { picked = p; el.close(); } }) });
  el.addEventListener('close', () => done(picked));
});
