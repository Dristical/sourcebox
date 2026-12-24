import type { Author, Kind, PartialDate } from './schema';
import { cleanDoi, cleanUrl } from './url';

/** What the page capture script hands over: raw text from the page, not yet trusted or interpreted. */
export interface RawPage {
  url: string;
  title: string;
  canonical: string;
  /** Lower-case name or property, and content, in page order. */
  metas: [string, string][];
  jsonLd: string[];
  selection: string;
}

export interface PageDetails {
  url: string;
  title: string;
  kind: Kind;
  authors: Author[];
  published: PartialDate | null;
  container: string;
  publisher: string;
  volume: string;
  issue: string;
  pages: string;
  doi: string;
  description: string;
}

const clean = (s: string, max = 500) => s.replace(/\s+/g, ' ').trim().slice(0, max).trim();

const ORGANISATION = /\b(inc|ltd|llc|staff|team|editors?|university|institute|department|ministry|association|society|agency|news|press|foundation|committee|organi[sz]ation|council|bureau|group|company|office|cent(er|re)|museum|library|service)\b/i;
const PARTICLES = new Set(['van', 'von', 'de', 'del', 'della', 'der', 'den', 'di', 'da', 'dos', 'du', 'la', 'le', 'bin', 'ibn', 'al', 'el', 'ter', 'ten']);
const SUFFIX = /^(jr|sr|ii|iii|iv)\.?$/i;

/** Splits "Ada Lovelace" or "Lovelace, Ada". Anything unclear is kept whole rather than guessed at. */
export function parseAuthor(input: string): Author | null {
  const name = clean(input.replace(/^\s*by\s+/i, ''), 200);
  if (!name || /^(https?:|www\.|@)|\.(com|org|net)\b|[@/|]/i.test(name)) return null;
  const whole = { family: name, given: '' };
  if (ORGANISATION.test(name) || /\d/.test(name)) return whole;
  const comma = name.split(',').map((p) => p.trim());
  if (comma.length === 2 && comma[0] && comma[1]) {
    return SUFFIX.test(comma[1]) ? whole : { family: comma[0], given: comma[1] };
  }
  const words = name.split(' ');
  if (words.length < 2 || words.length > 5 || comma.length > 1 || /\b(and|&)\b/i.test(name)) return whole;
  let start = words.length - 1;
  if (SUFFIX.test(words[start]!)) return whole;
  while (start > 1 && PARTICLES.has(words[start - 1]!.toLowerCase())) start--;
  return { family: words.slice(start).join(' '), given: words.slice(0, start).join(' ') };
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** Reads the date as written. Never shifts it to another time zone or fills in missing parts. */
export function parseDate(input: string): PartialDate | null {
  const text = input.trim();
  const make = (y: string, m?: number | null, d?: number | null): PartialDate | null => {
    const year = Number(y);
    if (year < 1000 || year > 2999) return null;
    const month = m && m >= 1 && m <= 12 ? m : null;
    const day = month && d && d >= 1 && d <= new Date(Date.UTC(year, month, 0)).getUTCDate() ? d : null;
    return { year, month, day };
  };
  const iso = /^(\d{4})(?:[-/](\d{1,2})(?:[-/](\d{1,2}))?)?(?=$|[T\s])/.exec(text);
  if (iso) return make(iso[1]!, Number(iso[2] ?? 0), Number(iso[3] ?? 0));
  const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (compact) return make(compact[1]!, Number(compact[2]), Number(compact[3]));
  const year = /\b(1\d{3}|2\d{3})\b/.exec(text)?.[1];
  const word = /[a-z]{3,}/gi;
  const monthWord = [...text.matchAll(word)].map((m) => MONTHS.findIndex((name) => name.startsWith(m[0].toLowerCase()) || (m[0].toLowerCase() === 'sept' && name === 'september'))).find((i) => i >= 0);
  if (year && monthWord !== undefined) {
    const day = /\b(\d{1,2})(?:st|nd|rd|th)?\b/.exec(text.replace(year, ''))?.[1];
    return make(year, monthWord + 1, Number(day ?? 0));
  }
  // 03/04/2024 could be March or April, so only the year is certain.
  return /^\d{1,2}[/.]\d{1,2}[/.]\d{4}$/.test(text) && year ? make(year) : null;
}

type Json = Record<string, unknown>;
const isObject = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : x === undefined || x === null ? [] : [x]);
const str = (x: unknown): string => (typeof x === 'string' ? x : isObject(x) && typeof x.name === 'string' ? x.name : '');

