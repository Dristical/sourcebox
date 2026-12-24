import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { cite, citationHtml, citationText, STYLES, type Style } from '../core/cite';
import type { Source } from '../core/schema';

export async function copyRich(html: string, text: string): Promise<boolean> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
    return true;
  } catch {
    return false;
  }
}

function CopyButton({ label, copy }: { label: string; copy: () => Promise<boolean> }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  return (
    <button className="btn" onClick={() => void copy().then((ok) => { setState(ok ? 'done' : 'failed'); setTimeout(() => setState('idle'), 2000); })}>
      {state === 'done' ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
      <span role="status">{state === 'done' ? 'Copied' : state === 'failed' ? 'Could not copy' : label}</span>
    </button>
  );
}

export function CitationBox({ source, style, setStyle }: { source: Source; style: Style; setStyle: (s: Style) => void }) {
  const citation = cite(source, style);
  return (
    <section className="citation" aria-label="Citation">
      <div className="row">
        <h2 className="grow">Citation</h2>
        <select aria-label="Citation style" value={style} onChange={(e) => setStyle(e.target.value as Style)}>
          {Object.entries(STYLES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div>
      <p className="reference" data-testid="reference">{citation.pieces.map((p, i) => (p.italic ? <i key={i}>{p.text}</i> : p.text))}</p>
      {citation.missing.length > 0 && <p className="missing" role="note"><strong>Not found on the page: {citation.missing.join(', ')}.</strong> Add {citation.missing.length > 1 ? 'them' : 'it'} below if you can find {citation.missing.length > 1 ? 'them' : 'it'}. SourceBox never guesses.</p>}
      <div className="row wrap">
        <CopyButton label="Copy citation" copy={() => copyRich(citationHtml(citation), citationText(citation))} />
        <CopyButton label={style === 'chicago' ? 'Copy short note' : 'Copy in-text citation'} copy={() => copyRich(citation.inText, citation.inText)} />
        <span className="muted">{citation.inText}</span>
      </div>
      <p className="muted small">Check it against your teacher’s guide. {style === 'apa' ? 'APA also wants titles in sentence case, which SourceBox leaves for you to change.' : 'Titles are kept exactly as published.'}</p>
    </section>
  );
}
