import type { Highlight, Library, Source } from './schema';

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');

/** Every word must appear somewhere in the source, its notes, its tags or its highlights. */
export function searchSources(sources: Source[], highlights: Highlight[], query: string): Source[] {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return sources;
  const quotes = Map.groupBy(highlights, (h) => h.sourceId);
  return sources.filter((s) => {
    const text = fold([s.title, s.authors.map((a) => `${a.given} ${a.family}`).join(' '), s.container, s.publisher, s.description, s.notes, s.tags.map((t) => `#${t}`).join(' '), s.url, s.doi, s.published?.year,
      ...(quotes.get(s.id) ?? []).map((h) => `${h.text} ${h.note}`)].join('\n'));
    return terms.every((t) => text.includes(t));
  });
}

export type View =
  | { type: 'all' | 'inbox' | 'starred' | 'duplicates' }
  | { type: 'collection' | 'project' | 'tag'; id: string };

export function sourcesIn(library: Library, view: View): Source[] {
  const { sources, collections } = library;
  switch (view.type) {
    case 'inbox': return sources.filter((s) => s.collectionId === null);
    case 'starred': return sources.filter((s) => s.starred);
    case 'collection': return sources.filter((s) => s.collectionId === view.id);
    case 'project': {
      const inside = new Set(collections.filter((c) => c.projectId === view.id).map((c) => c.id));
      return sources.filter((s) => s.collectionId !== null && inside.has(s.collectionId));
    }
    case 'tag': return sources.filter((s) => s.tags.includes(view.id));
    default: return sources;
  }
}

export function parseTags(text: string): string[] {
  return [...new Set(text.split(',').map((t) => t.trim().replace(/^#/, '').toLowerCase().slice(0, 60)).filter(Boolean))].slice(0, 50);
}
