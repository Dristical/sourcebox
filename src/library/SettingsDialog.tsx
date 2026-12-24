import { useEffect, useRef, useState } from 'react';
import { makeBackup, readBackup } from '../core/export';
import type { Library } from '../core/schema';
import { importLibrary } from '../data/db';
import { THEMES, useTheme } from '../ui/theme';
import type { Run } from '../ui/useLibrary';
import { download, fileDate } from './download';

export function SettingsDialog({ library, run, error, close }: { library: Library; run: Run; error: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useTheme();
  const [note, setNote] = useState('');
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  const restore = async (f: File) => {
    setNote('');
    const r = await run(async () => importLibrary(readBackup(await f.text())));
    if (r) setNote(`Done. ${r.added} ${r.added === 1 ? 'source' : 'sources'} added, ${r.updated} updated.`);
  };
  return (
    <dialog ref={dialog} onClose={close} aria-label="Backup and appearance">
      <h2>Backup</h2>
      <p>Your library lives only in this browser. Save a backup before you switch computers or remove SourceBox.</p>
      <div className="row wrap">
        <button className="btn" onClick={() => download(`sourcebox-${fileDate()}.json`, JSON.stringify(makeBackup(library, Date.now())), 'application/json')}>Save a backup</button>
        <button className="btn" onClick={() => file.current?.click()}>Add from a backup</button>
        <input ref={file} type="file" hidden accept="application/json,.json" aria-label="Backup file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restore(f); }} />
      </div>
      <p className="muted small">Adding a backup never deletes anything. If a source is in both, the newer copy is kept.</p>
      {note && <p role="status">{note}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <label className="field"><span>Theme</span>
        <select value={theme} onChange={(e) => setTheme(e.target.value as (typeof THEMES)[number])}><option value="system">Match my computer</option><option value="light">Light</option><option value="dark">Dark</option></select>
      </label>
      <button className="btn primary" onClick={() => dialog.current?.close()}>Close</button>
    </dialog>
  );
}
