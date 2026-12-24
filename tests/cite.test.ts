import { describe, expect, test } from 'vitest';
import { bibliography, citationHtml, citationText, cite, type Style } from '../src/core/cite';
import type { Source } from '../src/core/schema';
import { source } from './factory';

const text = (s: Source, style: Style) => citationText(cite(s, style));
const html = (s: Source, style: Style) => citationHtml(cite(s, style));
const people = (n: number) => Array.from({ length: n }, (_, i) => ({ family: `Name${i + 1}`, given: 'Ann Bo' }));

const journal = source({
  kind: 'journal', title: 'Ambient noise and learning', authors: [{ family: 'Grady', given: 'Jennifer S.' }, { family: 'Her', given: 'Moua' }], published: { year: 2019, month: 6, day: null },
  container: 'Psychology of Media', volume: '8', issue: '3', pages: '207–217', doi: '10.1037/ppm0000185', url: 'https://example.com/x',
});
const web = source({ title: 'Climate basics', authors: [{ family: 'Price', given: 'Dana' }], published: { year: 2024, month: 3, day: 5 }, container: 'Earth Guide', url: 'https://www.earth.example/basics' });
const book = source({ kind: 'book', title: 'The Long Road', authors: [{ family: 'Okoro', given: 'Ben' }], published: { year: 2018, month: null, day: null }, publisher: 'Hill Press', url: '' });
const news = source({ kind: 'article', title: 'Will It Rain?', authors: [{ family: 'Lee', given: 'Sam' }], published: { year: 2023, month: 9, day: 12 }, container: 'The Daily', url: 'https://daily.example/rain' });

describe('APA 7', () => {
  test('journal article', () => {
    expect(html(journal, 'apa')).toBe('Grady, J. S., &amp; Her, M. (2019). Ambient noise and learning. <i>Psychology of Media</i>, <i>8</i>(3), 207–217. https://doi.org/10.1037/ppm0000185');
    expect(cite(journal, 'apa').inText).toBe('(Grady & Her, 2019)');
  });
  test('web page', () => expect(html(web, 'apa')).toBe('Price, D. (2024, March 5). <i>Climate basics</i>. Earth Guide. https://www.earth.example/basics'));
  test('news article', () => expect(html(news, 'apa')).toBe('Lee, S. (2023, September 12). Will It Rain? <i>The Daily</i>. https://daily.example/rain'));
  test('book', () => expect(html(book, 'apa')).toBe('Okoro, B. (2018). <i>The Long Road</i>. Hill Press.'));
  test('no author puts the title first, no date says n.d.', () => {
    const s = source({ title: 'Lost page', container: 'Site', url: 'https://a.example/' });
    expect(text(s, 'apa')).toBe('Lost page. (n.d.). Site. https://a.example/');
    expect(cite(s, 'apa').inText).toBe('(Lost page, n.d.)');
  });
  test('an organisation is not repeated as the site', () => {
    const s = source({ title: 'Vaccines', authors: [{ family: 'World Health Organization', given: '' }], published: { year: 2022, month: null, day: null }, container: 'World Health Organization', url: 'https://who.example/v' });
    expect(text(s, 'apa')).toBe('World Health Organization. (2022). Vaccines. https://who.example/v');
  });
  test('author limits', () => {
    expect(text(source({ authors: people(3) }), 'apa')).toMatch(/^Name1, A\. B\., Name2, A\. B\., & Name3, A\. B\. \(n\.d\.\)/);
    const many = text(source({ authors: people(22) }), 'apa');
    expect(many).toContain('Name19, A. B., . . . Name22, A. B.');
    expect(many).not.toContain('Name20');
    expect(cite(source({ authors: people(3) }), 'apa').inText).toBe('(Name1 et al., n.d.)');
  });
  test('initials keep hyphens and accents', () => expect(text(source({ authors: [{ family: 'Sartre', given: 'Jean-Paul Édouard' }] }), 'apa')).toMatch(/^Sartre, J\.-P\. É\./));
});

