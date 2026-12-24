import { z } from 'zod';
import { bibliography, cite, citationText, type Style } from './cite';
import { librarySchema, UserError, type Highlight, type Library, type Source } from './schema';

const pad = (n: number) => String(n).padStart(2, '0');
const isoDate = (s: Source) => (s.published ? [s.published.year, s.published.month, s.published.day].filter((x): x is number => x !== null).map((x, i) => (i ? pad(x) : String(x))).join('-') : '');

export function toMarkdown(title: string, sources: Source[], highlights: Highlight[], style: Style): string {
  const quotes = Map.groupBy(highlights, (h) => h.sourceId);
  const esc = (s: string) => s.replace(/([\\`*_[\]<>#])/g, '\\$1');
  const out = [`# ${esc(title)}`, ''];
  for (const s of sources) {
    out.push(`## ${esc(s.title || 'Untitled')}`, '', cite(s, style).pieces.map((p) => (p.italic ? `*${esc(p.text)}*` : esc(p.text))).join(''), '');
    if (s.tags.length) out.push(`Tags: ${s.tags.map(esc).join(', ')}`, '');
    if (s.notes.trim()) out.push(s.notes.trim(), '');
    for (const h of quotes.get(s.id) ?? []) out.push(...h.text.split('\n').map((l) => `> ${esc(l)}`), '', ...(h.note ? [h.note, ''] : []));
  }
  return out.join('\n');
}

export const toBibliographyText = (sources: Source[], style: Style) => bibliography(sources, style).map(citationText).join('\n\n');

export function toBibtex(sources: Source[]): string {
  const types = { webpage: 'misc', article: 'misc', journal: 'article', book: 'book', report: 'techreport', video: 'misc' };
  const esc = (s: string) => s.replace(/[\\{}]/g, '').replace(/([&%$#_])/g, '\\$1');
  const used = new Map<string, number>();
  return sources.map((s) => {
    const word = (t: string) => t.normalize('NFKD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const base = `${word(s.authors[0]?.family ?? '') || 'source'}${s.published?.year ?? ''}${word(s.title.split(/\s+/).find((w) => w.length > 3) ?? '')}`;
    const n = used.get(base) ?? 0;
    used.set(base, n + 1);
    const fields: [string, string][] = [
      ['title', `{${esc(s.title)}}`],
      // Names that are not split are wrapped, or BibTeX would split them itself.
      ['author', s.authors.map((a) => (a.given ? `${esc(a.family)}, ${esc(a.given)}` : `{${esc(a.family)}}`)).join(' and ')],
      ['year', String(s.published?.year ?? '')],
      ['month', String(s.published?.month ?? '')],
      [s.kind === 'journal' ? 'journal' : 'howpublished', s.kind === 'book' || s.kind === 'report' ? '' : esc(s.container)],
      [s.kind === 'report' ? 'institution' : 'publisher', esc(s.publisher)],
      ['volume', esc(s.volume)], ['number', esc(s.issue)], ['pages', esc(s.pages).replace('–', '--')], ['doi', s.doi], ['url', s.url],
      ['urldate', s.url ? new Date(s.accessedAt).toISOString().slice(0, 10) : ''],
    ];
    return `@${types[s.kind]}{${base}${n ? String.fromCharCode(97 + n) : ''},\n${fields.filter(([, v]) => v && v !== '{}').map(([k, v]) => `  ${k} = {${v}}`).join(',\n')}\n}`;
  }).join('\n\n');
}

export function toRis(sources: Source[]): string {
  const types = { webpage: 'ELEC', article: 'NEWS', journal: 'JOUR', book: 'BOOK', report: 'RPRT', video: 'VIDEO' };
  const one = (s: string) => s.replace(/\s+/g, ' ').trim();
  return sources.map((s) => {
    const [from, to] = s.pages.split(/[–-]/);
    const fields: [string, string][] = [
      ['TI', s.title], ...s.authors.map((a): [string, string] => ['AU', a.given ? `${a.family}, ${a.given}` : a.family]),
      ['PY', String(s.published?.year ?? '')], ['DA', isoDate(s).replaceAll('-', '/')], ['T2', s.container], ['PB', s.publisher], ['VL', s.volume], ['IS', s.issue],
      ['SP', from ?? ''], ['EP', to ?? ''], ['DO', s.doi], ['UR', s.url], ['N1', s.notes], ...s.tags.map((t): [string, string] => ['KW', t]),
    ];
    return [`TY  - ${types[s.kind]}`, ...fields.filter(([, v]) => v).map(([k, v]) => `${k}  - ${one(v)}`), 'ER  - '].join('\r\n');
  }).join('\r\n\r\n');
}

const backupSchema = z.object({ app: z.literal('sourcebox'), version: z.literal(1), exportedAt: z.string(), data: librarySchema });

export function makeBackup(data: Library, now: number): z.infer<typeof backupSchema> {
  return { app: 'sourcebox', version: 1, exportedAt: new Date(now).toISOString(), data };
}

export function readBackup(text: string): Library {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    raw = null;
  }
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) throw new UserError('This file is not a SourceBox backup, or it is damaged. Nothing was changed.');
  const { data } = parsed.data;
  // Links that point at nothing would hide sources, so they are dropped rather than imported.
  const projects = new Set(data.projects.map((p) => p.id));
  const collections = new Set(data.collections.map((c) => c.id));
  const sources = new Set(data.sources.map((s) => s.id));
  return {
    projects: data.projects,
    collections: data.collections.map((c) => (c.projectId && !projects.has(c.projectId) ? { ...c, projectId: null } : c)),
    sources: data.sources.map((s) => (s.collectionId && !collections.has(s.collectionId) ? { ...s, collectionId: null } : s)),
    highlights: data.highlights.filter((h) => sources.has(h.sourceId)),
  };
}
