import { describe, expect, test } from 'vitest';
import { findDuplicates, findExact, mergeSources } from '../src/core/duplicates';
import { makeBackup, readBackup, toBibtex, toMarkdown, toRis } from '../src/core/export';
import { parseAuthor, parseDate, readPage, type RawPage } from '../src/core/metadata';
import { parseTags, searchSources } from '../src/core/search';
import { cleanDoi, cleanUrl, urlKey } from '../src/core/url';
import { source } from './factory';

const raw = (over: Partial<RawPage> = {}): RawPage => ({ url: 'https://site.example/post/1', title: 'Tab title', canonical: '', metas: [], jsonLd: [], selection: '', ...over });

describe('addresses', () => {
  test('tracking codes and section links are removed, real parameters stay', () => {
    expect(cleanUrl('https://a.com/p?utm_source=x&id=7&fbclid=1#part')).toBe('https://a.com/p?id=7');
    expect(cleanUrl('https://a.com/#/route')).toBe('https://a.com/#/route');
    expect(cleanUrl('javascript:alert(1)')).toBe('');
    expect(cleanUrl('https://user:pass@a.com/')).toBe('https://a.com/');
  });
  test('the same page has the same key', () => {
    const keys = ['https://www.a.com/p/', 'http://a.com/p?utm_medium=q', 'https://m.a.com/p/index.html', 'https://a.com/p#x'].map(urlKey);
    expect(new Set(keys).size).toBe(1);
    expect(urlKey('https://a.com/p?id=1')).not.toBe(urlKey('https://a.com/p?id=2'));
  });
  test('DOIs are found inside links', () => {
    expect(cleanDoi('https://doi.org/10.1000/xyz123.')).toBe('10.1000/xyz123');
    expect(cleanDoi('no doi')).toBe('');
  });
});

describe('metadata', () => {
  test.each([
    ['Ada Lovelace', 'Lovelace', 'Ada'], ['Lovelace, Ada', 'Lovelace', 'Ada'], ['By Ludwig van Beethoven', 'van Beethoven', 'Ludwig'], ['BBC News', 'BBC News', ''],
    ['Plato', 'Plato', ''], ['Martin Luther King Jr.', 'Martin Luther King Jr.', ''], ['Stanford University', 'Stanford University', ''],
  ])('author %s', (input, family, given) => expect(parseAuthor(input)).toEqual({ family, given }));
  test('things that are not names are ignored', () => {
    for (const bad of ['', 'https://facebook.com/x', '@handle', 'a@b.com']) expect(parseAuthor(bad)).toBeNull();
  });
  test.each([
    ['2024-03-05T23:30:00-08:00', 2024, 3, 5], ['2024/3', 2024, 3, null], ['1999', 1999, null, null], ['March 5, 2024', 2024, 3, 5], ['5 Sept 2024', 2024, 9, 5], ['20240305', 2024, 3, 5],
    ['03/04/2024', 2024, null, null], ['2024-02-31', 2024, 2, null],
  ])('date %s', (input, year, month, day) => expect(parseDate(input)).toEqual({ year, month, day }));
  test('nonsense is not a date', () => { for (const bad of ['', 'yesterday', '12', '0000-01-01']) expect(parseDate(bad)).toBeNull(); });

  test('scholarly tags win for a journal article', () => {
    const p = readPage(raw({ metas: [['citation_title', 'Real title'], ['citation_author', 'Smith, Jo'], ['citation_author', 'Ann Lee'], ['citation_journal_title', 'Nature'], ['citation_volume', '5'], ['citation_firstpage', '10'], ['citation_lastpage', '19'], ['citation_doi', 'doi:10.1/2'], ['citation_doi', '10.1038/abc'], ['citation_publication_date', '2020/07/01'], ['og:title', 'Social title']] }));
    expect(p).toMatchObject({ kind: 'journal', title: 'Real title', authors: [{ family: 'Smith', given: 'Jo' }, { family: 'Lee', given: 'Ann' }], container: 'Nature', pages: '10–19', published: { year: 2020, month: 7, day: 1 } });
  });
  test('structured data inside a graph is read, and broken blocks are skipped', () => {
    const p = readPage(raw({ jsonLd: ['{broken', JSON.stringify({ '@graph': [{ '@type': 'WebSite', name: 'X' }, { '@type': ['NewsArticle'], headline: 'Head', author: [{ '@type': 'Person', name: 'Bo Diaz' }, { '@type': 'Organization', name: 'Data Desk' }], datePublished: '2021-01-02', publisher: { name: 'The Paper' } }] })] }));
    expect(p).toMatchObject({ kind: 'article', title: 'Head', authors: [{ family: 'Diaz', given: 'Bo' }, { family: 'Data Desk', given: '' }], container: 'The Paper', published: { year: 2021, month: 1, day: 2 } });
  });
  test('a bare page yields a title and address, and nothing made up', () => {
    expect(readPage(raw())).toMatchObject({ title: 'Tab title', url: 'https://site.example/post/1', authors: [], published: null, container: '', publisher: '', doi: '' });
  });
  test('a canonical link to the home page or another site is not trusted', () => {
    expect(readPage(raw({ canonical: 'https://site.example/' })).url).toBe('https://site.example/post/1');
    expect(readPage(raw({ canonical: 'https://other.example/post/1' })).url).toBe('https://site.example/post/1');
    expect(readPage(raw({ canonical: 'https://site.example/post/one' })).url).toBe('https://site.example/post/one');
  });
  test('hostile structured data cannot break it', () => {
    for (const bad of ['null', '[[[[[[]]]]]]', '{"@type":"Article","author":{"name":{}},"headline":5}', '{"@graph":7}']) expect(readPage(raw({ jsonLd: [bad] })).title).toBe('Tab title');
  });
});

