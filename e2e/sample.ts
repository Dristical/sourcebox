import type { Library, Source } from '../src/core/schema';

const DAY = 86_400_000;
const src = (id: string, i: number, over: Partial<Source>): Source => {
  const t = Date.now() - i * DAY;
  return { id, url: `https://example.org/${id}`, title: '', kind: 'webpage', authors: [], published: null, container: '', publisher: '', volume: '', issue: '', pages: '', doi: '', description: '', notes: '', tags: [], collectionId: null, starred: false, accessedAt: t, createdAt: t, updatedAt: t, ...over };
};

/** Invented sources for tests and screenshots. None of these are real publications. */
export const sample: Library = {
  projects: [{ id: 'p1', name: 'Geography coursework', createdAt: 0 }],
  collections: [{ id: 'c1', name: 'River flooding', projectId: 'p1', createdAt: 0 }, { id: 'c2', name: 'City planning', projectId: 'p1', createdAt: 0 }, { id: 'c3', name: 'Reading for fun', projectId: null, createdAt: 0 }],
  sources: [
    src('s1', 0, { title: 'Spring floods and the shape of river valleys', kind: 'journal', authors: [{ family: 'Marsh', given: 'Elena R.' }, { family: 'Okafor', given: 'Daniel' }], published: { year: 2022, month: 4, day: null }, container: 'Journal of River Studies', volume: '14', issue: '2', pages: '88–104', doi: '10.0000/sample.2022.014', description: 'Forty years of gauge readings from three valleys show floods arriving earlier in spring.', tags: ['floods', 'data'], collectionId: 'c1', starred: true, notes: 'Best source for the timing argument. Use the 40-year table in section 2.' }),
    src('s2', 1, { title: 'Town votes to move its high street uphill', kind: 'article', authors: [{ family: 'Price', given: 'Dana' }], published: { year: 2024, month: 3, day: 5 }, container: 'The Valley Post', tags: ['floods', 'case study'], collectionId: 'c1', notes: 'Case study for part 3.' }),
    src('s3', 2, { title: 'How flood maps are made', container: 'Open Rivers', tags: ['maps'], collectionId: 'c1' }),
    src('s4', 3, { title: 'Streets for Water', kind: 'book', authors: [{ family: 'Lindqvist', given: 'Maja' }], published: { year: 2019, month: null, day: null }, publisher: 'Harbour Press', url: '', collectionId: 'c2', tags: ['design'] }),
    src('s5', 5, { title: 'How flood maps are made', container: 'Open Rivers', url: 'https://example.org/s5?page=print', tags: ['maps'] }),
    src('s6', 6, { title: 'A short history of the canal boat', kind: 'video', authors: [{ family: 'Slow Water Films', given: '' }], published: { year: 2021, month: 8, day: 19 }, container: 'VideoSite', collectionId: 'c3' }),
  ],
  highlights: [
    { id: 'h1', sourceId: 's1', text: 'In all three valleys the first flood of the year now arrives eleven days earlier than it did in the 1980s.', note: 'Quote this in the introduction', createdAt: 1 },
    { id: 'h2', sourceId: 's1', text: 'Meanders cut before 1990 have not moved since.', note: '', createdAt: 2 },
  ],
};