const LD_KINDS: [RegExp, Kind][] = [[/^ScholarlyArticle$/, 'journal'], [/^(NewsArticle|ReportageNewsArticle|BlogPosting|Article|OpinionNewsArticle|AnalysisNewsArticle)$/, 'article'], [/^Book$/, 'book'], [/^Report$/, 'report'], [/^VideoObject$/, 'video'], [/^(WebPage|AboutPage|FAQPage)$/, 'webpage']];

function readJsonLd(blocks: string[]): { node: Json; kind: Kind } | null {
  const nodes: Json[] = [];
  const walk = (x: unknown, depth: number) => {
    if (depth > 4 || nodes.length > 200) return;
    for (const item of list(x)) {
      if (!isObject(item)) continue;
      nodes.push(item);
      walk(item['@graph'], depth + 1);
      walk(item.mainEntity, depth + 1);
    }
  };
  for (const block of blocks) {
    try {
      walk(JSON.parse(block), 0);
    } catch {
      // Broken structured data is common. The page's other metadata still counts.
    }
  }
  for (const [pattern, kind] of LD_KINDS) {
    const node = nodes.find((n) => list(n['@type']).some((t) => typeof t === 'string' && pattern.test(t)));
    if (node) return { node, kind };
  }
  return null;
}

export function readPage(raw: RawPage): PageDetails {
  const all = (...names: string[]) => names.map((n) => raw.metas.filter(([k, v]) => k === n && v.trim()).map(([, v]) => v)).find((v) => v.length) ?? [];
  const first = (...names: string[]) => clean(all(...names)[0] ?? '', 2000);
  const ld = readJsonLd(raw.jsonLd);
  const ldText = (key: string) => clean(str(list(ld?.node[key])[0]));

  const scholarly = first('citation_journal_title') !== '';
  const ogType = first('og:type');
  const kind: Kind = scholarly ? 'journal'
    : first('citation_isbn') || ogType === 'book' || ogType === 'books.book' ? 'book'
    : first('citation_technical_report_institution') ? 'report'
    : ld && ld.kind !== 'webpage' ? ld.kind
    : ogType.startsWith('video') ? 'video' : ogType === 'article' ? 'article' : 'webpage';

  const ldAuthors = list(ld?.node.author).flatMap((a): Author[] => {
    const name = clean(str(a), 200);
    const organisation = isObject(a) && list(a['@type']).some((t) => typeof t === 'string' && /Organization/.test(t));
    const parsed = organisation && name ? { family: name, given: '' } : parseAuthor(name);
    return parsed ? [parsed] : [];
  });
  const metaAuthors = all('citation_author', 'dc.creator', 'dcterms.creator', 'parsely-author', 'author', 'article:author', 'byl')
    .flatMap((a) => (a.includes(';') ? a.split(';') : / and /.test(a) && !a.includes(',') ? a.split(/ and /) : [a])).map(parseAuthor).filter((a): a is Author => a !== null);
  const authors = all('citation_author').length || !ldAuthors.length ? metaAuthors : ldAuthors;
  const seen = new Set<string>();

  const date = [...all('citation_publication_date', 'citation_online_date', 'citation_date'), ldText('datePublished'), ldText('uploadDate'), first('article:published_time'), first('dc.date', 'dcterms.issued', 'dc.date.issued', 'date', 'parsely-pub-date')]
    .map(parseDate).find((d) => d !== null) ?? null;

  const from = first('citation_firstpage');
  const to = first('citation_lastpage');
  const canonical = cleanUrl(raw.canonical);
  const page = cleanUrl(raw.url);
  // Some sites point every page's canonical link at the home page. Only trust one that is as specific.
  const url = canonical && page && new URL(canonical).host === new URL(page).host && !(new URL(canonical).pathname === '/' && new URL(page).pathname !== '/') ? canonical : page;
  const site = first('og:site_name', 'application-name');

  return {
    url,
    title: clean(first('citation_title', 'og:title') || ldText('headline') || first('dc.title', 'twitter:title') || raw.title, 1000),
    kind,
    authors: authors.filter((a) => !seen.has(`${a.family}|${a.given}`) && seen.add(`${a.family}|${a.given}`)).slice(0, 200),
    published: date,
    container: clean(first('citation_journal_title') || site || (ld?.kind !== 'book' ? ldText('publisher') : '')),
    publisher: clean(first('citation_publisher', 'citation_technical_report_institution', 'dc.publisher') || ldText('publisher')),
    volume: clean(first('citation_volume'), 50),
    issue: clean(first('citation_issue'), 50),
    pages: clean(from && to && from !== to ? `${from}–${to}` : from, 50),
    doi: cleanDoi(first('citation_doi', 'dc.identifier', 'prism.doi') || (/^https?:\/\/(dx\.)?doi\.org\//.test(raw.url) ? raw.url : '')).slice(0, 300),
    description: first('og:description', 'description', 'citation_abstract'),
  };
}
