import { useCallback, useEffect, useState } from 'react';
import { UserError, type Library } from '../core/schema';
import { loadLibrary, onChange } from '../data/db';

export function useLibrary() {
  const [library, setLibrary] = useState<Library | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let latest = 0;
    let alive = true;
    const load = () => {
      const mine = ++latest;
      loadLibrary().then(
        // A slow earlier read must not replace a newer one.
        (l) => { if (alive && mine === latest) setLibrary(l); },
        () => { if (alive) setError('Your library could not be opened. Close other SourceBox tabs and reload this page.'); },
      );
    };
    load();
    const stop = onChange(load);
    return () => { alive = false; stop(); };
  }, []);
  /** Runs a change and shows a readable message if it is refused. */
  const run = useCallback(async <T,>(job: () => Promise<T>): Promise<T | undefined> => {
    try {
      const result = await job();
      setError('');
      return result;
    } catch (e) {
      if (!(e instanceof UserError)) console.error(e);
      setError(e instanceof UserError ? e.message : 'That could not be saved. Your library was not changed.');
      return undefined;
    }
  }, []);
  return { library, error, setError, run };
}
export type Run = ReturnType<typeof useLibrary>['run'];
