// Temporary: removes the one test application from the preview's storage. Deleted in the next commit.
import { openStore } from '../lib/store.mjs';
import { branchName } from '../lib/content.mjs';
export const config = { path: '/forms/tidy-test' };
export default async () => {
  const store = openStore(branchName());
  let removed = 0, others = 0;
  for (const prefix of ['app/new/', 'app/read/', 'app/old/']) for (const key of await store.list(prefix)) {
    const { value } = await store.getJSON(key);
    if (value?.email !== 'test@example.com' || value.name !== 'TEST, please delete') { others++; continue; }
    for (const n of value.files.keys()) await store.remove(`app/file/${value.id}-${n}`);
    await store.remove(key); removed++;
  }
  if (!others) await store.remove('app-limits');
  return Response.json({ removed, others, left: (await store.list('app')).length });
};
