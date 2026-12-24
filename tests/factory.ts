import type { Source } from '../src/core/schema';

let n = 0;
export const source = (over: Partial<Source> = {}): Source => ({
  id: `s${++n}`, url: 'https://example.com/a', title: 'A title', kind: 'webpage', authors: [], published: null, container: '', publisher: '', volume: '', issue: '', pages: '', doi: '',
  description: '', notes: '', tags: [], collectionId: null, starred: false, accessedAt: new Date(2026, 11, 24, 12).getTime(), createdAt: n, updatedAt: n, ...over,
});
