import { Download } from 'lucide-react';
import { useState } from 'react';
import { bibliography, citationHtml, STYLES, type Style } from '../core/cite';
import { toBibliographyText, toBibtex, toMarkdown, toRis } from '../core/export';
import type { Highlight, Source } from '../core/schema';
import { copyRich } from './CitationBox';
import { download, fileName } from './download';

export function ExportMenu({ title, sources, highlights, style }: { title: string; sources: Source[]; highlights: Highlight[]; style: Style }) {
  const [note, setNote] = useState('');
  const name = fileName(title);
  const act = (job: () => void | Promise<boolean>, done: string) => async () => {
    setNote((await job()) === false ? 'Could not copy' : done);
    setTimeout(() => setNote(''), 2500);
  };
  return (
    <details className="menu">
      <summary className="btn" aria-disabled={!sources.length}><Download size={15} aria-hidden />Export</summary>
      <div className="menu-items">
        <p className="muted small">{sources.length} {sources.length === 1 ? 'source' : 'sources'} from “{title}”</p>
        <button onClick={() => void act(() => copyRich(bibliography(sources, style).map((c) => `<p>${citationHtml(c)}</p>`).join(''), toBibliographyText(sources, style)), 'Bibliography copied')()}>Copy {STYLES[style]} bibliography</button>
        <button onClick={() => void act(() => download(`${name}.md`, toMarkdown(title, sources, highlights, style), 'text/markdown'), 'File saved')()}>Notes and highlights (Markdown)</button>
        <button onClick={() => void act(() => download(`${name}.bib`, toBibtex(sources), 'application/x-bibtex'), 'File saved')()}>BibTeX, for LaTeX</button>
        <button onClick={() => void act(() => download(`${name}.ris`, toRis(sources), 'application/x-research-info-systems'), 'File saved')()}>RIS, for Zotero or EndNote</button>
        <p className="small" role="status">{note}</p>
      </div>
    </details>
  );
}
