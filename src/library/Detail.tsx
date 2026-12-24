import { ArrowLeft, ExternalLink, Star, Trash2, X } from 'lucide-react';
import type { Style } from '../core/cite';
import { parseDate } from '../core/metadata';
import { KIND_NAMES, KINDS, type Author, type Kind, type Library, type PartialDate, type Source } from '../core/schema';
import { parseTags } from '../core/search';
import { cleanDoi, hostOf } from '../core/url';
import { deleteHighlight } from '../data/db';
import { editHighlightNote, editSource, type SourcePatch } from '../data/edits';
import { Field } from '../ui/Field';
import type { Run } from '../ui/useLibrary';
import { CitationBox } from './CitationBox';
import { CollectionSelect } from './CollectionSelect';

const authorLine = (a: Author) => (a.given ? `${a.family}, ${a.given}` : a.family);
function readAuthors(text: string): Author[] {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 200).map((l) => {
    const [family = '', ...given] = l.split(',');
    return { family: family.trim().slice(0, 200), given: given.join(',').trim().slice(0, 200) };
  }).filter((a) => a.family);
}
const dateText = (d: PartialDate | null) => (d ? [d.year, d.month, d.day].filter((x): x is number => x !== null).map((x) => String(x).padStart(2, '0')).join('-') : '');

interface Props { source: Source; library: Library; run: Run; style: Style; setStyle: (s: Style) => void; back: () => void; remove: () => void }

export function Detail({ source, library, run, style, setStyle, back, remove }: Props) {
  const patch = (p: SourcePatch) => void run(() => editSource(source.id, p));
  const text = (label: string, key: 'title' | 'container' | 'publisher' | 'volume' | 'issue' | 'pages', maxLength = 500, lines?: number) => (
    <Field label={label} value={source[key]} maxLength={maxLength} {...(lines ? { lines } : {})} save={(v) => patch({ [key]: v })} />
  );
  const highlights = library.highlights.filter((h) => h.sourceId === source.id);
  const journal = source.kind === 'journal';

  return (
    <article className="detail" aria-label={source.title || 'Untitled source'}>
      <header>
        <div className="row">
          <button className="btn quiet back" onClick={back}><ArrowLeft size={16} aria-hidden />Back</button>
          <span className="grow muted small">Saved {new Date(source.createdAt).toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' })}</span>
          <button className="btn quiet icon" aria-pressed={source.starred} aria-label="Star" onClick={() => patch({ starred: !source.starred })}><Star size={17} fill={source.starred ? 'currentColor' : 'none'} aria-hidden /></button>
          <button className="btn quiet icon" aria-label="Delete source" onClick={remove}><Trash2 size={17} aria-hidden /></button>
        </div>
        <h1>{source.title || 'Untitled source'}</h1>
        {source.url && <a className="clip" href={source.url} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden /> {hostOf(source.url)}</a>}
        {source.description && <p className="muted">{source.description}</p>}
      </header>

      <div className="pair">
        <CollectionSelect library={library} value={source.collectionId} run={run} onChange={(collectionId) => patch({ collectionId })} />
        <Field label="Tags" placeholder="Separate with commas" value={source.tags.join(', ')} save={(t) => patch({ tags: parseTags(t) })} />
      </div>
      <Field label="Notes" lines={4} maxLength={100_000} placeholder="What is useful here, and how will you use it?" value={source.notes} save={(notes) => patch({ notes })} />

      {highlights.length > 0 && (
        <section aria-label="Highlights" className="stack">
          <h2>Highlights</h2>
          <ul className="stack">
            {highlights.map((h) => (
              <li key={h.id} className="highlight">
                <blockquote>{h.text}</blockquote>
                <button className="btn quiet icon" aria-label="Delete highlight" onClick={() => void run(() => deleteHighlight(h.id))}><X size={15} aria-hidden /></button>
                <Field label="Note about this highlight" hideLabel placeholder="Add a note" maxLength={5000} value={h.note} save={(note) => void run(() => editHighlightNote(h.id, note))} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <CitationBox source={source} style={style} setStyle={setStyle} />

      <section aria-label="Source details" className="stack">
        <h2>Source details</h2>
        <div className="pair">
          <label className="field"><span>Kind of source</span>
            <select value={source.kind} onChange={(e) => patch({ kind: e.target.value as Kind })}>{KINDS.map((k) => <option key={k} value={k}>{KIND_NAMES[k]}</option>)}</select>
          </label>
          <Field label="Published" placeholder="2024-03-05, 2024-03 or 2024" value={dateText(source.published)} check={(v) => (v.trim() && !parseDate(v) ? 'Use a date like 2024-03-05, or just the year' : '')} save={(v) => patch({ published: parseDate(v) })} />
        </div>
        {text('Title', 'title', 1000, 1)}
        <Field label="Authors" lines={2} hint="One per line, family name first: Lovelace, Ada. Write organisations without a comma." value={source.authors.map(authorLine).join('\n')} save={(v) => patch({ authors: readAuthors(v) })} />
        <div className="pair">
          {text(journal ? 'Journal' : 'Website or publication', 'container')}
          {text('Publisher', 'publisher')}
          {journal && text('Volume', 'volume', 50)}
          {journal && text('Issue', 'issue', 50)}
          {journal && text('Pages', 'pages', 50)}
          <Field label="DOI" value={source.doi} check={(v) => (v.trim() && !cleanDoi(v) ? 'A DOI starts with 10., like 10.1000/182' : '')} save={(v) => patch({ doi: cleanDoi(v) })} />
        </div>
        <Field label="Web address" value={source.url} save={(url) => patch({ url })} />
      </section>
    </article>
  );
}
