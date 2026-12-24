import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { findExact, mergeSources } from '../core/duplicates';
import type { PageDetails } from '../core/metadata';
import { collectionSchema, highlightSchema, projectSchema, sourceSchema, UserError, type Collection, type Highlight, type Library, type Project, type Source } from '../core/schema';

interface Schema extends DBSchema {
  sources: { key: string; value: Source };
  highlights: { key: string; value: Highlight; indexes: { bySource: string } };
  collections: { key: string; value: Collection };
  projects: { key: string; value: Project };
}
const STORES = ['sources', 'highlights', 'collections', 'projects'] as const;

let opened: Promise<IDBPDatabase<Schema>> | null = null;
function db(): Promise<IDBPDatabase<Schema>> {
  opened ??= openDB<Schema>('sourcebox', 1, {
    upgrade(d) {
      d.createObjectStore('sources', { keyPath: 'id' });
      d.createObjectStore('highlights', { keyPath: 'id' }).createIndex('bySource', 'sourceId');
      d.createObjectStore('collections', { keyPath: 'id' });
      d.createObjectStore('projects', { keyPath: 'id' });
    },
    // Lets a newer version of the extension upgrade while an old page is still open.
    blocking: () => { void opened?.then((d) => d.close()); opened = null; },
    terminated: () => { opened = null; },
  });
  return opened;
}

// The popup, the library and the service worker all write. Each tells the others to look again.
const channel = new BroadcastChannel('sourcebox');
const local = new Set<() => void>();
function changed() {
  channel.postMessage('changed');
  local.forEach((f) => f());
}
export function onChange(listener: () => void): () => void {
  channel.addEventListener('message', listener);
  local.add(listener);
  return () => { channel.removeEventListener('message', listener); local.delete(listener); };
}

export async function loadLibrary(): Promise<Library> {
  const tx = (await db()).transaction(STORES);
  const [sources, highlights, collections, projects] = await Promise.all([tx.objectStore('sources').getAll(), tx.objectStore('highlights').getAll(), tx.objectStore('collections').getAll(), tx.objectStore('projects').getAll()]);
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  return { sources: sources.sort((a, b) => b.createdAt - a.createdAt), highlights: highlights.sort((a, b) => a.createdAt - b.createdAt), collections: collections.sort(byName), projects: projects.sort(byName) };
}

export interface SaveResult {
  source: Source;
  existed: boolean;
  highlight: Highlight | null;
}

/** Saves a page, or finds the copy that is already there. One transaction, so a double click cannot save twice. */
export async function savePage(page: PageDetails, selection: string, now = Date.now()): Promise<SaveResult> {
  if (!page.url) throw new UserError('Only normal web pages can be saved.');
  const tx = (await db()).transaction(['sources', 'highlights'], 'readwrite');
  const existing = findExact(await tx.objectStore('sources').getAll(), page);
  const source = existing ?? sourceSchema.parse({ ...page, id: crypto.randomUUID(), notes: '', tags: [], collectionId: null, starred: false, accessedAt: now, createdAt: now, updatedAt: now });
  if (!existing) await tx.objectStore('sources').add(source);
  const highlight = selection.trim() ? await putHighlight(tx.objectStore('highlights'), source.id, selection, now) : null;
  await tx.done;
  changed();
  return { source, existed: existing !== undefined, highlight };
}

interface HighlightStore {
  index: (name: 'bySource') => { getAll: (id: string) => Promise<Highlight[]> };
  add: (h: Highlight) => Promise<string>;
}
async function putHighlight(store: HighlightStore, sourceId: string, text: string, now: number): Promise<Highlight> {
  const trimmed = text.trim().slice(0, 20_000).trim();
  const same = (await store.index('bySource').getAll(sourceId)).find((h) => h.text === trimmed);
  if (same) return same;
  const highlight = highlightSchema.parse({ id: crypto.randomUUID(), sourceId, text: trimmed, note: '', createdAt: now });
  await store.add(highlight);
  return highlight;
}

export async function updateSource(id: string, patch: Partial<Omit<Source, 'id' | 'createdAt' | 'updatedAt'>>): Promise<void> {
  const tx = (await db()).transaction('sources', 'readwrite');
  const current = await tx.store.get(id);
  if (!current) throw new UserError('This source was deleted.');
  const next = sourceSchema.safeParse({ ...current, ...patch, updatedAt: Date.now() });
  if (!next.success) {
    tx.abort();
    await tx.done.catch(() => undefined);
    throw new UserError(next.error.issues[0]?.path[0] === 'url' ? 'Use a full web address that starts with https://' : (next.error.issues[0]?.message ?? 'That is not valid'));
  }
  await tx.store.put(next.data);
  await tx.done;
  changed();
}

