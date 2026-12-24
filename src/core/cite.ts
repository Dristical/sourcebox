import type { Author, PartialDate, Source } from './schema';

/** APA 7, MLA 9 and Chicago 17 (notes and bibliography). Nothing is ever filled in for the person. */
export const STYLES = { apa: 'APA', mla: 'MLA', chicago: 'Chicago' } as const;
export type Style = keyof typeof STYLES;

export interface Piece {
  text: string;
  italic?: boolean;
}
export interface Citation {
  pieces: Piece[];
  inText: string;
  /** Details the style asks for that this source does not have. */
  missing: string[];
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MLA_MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];

const stop = (s: string) => (/[.?!…]["”’]?$/.test(s) ? s : `${s}.`);
const initials = (given: string) => given.split(/\s+/).filter(Boolean)
  .map((w) => w.split('-').filter(Boolean).map((p) => `${[...p][0]!.toUpperCase()}.`).join('-')).join(' ');
const inverted = (a: Author) => (a.given ? `${a.family}, ${a.given}` : a.family);
const natural = (a: Author) => (a.given ? `${a.given} ${a.family}` : a.family);
/** Inside a quoted title, double quotes become single ones. */
const quoted = (title: string) => `“${stop(title.replace(/[“”]|"/g, (q, i: number) => (q === '“' || (q === '"' && (i === 0 || /\s/.test(title[i - 1]!))) ? '‘' : '’')))}”`;

function joinNames(names: string[], last: string, serialComma = true): string {
  if (names.length < 2) return names[0] ?? '';
  if (names.length === 2) return `${names[0]}${serialComma ? ',' : ''} ${last} ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, ${last} ${names.at(-1)}`;
}

function apaAuthors(authors: Author[]): string {
  const names = authors.map((a) => (a.given ? `${a.family}, ${initials(a.given)}` : a.family));
  return names.length > 20 ? `${names.slice(0, 19).join(', ')}, . . . ${names.at(-1)}` : joinNames(names, '&');
}
function mlaAuthors(authors: Author[]): string {
  if (authors.length > 2) return `${inverted(authors[0]!)}, et al`;
  return joinNames(authors.map((a, i) => (i === 0 ? inverted(a) : natural(a))), 'and');
}
function chicagoAuthors(authors: Author[]): string {
  const names = authors.map((a, i) => (i === 0 ? inverted(a) : natural(a)));
  return names.length > 10 ? `${names.slice(0, 7).join(', ')}, et al` : joinNames(names, 'and');
}

const dayFirst = (d: PartialDate, months: string[]) => [d.day, d.month && months[d.month - 1], d.year].filter(Boolean).join(' ');
const american = (d: PartialDate) => (d.month ? `${MONTHS[d.month - 1]}${d.day ? ` ${d.day},` : ''} ${d.year}` : String(d.year));
const accessed = (ms: number): PartialDate => { const d = new Date(ms); return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }; };

const link = (s: Source) => (s.doi ? `https://doi.org/${s.doi}` : s.url);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function missingFrom(s: Source): string[] {
  const missing: string[] = [];
  if (!s.title) missing.push('title');
  if (!s.authors.length) missing.push('author');
  if (!s.published) missing.push('publication date');
  if (s.kind === 'journal') {
    if (!s.container) missing.push('journal name');
    if (!s.volume) missing.push('volume');
    if (!s.pages && !s.doi) missing.push('pages or DOI');
  } else if (s.kind === 'book' || s.kind === 'report') {
    if (!s.publisher) missing.push('publisher');
  } else if (!s.container) missing.push('website name');
  if (!link(s) && s.kind !== 'book') missing.push('web address');
  return missing;
}

/** Collects pieces with single spaces between them, skipping anything empty. */
class Line {
  pieces: Piece[] = [];
  add(text: string, italic = false): this {
    if (!text) return this;
    if (this.pieces.length) this.pieces.push({ text: ' ' });
    return this.join(text, italic);
  }
  join(text: string, italic = false): this {
    if (text) this.pieces.push(italic ? { text, italic } : { text });
    return this;
  }
  title(title: string, after = '.'): this {
    return this.add(title, true).join(/[?!.]$/.test(title) && after === '.' ? '' : after);
  }
}

function apa(s: Source, title: string): Pick<Citation, 'pieces' | 'inText'> {
  const line = new Line();
  const names = apaAuthors(s.authors);
  const d = s.published;
  const yearOnly = s.kind === 'journal' || s.kind === 'book';
  const date = !d ? 'n.d.' : yearOnly || !d.month ? String(d.year) : `${d.year}, ${MONTHS[d.month - 1]}${d.day ? ` ${d.day}` : ''}`;
  const plainTitle = s.kind === 'journal' || s.kind === 'article';
  const addTitle = () => (plainTitle ? line.add(stop(title)) : s.kind === 'video' ? line.add(title, true).join(' [Video].') : line.title(title));

  // With no author, the title moves to the front.
  if (names) line.add(stop(names)).add(`(${date}).`);
  else { addTitle(); line.add(`(${date}).`); }
  if (names) addTitle();

  if (s.kind === 'journal') {
    line.add(s.container, true);
    if (s.volume) line.join(',').add(s.volume, true).join(s.issue ? `(${s.issue})` : '');
    if (s.pages) line.join(`, ${s.pages}`);
    if (s.container || s.volume || s.pages) line.join('.');
  } else if (s.kind === 'article') {
    if (s.container) line.title(s.container);
  } else {
    const house = s.kind === 'book' || s.kind === 'report' ? s.publisher : s.container;
    if (house && !(s.authors.length === 1 && same(house, natural(s.authors[0]!)))) line.add(stop(house));
  }
  line.add(link(s));

  const who = s.authors.map((a) => a.family);
  const lead = who.length > 2 ? `${who[0]} et al.` : who.length ? who.join(' & ') : plainTitle ? `“${title}”` : title;
  return { pieces: line.pieces, inText: `(${lead}, ${d ? d.year : 'n.d.'})` };
}

function mla(s: Source, title: string): Pick<Citation, 'pieces' | 'inText'> {
  const line = new Line();
  const names = mlaAuthors(s.authors);
  if (names) line.add(stop(names));
  const standalone = s.kind === 'book' || s.kind === 'report';
  if (standalone) line.title(title);
  else line.add(quoted(title));

  const d = s.published;
  const date = !d ? '' : standalone || s.kind === 'journal' ? String(d.year) : dayFirst(d, MLA_MONTHS);
  const parts: Piece[] = [];
  if (!standalone && s.container) parts.push({ text: s.container, italic: true });
  if (s.kind === 'journal') {
    if (s.volume) parts.push({ text: `vol. ${s.volume}` });
    if (s.issue) parts.push({ text: `no. ${s.issue}` });
  } else if (s.publisher && !same(s.publisher, s.container)) parts.push({ text: s.publisher });
  if (date) parts.push({ text: date });
  if (s.kind === 'journal' && s.pages) parts.push({ text: `${/[–-]/.test(s.pages) ? 'pp.' : 'p.'} ${s.pages}` });
  const where = s.doi ? link(s) : s.url.replace(/^https?:\/\//, '');
  if (where) parts.push({ text: where });
  parts.forEach((p, i) => (i === 0 ? line.add(p.text, p.italic) : line.join(', ').join(p.text, p.italic)));
  if (parts.length) line.join('.');
  if (!d && s.url) line.add(`Accessed ${dayFirst(accessed(s.accessedAt), MLA_MONTHS)}.`);

  const who = s.authors.map((a) => a.family);
  return { pieces: line.pieces, inText: `(${who.length > 2 ? `${who[0]} et al.` : who.length ? who.join(' and ') : standalone ? title : `“${title}”`})` };
}

function chicago(s: Source, title: string): Pick<Citation, 'pieces' | 'inText'> {
  const line = new Line();
  const names = chicagoAuthors(s.authors);
  if (names) line.add(stop(names));
  const d = s.published;
  const standalone = s.kind === 'book' || s.kind === 'report';
  if (standalone) {
    line.title(title);
    line.add([s.publisher, d ? String(d.year) : 'n.d.'].filter(Boolean).join(', ')).join(d ? '.' : '');
  } else if (s.kind === 'journal') {
    line.add(quoted(title)).add(s.container, true);
    if (s.volume) line.add(s.volume);
    if (s.issue) line.join(s.volume ? `, no. ${s.issue}` : ` no. ${s.issue}`);
    line.add(`(${d ? d.year : 'n.d.'})`).join(s.pages ? `: ${s.pages}.` : '.');
  } else if (s.kind === 'article') {
    line.add(quoted(title)).add(s.container, true);
    if (d) line.join(s.container ? ', ' : ' ').join(`${american(d)}.`);
    else if (s.container) line.join('.');
  } else {
    line.add(quoted(title));
    if (s.container) line.add(stop(s.container));
    if (d) line.add(`${american(d)}.`);
  }
  if (!d && s.url && !s.doi) line.add(`Accessed ${american(accessed(s.accessedAt))}.`);
  const where = link(s);
  if (where) line.add(`${where}.`);

  const who = s.authors.map((a) => a.family);
  const lead = who.length > 3 ? `${who[0]} et al., ` : who.length ? `${joinNames(who, 'and', who.length > 2)}, ` : '';
  return { pieces: line.pieces, inText: `${lead}${standalone ? stop(title) : quoted(title)}` };
}

export function cite(source: Source, style: Style): Citation {
  const title = source.title || '[title missing]';
  return { ...{ apa, mla, chicago }[style](source, title), missing: missingFrom(source) };
}

export const citationText = (c: Pick<Citation, 'pieces'>) => c.pieces.map((p) => p.text).join('');

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export const citationHtml = (c: Pick<Citation, 'pieces'>) => c.pieces.map((p) => (p.italic ? `<i>${escapeHtml(p.text)}</i>` : escapeHtml(p.text))).join('');

/** A finished list, in alphabetical order as all three styles require. */
export function bibliography(sources: Source[], style: Style): Citation[] {
  const key = (s: Source) => `${s.authors.map(inverted).join(' ') || s.title.replace(/^(a|an|the)\s+/i, '')} ${s.published?.year ?? ''} ${s.title}`;
  return [...sources].sort((a, b) => key(a).localeCompare(key(b), 'en', { sensitivity: 'base' })).map((s) => cite(s, style));
}
