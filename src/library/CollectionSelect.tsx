import { useState } from 'react';
import type { Library } from '../core/schema';
import { saveCollection } from '../data/db';
import type { Run } from '../ui/useLibrary';

interface Props { library: Library; value: string | null; onChange: (id: string | null) => void; run: Run }

/** Pick a collection, or type the name of a new one, without leaving what you are doing. */
export function CollectionSelect({ library, value, onChange, run }: Props) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const options = (projectId: string | null) => library.collections.filter((c) => c.projectId === projectId).map((c) => <option key={c.id} value={c.id}>{c.name}</option>);
  const create = async () => {
    const id = await run(() => saveCollection({ name, projectId: null }));
    if (!id) return;
    onChange(id);
    setCreating(false);
    setName('');
  };
  if (creating) {
    return (
      <form className="row" onSubmit={(e) => { e.preventDefault(); void create(); }}>
        <input autoFocus aria-label="New collection name" placeholder="Collection name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn" disabled={!name.trim()}>Create</button>
        <button type="button" className="btn quiet" onClick={() => setCreating(false)}>Cancel</button>
      </form>
    );
  }
  return (
    <label className="field"><span>Collection</span>
      <select value={value ?? ''} onChange={(e) => (e.target.value === '+' ? setCreating(true) : onChange(e.target.value || null))}>
        <option value="">Inbox</option>
        {options(null)}
        {library.projects.map((p) => <optgroup key={p.id} label={p.name}>{options(p.id)}</optgroup>)}
        <option value="+">New collection…</option>
      </select>
    </label>
  );
}
