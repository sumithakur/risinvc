// Where drafts live between publishes. On Netlify this is Netlify Blobs;
// on our own server or a computer it is a folder (.editor-data).
import { getStore } from '@netlify/blobs';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const clean = (s) => s.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 60);

export function openStore(branch) {
  return process.env.EDITOR_LOCAL_STORE ? localStore(path.join(process.env.EDITOR_LOCAL_STORE, clean(branch))) : blobStore(`editor-${clean(branch)}`);
}

function blobStore(name) {
  const store = getStore({ name, consistency: 'strong' });
  return {
    async getJSON(key) {
      const r = await store.getWithMetadata(key, { type: 'json' });
      return r ? { value: r.data, etag: r.etag } : { value: null, etag: null };
    },
    /** Writes only if nobody else changed the value since it was read. */
    async setJSON(key, value, etag) {
      const r = await store.setJSON(key, value, etag === undefined ? {} : etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
      return r?.modified !== false;
    },
    async getBytes(key) { const r = await store.get(key, { type: 'arrayBuffer' }); return r ? Buffer.from(r) : null; },
    async setBytes(key, bytes) { await store.set(key, new Blob([bytes])); },
    async remove(key) { await store.delete(key); },
    async list(prefix) { return (await store.list({ prefix })).blobs.map((b) => b.key); },
  };
}

function localStore(dir) {
  const file = (key) => path.join(dir, encodeURIComponent(key));
  const read = async (key) => readFile(file(key)).catch(() => null);
  const tag = (b) => createHash('sha1').update(b).digest('hex');
  return {
    async getJSON(key) { const b = await read(key); return b ? { value: JSON.parse(b), etag: tag(b) } : { value: null, etag: null }; },
    async setJSON(key, value, etag) {
      const b = await read(key);
      if (etag !== undefined && (b ? tag(b) : null) !== etag) return false;
      await mkdir(dir, { recursive: true });
      await writeFile(file(key), JSON.stringify(value));
      return true;
    },
    getBytes: read,
    async setBytes(key, bytes) { await mkdir(dir, { recursive: true }); await writeFile(file(key), bytes); },
    async remove(key) { await rm(file(key), { force: true }); },
    async list(prefix) { return (await readdir(dir).catch(() => [])).map(decodeURIComponent).filter((k) => k.startsWith(prefix)); },
  };
}

/** Read, change and write a value safely when two people save at once. */
export async function update(store, key, change) {
  for (let i = 0; i < 6; i++) {
    const { value, etag } = await store.getJSON(key);
    const next = change(value);
    if (next === undefined) return value;
    if (await store.setJSON(key, next, etag)) return next;
    await new Promise((r) => setTimeout(r, 60 * (i + 1)));
  }
  throw Object.assign(new Error('Someone else is saving at the same moment. Please try again.'), { status: 409 });
}
