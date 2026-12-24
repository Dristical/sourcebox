import { Highlighter, Plus, Star, StickyNote } from 'lucide-react';
import { useDeferredValue, useEffect, useState } from 'react';
import { findDuplicates } from '../core/duplicates';
import { KIND_NAMES, type Library, type Source } from '../core/schema';
import { searchSources, sourcesIn, type View } from '../core/search';
import { hostOf } from '../core/url';
import { addSource, deleteSource, mergeInto } from '../data/db';
import { mount } from '../ui/mount';
import { useCitationStyle } from '../ui/theme';
import { useLibrary, type Run } from '../ui/useLibrary';
import { Detail } from './Detail';
import { ExportMenu } from './ExportMenu';
import { SettingsDialog } from './SettingsDialog';
import { Sidebar } from './Sidebar';
import './library.css';

const PAGE = 150;

function viewName(library: Library, view: View): string {
  switch (view.type) {
    case 'all': return 'All sources';
    case 'inbox': return 'Inbox';
    case 'starred': return 'Starred';
    case 'duplicates': return 'Possible duplicates';
    case 'collection': return library.collections.find((c) => c.id === view.id)?.name ?? 'Collection';
    case 'project': return library.projects.find((p) => p.id === view.id)?.name ?? 'Project';
    case 'tag': return `Tag: ${view.id}`;
  }
}

function Card({ source, library, selected, select }: { source: Source; library: Library; selected: boolean; select: () => void }) {
  const highlights = library.highlights.filter((h) => h.sourceId === source.id).length;
  const by = source.authors.length > 2 ? `${source.authors[0]!.family} et al.` : source.authors.map((a) => a.family).join(' and ');
  return (
    <button className="card" aria-current={selected} onClick={select}>
      <strong>{source.title || 'Untitled source'}</strong>
      <span className="muted small">{[by, source.published?.year].filter(Boolean).join(', ') || KIND_NAMES[source.kind]}</span>
      <span className="card-foot muted small">
        <span className="grow clip">{source.container || hostOf(source.url)}</span>
        {source.starred && <Star size={13} fill="currentColor" aria-label="Starred" />}
        {source.notes && <StickyNote size={13} aria-label="Has notes" />}
        {highlights > 0 && <><Highlighter size={13} aria-hidden />{highlights}<span className="sr"> highlights</span></>}
      </span>
    </button>
  );
}

function Duplicates({ library, selected, select, run }: { library: Library; selected: string; select: (id: string) => void; run: Run }) {
  const groups = findDuplicates(library.sources);
  if (!groups.length) return <p className="empty">No duplicates found.</p>;
  return groups.map((g) => (
    <section key={g.sources[0]!.id} className="group" aria-label={g.reason}>
      <div className="row"><h2 className="grow">{g.reason}</h2>
        <button className="btn" onClick={() => void run(() => mergeInto(g.sources[0]!.id, g.sources.slice(1).map((s) => s.id))).then(() => select(g.sources[0]!.id))}>Merge {g.sources.length}</button>
      </div>
      {g.sources.map((s) => <Card key={s.id} source={s} library={library} selected={s.id === selected} select={() => select(s.id)} />)}
      <p className="muted small">Merging keeps every note, tag and highlight.</p>
    </section>
  ));
}

function LibraryPage() {
  const { library, error, setError, run } = useLibrary();
  const [view, setViewRaw] = useState<View>({ type: 'all' });
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(() => location.hash.slice(1));
  const [shown, setShown] = useState(PAGE);
  const [settings, setSettings] = useState(false);
  const [undo, setUndo] = useState<(() => Promise<void>) | null>(null);
  const [style, setStyle] = useCitationStyle();
  const deferred = useDeferredValue(query);

  useEffect(() => { history.replaceState(null, '', selected ? `#${selected}` : location.pathname); }, [selected]);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 10_000);
    return () => clearTimeout(t);
  }, [undo]);

  if (!library) return error ? <div className="skeleton" role="alert">{error}</div> : <div className="skeleton" role="status">Opening your library</div>;

  const setView = (v: View) => { setViewRaw(v); setShown(PAGE); setSelected(''); };
  const name = viewName(library, view);
  const sources = searchSources(sourcesIn(library, view), library.highlights, deferred);
  const current = library.sources.find((s) => s.id === selected);
  const remove = async (id: string) => {
    const restore = await run(() => deleteSource(id));
    setSelected('');
    if (restore) setUndo(() => restore);
  };

  return (
    <div className="library" data-open={current !== undefined}>
      <Sidebar library={library} view={view} setView={setView} run={run} openSettings={() => { setError(''); setSettings(true); }} />
      <main className="panes">
        <section className="list" aria-label="Sources">
        <div className="list-head">
          <div className="row"><h1 className="grow clip">{name}</h1><ExportMenu title={name} sources={sources} highlights={library.highlights} style={style} />
            <button className="btn" onClick={() => void run(() => addSource()).then((id) => { if (id) { setViewRaw({ type: 'all' }); setSelected(id); } })}><Plus size={15} aria-hidden />Add</button></div>
          <input type="search" aria-label="Search" placeholder="Search titles, notes, tags and highlights" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }} />
        </div>
        {view.type === 'duplicates' ? <Duplicates library={library} selected={selected} select={setSelected} run={run} /> : sources.length === 0 ? (
          <div className="empty">
            {query ? <p>Nothing in “{name}” matches “{query}”.</p> : library.sources.length ? <p>Nothing here yet.</p> : (
              <><h2>Save your first source</h2><p>Open any article and click the SourceBox icon. The page is saved, with its author, date and publisher if the page provides them.</p><p>To keep a quote, select it first, then click the icon or right-click and choose “Save highlight”.</p></>
            )}
          </div>
        ) : (
          <>
            <ul>{sources.slice(0, shown).map((s) => <li key={s.id}><Card source={s} library={library} selected={s.id === selected} select={() => setSelected(s.id)} /></li>)}</ul>
            {sources.length > shown && <button className="btn more" onClick={() => setShown(shown + PAGE)}>Show more ({sources.length - shown} left)</button>}
          </>
        )}
        </section>
      <section className="pane" aria-label="Selected source">
        {current ? <Detail key={current.id} source={current} library={library} run={run} style={style} setStyle={setStyle} back={() => setSelected('')} remove={() => void remove(current.id)} />
          : library.sources.length > 0 && <p className="empty">Choose a source to see its notes, highlights and citation.</p>}
      </section>
      </main>
      {settings && <SettingsDialog library={library} run={run} error={error} close={() => setSettings(false)} />}
      {error && !settings && <p className="toast" role="alert">{error}</p>}
      {undo && !error && <p className="toast plain" role="status">Source deleted <button className="btn" onClick={() => { void run(undo); setUndo(null); }}>Undo</button></p>}
    </div>
  );
}

mount(<LibraryPage />);
