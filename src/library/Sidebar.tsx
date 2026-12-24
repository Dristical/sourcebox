import { Copy, Folder, FolderPlus, Inbox, Library as LibraryIcon, Pencil, Settings, Star, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { findDuplicates } from '../core/duplicates';
import type { Collection, Library, Project } from '../core/schema';
import { sourcesIn, type View } from '../core/search';
import { deleteCollection, deleteProject, saveCollection, saveProject } from '../data/db';
import type { Run } from '../ui/useLibrary';

interface Props { library: Library; view: View; setView: (v: View) => void; run: Run; openSettings: () => void }

const same = (a: View, b: View) => a.type === b.type && ('id' in a ? a.id : '') === ('id' in b ? b.id : '');

function NameForm({ initial = '', label, done }: { initial?: string; label: string; done: (name: string | null) => void }) {
  const [name, setName] = useState(initial);
  return (
    <form className="name-form" onSubmit={(e) => { e.preventDefault(); done(name); }}>
      <input autoFocus aria-label={label} placeholder={label} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') done(null); }} />
      <div className="row"><button className="btn" disabled={!name.trim()}>Save</button><button type="button" className="btn quiet" onClick={() => done(null)}>Cancel</button></div>
    </form>
  );
}

export function Sidebar({ library, view, setView, run, openSettings }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const tags = [...Map.groupBy(library.sources.flatMap((s) => s.tags), (t) => t)].map(([tag, uses]) => ({ tag, count: uses.length })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  const duplicates = findDuplicates(library.sources).length;

  const item = (to: View, name: string, icon: ReactNode, count: number, actions?: ReactNode) => (
    <li className="nav-item">
      <button aria-current={same(view, to)} onClick={() => setView(to)}>{icon}<span className="grow clip">{name}</span><span className="count">{count || ''}</span></button>
      {actions}
    </li>
  );
  const actions = (id: string, name: string, remove: () => Promise<void>, warning: string) => (
    <span className="nav-actions">
      <button aria-label={`Rename ${name}`} onClick={() => setEditing(id)}><Pencil size={13} aria-hidden /></button>
      <button aria-label={`Delete ${name}`} onClick={() => { if (confirm(warning)) void run(remove).then(() => setView({ type: 'all' })); }}><Trash2 size={13} aria-hidden /></button>
    </span>
  );
  const collection = (c: Collection) => editing === c.id
    ? <li key={c.id}><NameForm initial={c.name} label="Collection name" done={(name) => { setEditing(null); if (name) void run(() => saveCollection({ ...c, name })); }} /></li>
    : <li key={c.id} style={{ display: 'contents' }}><ul>{item({ type: 'collection', id: c.id }, c.name, <Folder size={16} aria-hidden />, sourcesIn(library, { type: 'collection', id: c.id }).length, actions(c.id, c.name, () => deleteCollection(c.id), `Delete the collection “${c.name}”? Its sources move to your inbox.`))}</ul></li>;
  const newCollection = (projectId: string | null) => {
    const key = `new:${projectId ?? ''}`;
    return editing === key
      ? <NameForm label="New collection" done={(name) => { setEditing(null); if (name) void run(() => saveCollection({ name, projectId })); }} />
      : <button className="add" onClick={() => setEditing(key)}><FolderPlus size={15} aria-hidden />New collection</button>;
  };
  const project = (p: Project) => (
    <section key={p.id} aria-label={p.name}>
      {editing === p.id
        ? <NameForm initial={p.name} label="Project name" done={(name) => { setEditing(null); if (name) void run(() => saveProject(name, p.id)); }} />
        : <div className="nav-item project"><button aria-current={same(view, { type: 'project', id: p.id })} onClick={() => setView({ type: 'project', id: p.id })}><span className="grow clip">{p.name}</span></button>{actions(p.id, p.name, () => deleteProject(p.id), `Delete the project “${p.name}”? Its collections and sources are kept.`)}</div>}
      <ul>{library.collections.filter((c) => c.projectId === p.id).map(collection)}</ul>
      {newCollection(p.id)}
    </section>
  );

  return (
    <nav className="sidebar" aria-label="Library">
      <ul>
        {item({ type: 'all' }, 'All sources', <LibraryIcon size={16} aria-hidden />, library.sources.length)}
        {item({ type: 'inbox' }, 'Inbox', <Inbox size={16} aria-hidden />, sourcesIn(library, { type: 'inbox' }).length)}
        {item({ type: 'starred' }, 'Starred', <Star size={16} aria-hidden />, sourcesIn(library, { type: 'starred' }).length)}
        {duplicates > 0 && item({ type: 'duplicates' }, 'Possible duplicates', <Copy size={16} aria-hidden />, duplicates)}
      </ul>
      <section aria-label="Collections">
        <h2>Collections</h2>
        <ul>{library.collections.filter((c) => c.projectId === null).map(collection)}</ul>
        {newCollection(null)}
      </section>
      <section aria-label="Projects">
        <h2>Projects</h2>
        {library.projects.map(project)}
        {editing === 'new-project' ? <NameForm label="New project" done={(name) => { setEditing(null); if (name) void run(() => saveProject(name)); }} /> : <button className="add" onClick={() => setEditing('new-project')}><FolderPlus size={15} aria-hidden />New project</button>}
      </section>
      {tags.length > 0 && (
        <section aria-label="Tags">
          <h2>Tags</h2>
          <ul className="tags">{tags.slice(0, 40).map(({ tag, count }) => <li key={tag}><button className="tag" aria-current={same(view, { type: 'tag', id: tag })} onClick={() => setView({ type: 'tag', id: tag })}>{tag} <span className="count">{count}</span></button></li>)}</ul>
        </section>
      )}
      <button className="add settings" onClick={openSettings}><Settings size={15} aria-hidden />Backup and appearance</button>
    </nav>
  );
}
