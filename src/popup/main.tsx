import { Library, Star, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { captureTab } from '../capture/capture';
import { cite } from '../core/cite';
import { UserError } from '../core/schema';
import { parseTags } from '../core/search';
import { deleteSource, type SaveResult } from '../data/db';
import { editSource, type SourcePatch } from '../data/edits';
import { Field } from '../ui/Field';
import { mount } from '../ui/mount';
import { useCitationStyle } from '../ui/theme';
import { useLibrary } from '../ui/useLibrary';
import { CollectionSelect } from '../library/CollectionSelect';
import './popup.css';

/** Opening the popup is the one click that saves. Everything after that is optional. */
let saving: Promise<SaveResult> | null = null;
const saveOnce = () => (saving ??= chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => captureTab(tab)));

function Popup() {
  const { library, error, run } = useLibrary();
  const [result, setResult] = useState<SaveResult | null>(null);
  const [failure, setFailure] = useState('');
  const [removed, setRemoved] = useState(false);
  const [style] = useCitationStyle();
  useEffect(() => {
    saveOnce().then(setResult, (e: unknown) => setFailure(e instanceof UserError ? e.message : 'This page could not be saved. Reload it and try again.'));
  }, []);

  const source = library?.sources.find((s) => s.id === result?.source.id);
  const footer = <footer><a className="btn quiet" href="library.html" target="_blank"><Library size={16} aria-hidden />Open library</a></footer>;
  if (failure || removed) return <main className="popup"><h1>{removed ? 'Removed' : 'Not saved'}</h1><p className="muted">{failure || 'This page is no longer in your library.'}</p>{footer}</main>;
  if (!result || !library || !source) return <div className="skeleton" role="status">Saving</div>;

  const patch = (p: SourcePatch) => void run(() => editSource(source.id, p));
  const { missing } = cite(source, style);
  return (
    <main className="popup">
      <div className="row">
        <h1 className="grow" role="status">{result.highlight ? 'Highlight saved' : result.existed ? 'Already saved' : 'Saved'}</h1>
        <button className="btn quiet icon" aria-pressed={source.starred} aria-label="Star" onClick={() => patch({ starred: !source.starred })}><Star size={17} fill={source.starred ? 'currentColor' : 'none'} aria-hidden /></button>
        {!result.existed && <button className="btn quiet icon" aria-label="Remove from library" onClick={() => void run(() => deleteSource(source.id)).then(() => setRemoved(true))}><Trash2 size={17} aria-hidden /></button>}
      </div>
      <Field label="Title" value={source.title} maxLength={1000} lines={1} save={(title) => patch({ title })} />
      {result.highlight && <blockquote>{result.highlight.text}</blockquote>}
      <CollectionSelect library={library} value={source.collectionId} run={run} onChange={(collectionId) => patch({ collectionId })} />
      <Field label="Tags" placeholder="biology, chapter 2" value={source.tags.join(', ')} save={(t) => patch({ tags: parseTags(t) })} />
      <Field label="Notes" lines={2} placeholder="Why does this matter?" maxLength={100_000} value={source.notes} save={(notes) => patch({ notes })} />
      {missing.length > 0 && <p className="small muted">For a full citation, this still needs: {missing.join(', ')}. <a href={`library.html#${source.id}`} target="_blank">Add details</a></p>}
      {error && <p className="error" role="alert">{error}</p>}
      {footer}
    </main>
  );
}

mount(<Popup />);