describe('duplicates', () => {
  test('address or DOI is an exact match', () => {
    const list = [source({ url: 'https://a.com/x' }), source({ url: '', doi: '10.1000/AB' })];
    expect(findExact(list, { url: 'http://www.a.com/x/?utm_source=q', doi: '' })).toBe(list[0]);
    expect(findExact(list, { url: 'https://b.com', doi: '10.1000/ab' })).toBe(list[1]);
    expect(findExact(list, { url: '', doi: '' })).toBeUndefined();
  });
  test('similar titles are suggested, short ones are not', () => {
    const groups = findDuplicates([source({ title: 'Why the sky is blue!', url: 'https://a.com/1' }), source({ title: 'Why The Sky Is Blue', url: 'https://a.com/2' }), source({ title: 'Home', url: 'https://a.com/3' }), source({ title: 'Home', url: 'https://a.com/4' })]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.reason).toBe('Same title on the same website');
  });
  test('merging loses nothing', () => {
    const m = mergeSources(source({ notes: 'one', tags: ['a'], title: 'Keep' }), source({ notes: 'two', tags: ['b'], title: 'Other', publisher: 'P', starred: true }), 99);
    expect(m).toMatchObject({ title: 'Keep', notes: 'one\n\ntwo', tags: ['a', 'b'], publisher: 'P', starred: true, updatedAt: 99 });
  });
});

test('search needs every word, ignores accents, and looks inside highlights', () => {
  const s = source({ title: 'Café culture', tags: ['paris'] });
  const h = [{ id: 'h', sourceId: s.id, text: 'espresso machine', note: '', createdAt: 0 }];
  expect(searchSources([s], h, 'cafe ESPRESSO #paris')).toEqual([s]);
  expect(searchSources([s], h, 'cafe tea')).toEqual([]);
  expect(parseTags(' #Bio, chapter 2,, bio')).toEqual(['bio', 'chapter 2']);
});

describe('exports', () => {
  const s = source({ kind: 'journal', title: 'Cost & {effect}', authors: [{ family: 'Smith', given: 'Jo' }, { family: 'NASA', given: '' }], published: { year: 2020, month: 7, day: null }, container: 'Nature', pages: '1–9', tags: ['t'] });
  test('BibTeX escapes text, protects organisations, and keys are unique', () => {
    const out = toBibtex([s, s]);
    expect(out).toContain('author = {Smith, Jo and {NASA}}');
    expect(out).toContain('title = {{Cost \\& effect}}');
    expect(out).toContain('pages = {1--9}');
    expect(out.match(/@article\{(\w+),/g)).toEqual(['@article{smith2020cost,', '@article{smith2020costb,']);
  });
  test('RIS and Markdown', () => {
    expect(toRis([s])).toContain('TY  - JOUR\r\nTI  - Cost & {effect}\r\nAU  - Smith, Jo\r\nAU  - NASA\r\nPY  - 2020\r\nDA  - 2020/07');
    expect(toMarkdown('My *set*', [s], [{ id: 'h', sourceId: s.id, text: 'a\nb', note: 'n', createdAt: 0 }], 'apa')).toMatch(/# My \\\*set\\\*[\s\S]*> a\n> b\n\nn/);
  });
  test('backups round trip, and loose ends are repaired', () => {
    const library = { sources: [{ ...s, collectionId: 'gone' }], highlights: [{ id: 'h', sourceId: 'gone', text: 'x', note: '', createdAt: 0 }], collections: [{ id: 'c', name: 'C', projectId: 'gone', createdAt: 0 }], projects: [] };
    const back = readBackup(JSON.stringify(makeBackup(library, 0)));
    expect(back.sources[0]).toEqual({ ...s, collectionId: null });
    expect(back.highlights).toEqual([]);
    expect(back.collections[0]!.projectId).toBeNull();
    for (const bad of ['', '{}', '{"app":"focusflow","version":1}']) expect(() => readBackup(bad)).toThrow('not a SourceBox backup');
    expect(() => readBackup(JSON.stringify(makeBackup({ ...library, sources: [{ ...s, url: 'javascript:alert(1)' }] }, 0)))).toThrow();
  });
});