describe('MLA 9', () => {
  test('journal article', () => {
    expect(html(journal, 'mla')).toBe('Grady, Jennifer S., and Moua Her. “Ambient noise and learning.” <i>Psychology of Media</i>, vol. 8, no. 3, 2019, pp. 207–217, https://doi.org/10.1037/ppm0000185.');
    expect(cite(journal, 'mla').inText).toBe('(Grady and Her)');
  });
  test('web page', () => expect(html(web, 'mla')).toBe('Price, Dana. “Climate basics.” <i>Earth Guide</i>, 5 Mar. 2024, www.earth.example/basics.'));
  test('a question mark is not followed by a full stop', () => expect(text(news, 'mla')).toBe('Lee, Sam. “Will It Rain?” The Daily, 12 Sept. 2023, daily.example/rain.'));
  test('book', () => expect(html(book, 'mla')).toBe('Okoro, Ben. <i>The Long Road</i>. Hill Press, 2018.'));
  test('no date adds the access date; three authors become et al.', () => {
    expect(text(source({ title: 'X y', container: 'Site', authors: people(3), url: 'https://a.example/' }), 'mla')).toBe('Name1, Ann Bo, et al. “X y.” Site, a.example/. Accessed 24 Dec. 2026.');
  });
  test('quotes inside a title become single', () => expect(text(source({ title: 'Why "free" is not', container: 'S' }), 'mla')).toContain('“Why ‘free’ is not.”'));
});

describe('Chicago 17', () => {
  test('journal article', () => expect(html(journal, 'chicago')).toBe('Grady, Jennifer S., and Moua Her. “Ambient noise and learning.” <i>Psychology of Media</i> 8, no. 3 (2019): 207–217. https://doi.org/10.1037/ppm0000185.'));
  test('web page', () => expect(html(web, 'chicago')).toBe('Price, Dana. “Climate basics.” Earth Guide. March 5, 2024. https://www.earth.example/basics.'));
  test('news article', () => expect(html(news, 'chicago')).toBe('Lee, Sam. “Will It Rain?” <i>The Daily</i>, September 12, 2023. https://daily.example/rain.'));
  test('book', () => expect(html(book, 'chicago')).toBe('Okoro, Ben. <i>The Long Road</i>. Hill Press, 2018.'));
  test('no date uses the access date', () => expect(text(source({ title: 'P', container: 'Site', url: 'https://a.example/' }), 'chicago')).toBe('“P.” Site. Accessed December 24, 2026. https://a.example/.'));
});

describe('missing details', () => {
  test('are listed, and never invented', () => {
    expect(cite(source({ title: 'T' }), 'apa').missing).toEqual(['author', 'publication date', 'website name']);
    expect(cite(source({ kind: 'journal' }), 'mla').missing).toEqual(['author', 'publication date', 'journal name', 'volume', 'pages or DOI']);
    expect(cite(book, 'apa').missing).toEqual([]);
    for (const style of ['apa', 'mla', 'chicago'] as const) {
      const out = text(source({ title: '', url: '' }), style);
      expect(out).toContain('[title missing]');
      expect(out).not.toMatch(/undefined|null|unknown|anonymous| {2}|\.\.|, ,/i);
    }
  });
  test('no combination of gaps leaves broken punctuation', () => {
    const parts: Partial<Source>[] = [{ authors: people(1) }, { published: { year: 2020, month: 2, day: null } }, { container: 'Site' }, { publisher: 'Pub' }, { volume: '4' }, { issue: '2' }, { pages: '1–9' }, { doi: '10.1000/x' }];
    for (const kind of ['webpage', 'article', 'journal', 'book', 'report', 'video'] as const) {
      for (let mask = 0; mask < 256; mask++) {
        const s = source({ kind, title: 'Name of it', ...Object.assign({}, ...parts.filter((_, i) => mask & (1 << i))) as Partial<Source> });
        for (const style of ['apa', 'mla', 'chicago'] as const) {
          const out = text(s, style);
          expect(out, `${kind} ${mask} ${style}`).not.toMatch(/\s{2}|\s[,.;:]|\.\.|,,|, ?\.|\(\)|^\s|\s$|[,(]$/);
        }
      }
    }
  });
  test('HTML from a page title is escaped', () => expect(html(source({ title: '<img src=x onerror=alert(1)>' }), 'apa')).toContain('&lt;img'));
});

test('a bibliography is alphabetical and ignores a leading "The"', () => {
  const list = bibliography([source({ title: 'The Apple' }), source({ title: 'Zoo', authors: [{ family: 'Adams', given: 'A' }] }), source({ title: 'Berry' })], 'mla').map(citationText);
  expect(list.map((t) => t.slice(0, 6))).toEqual(['Adams,', '“The A', '“Berry']);
});