export async function addSource(now = Date.now()): Promise<string> {
  const source: Source = { id: crypto.randomUUID(), url: '', title: '', kind: 'book', authors: [], published: null, container: '', publisher: '', volume: '', issue: '', pages: '', doi: '', description: '', notes: '', tags: [], collectionId: null, starred: false, accessedAt: now, createdAt: now, updatedAt: now };
  await (await db()).add('sources', source);
  changed();
  return source.id;
}

/** Removes a source and its highlights, and returns a function that puts them back. */
export async function deleteSource(id: string): Promise<() => Promise<void>> {
  const tx = (await db()).transaction(['sources', 'highlights'], 'readwrite');
  const source = await tx.objectStore('sources').get(id);
  const highlights = await tx.objectStore('highlights').index('bySource').getAll(id);
  await tx.objectStore('sources').delete(id);
  for (const h of highlights) await tx.objectStore('highlights').delete(h.id);
  await tx.done;
  changed();
  return async () => {
    if (!source) return;
    const undo = (await db()).transaction(['sources', 'highlights'], 'readwrite');
    await undo.objectStore('sources').put(source);
    for (const h of highlights) await undo.objectStore('highlights').put(h);
    await undo.done;
    changed();
  };
}

export async function mergeInto(keepId: string, otherIds: string[]): Promise<void> {
  const tx = (await db()).transaction(['sources', 'highlights'], 'readwrite');
  let keep = await tx.objectStore('sources').get(keepId);
  if (!keep) throw new UserError('This source was deleted.');
  for (const id of otherIds) {
    const other = await tx.objectStore('sources').get(id);
    if (!other || id === keepId) continue;
    keep = mergeSources(keep, other, Date.now());
    for (const h of await tx.objectStore('highlights').index('bySource').getAll(id)) await tx.objectStore('highlights').put({ ...h, sourceId: keepId });
    await tx.objectStore('sources').delete(id);
  }
  await tx.objectStore('sources').put(keep);
  await tx.done;
  changed();
}

export async function saveHighlightNote(id: string, note: string): Promise<void> {
  const d = await db();
  const h = await d.get('highlights', id);
  if (h) await d.put('highlights', { ...h, note: note.slice(0, 5000) });
  changed();
}
export async function deleteHighlight(id: string): Promise<void> {
  await (await db()).delete('highlights', id);
  changed();
}

function named<T>(result: { success: true; data: T } | { success: false; error: { issues: { message: string }[] } }): T {
  if (!result.success) throw new UserError(result.error.issues[0]?.message ?? 'That is not valid');
  return result.data;
}
export async function saveProject(name: string, id: string = crypto.randomUUID()): Promise<string> {
  const d = await db();
  await d.put('projects', named(projectSchema.safeParse({ id, name, createdAt: (await d.get('projects', id))?.createdAt ?? Date.now() })));
  changed();
  return id;
}
export async function saveCollection(input: { name: string; projectId: string | null; id?: string }): Promise<string> {
  const d = await db();
  const id = input.id ?? crypto.randomUUID();
  await d.put('collections', named(collectionSchema.safeParse({ ...input, id, createdAt: (await d.get('collections', id))?.createdAt ?? Date.now() })));
  changed();
  return id;
}

/** Deleting a collection never deletes research. Its sources go back to the inbox. */
export async function deleteCollection(id: string): Promise<void> {
  const tx = (await db()).transaction(['sources', 'collections'], 'readwrite');
  for (const s of await tx.objectStore('sources').getAll()) if (s.collectionId === id) await tx.objectStore('sources').put({ ...s, collectionId: null });
  await tx.objectStore('collections').delete(id);
  await tx.done;
  changed();
}
export async function deleteProject(id: string): Promise<void> {
  const tx = (await db()).transaction(['collections', 'projects'], 'readwrite');
  for (const c of await tx.objectStore('collections').getAll()) if (c.projectId === id) await tx.objectStore('collections').put({ ...c, projectId: null });
  await tx.objectStore('projects').delete(id);
  await tx.done;
  changed();
}

/** Adds a backup to what is already here. Nothing is deleted, and the newer copy of a source wins. */
export async function importLibrary(library: Library): Promise<{ added: number; updated: number }> {
  const tx = (await db()).transaction(STORES, 'readwrite');
  let added = 0;
  let updated = 0;
  for (const p of library.projects) if (!(await tx.objectStore('projects').get(p.id))) await tx.objectStore('projects').put(p);
  for (const c of library.collections) if (!(await tx.objectStore('collections').get(c.id))) await tx.objectStore('collections').put(c);
  for (const s of library.sources) {
    const mine = await tx.objectStore('sources').get(s.id);
    if (mine && mine.updatedAt >= s.updatedAt) continue;
    await tx.objectStore('sources').put(s);
    if (mine) updated++;
    else added++;
  }
  for (const h of library.highlights) if (!(await tx.objectStore('highlights').get(h.id))) await tx.objectStore('highlights').put(h);
  await tx.done;
  changed();
  return { added, updated };
}
