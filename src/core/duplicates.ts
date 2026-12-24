import type { Source } from './schema';
import { hostOf, urlKey } from './url';

const words = (title: string) => title.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The same page or the same DOI. Safe to treat as already saved. */
export function findExact<T extends Pick<Source, 'url' | 'doi'>>(sources: T[], candidate: Pick<Source, 'url' | 'doi'>): T | undefined {
  const key = urlKey(candidate.url);
  const doi = candidate.doi.toLowerCase();
  return sources.find((s) => (key !== '' && urlKey(s.url) === key) || (doi !== '' && s.doi.toLowerCase() === doi));
}

export interface DuplicateGroup {
  reason: string;
  sources: Source[];
}

/** Sources worth a second look. Matching titles are only a hint, so the person decides. */
export function findDuplicates(sources: Source[]): DuplicateGroup[] {
  const groups: DuplicateGroup[] = [];
  const taken = new Set<string>();
  const collect = (reason: string, key: (s: Source) => string) => {
    const by = Map.groupBy(sources.filter((s) => !taken.has(s.id)), key);
    for (const [k, group] of by) {
      if (!k || group.length < 2) continue;
      group.forEach((s) => taken.add(s.id));
      groups.push({ reason, sources: [...group].sort((a, b) => a.createdAt - b.createdAt) });
    }
  };
  collect('Same DOI', (s) => s.doi.toLowerCase());
  collect('Same web address', (s) => urlKey(s.url));
  collect('Same title on the same website', (s) => (words(s.title).length >= 12 ? `${words(s.title)}|${hostOf(s.url)}` : ''));
  collect('Same title and author', (s) => (words(s.title).length >= 12 && s.authors[0] ? `${words(s.title)}|${words(s.authors[0].family)}` : ''));
  return groups;
}

/** Combines two sources without losing anything. `keep` wins wherever both have a value. */
export function mergeSources(keep: Source, other: Source, now: number): Source {
  const pick = <K extends keyof Source>(k: K): Source[K] => (keep[k] === '' || keep[k] === null || (Array.isArray(keep[k]) && !(keep[k] as unknown[]).length) ? other[k] : keep[k]);
  const notes = [keep.notes.trim(), other.notes.trim()].filter((n, i, all) => n && all.indexOf(n) === i).join('\n\n');
  return {
    ...keep,
    url: pick('url'), title: pick('title'), authors: pick('authors'), published: pick('published'), container: pick('container'), publisher: pick('publisher'),
    volume: pick('volume'), issue: pick('issue'), pages: pick('pages'), doi: pick('doi'), description: pick('description'), collectionId: pick('collectionId'),
    notes: notes.slice(0, 100_000),
    tags: [...new Set([...keep.tags, ...other.tags])].slice(0, 50),
    starred: keep.starred || other.starred,
    createdAt: Math.min(keep.createdAt, other.createdAt),
    updatedAt: now,
  };
}
