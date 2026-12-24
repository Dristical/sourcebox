import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { readPage } from '../src/core/metadata';
import { deleteCollection, deleteSource, importLibrary, loadLibrary, mergeInto, saveCollection, savePage, updateSource } from '../src/data/db';

const page = (path: string) => readPage({ url: `https://a.example/${path}`, title: path, canonical: '', metas: [], jsonLd: [], selection: '' });

test('saving, highlighting, organising, merging, deleting and importing', async () => {
  const [a, b] = await Promise.all([savePage(page('one'), ''), savePage(page('one'), '  a quote ')]);
  expect([a.existed, b.existed]).toEqual([false, true]);
  await savePage(page('one'), 'a quote');
  expect((await loadLibrary()).highlights.map((h) => h.text)).toEqual(['a quote']);

  const c = await saveCollection({ name: ' Essay ', projectId: null });
  await updateSource(a.source.id, { collectionId: c, notes: 'mine' });
  await expect(updateSource(a.source.id, { url: 'nope' })).rejects.toThrow('full web address');
  await expect(saveCollection({ name: '  ', projectId: null })).rejects.toThrow('Give it a name');
  expect((await loadLibrary()).sources[0]!.url).toBe('https://a.example/one');

  const two = await savePage(page('two'), 'another quote');
  await mergeInto(a.source.id, [two.source.id]);
  let library = await loadLibrary();
  expect(library.sources).toHaveLength(1);
  expect(library.highlights.map((h) => h.sourceId)).toEqual([a.source.id, a.source.id]);

  await deleteCollection(c);
  expect((await loadLibrary()).sources[0]).toMatchObject({ collectionId: null, notes: 'mine' });

  library = await loadLibrary();
  const undo = await deleteSource(a.source.id);
  expect((await loadLibrary()).highlights).toEqual([]);
  await undo();
  expect(await loadLibrary()).toEqual(library);

  const older = { ...library, sources: [{ ...library.sources[0]!, notes: 'old copy', updatedAt: 1 }, { ...library.sources[0]!, id: 'new', url: 'https://b.example/' }] };
  expect(await importLibrary(older)).toEqual({ added: 1, updated: 0 });
  expect((await loadLibrary()).sources.find((s) => s.id === a.source.id)!.notes).toBe('mine');
});
