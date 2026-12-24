import { useEffect, useRef, useState } from 'react';

interface Props {
  label: string;
  value: string;
  save: (value: string) => void;
  /** Returns a message when the text cannot be saved. */
  check?: (value: string) => string;
  hint?: string;
  lines?: number;
  hideLabel?: boolean;
  placeholder?: string;
  maxLength?: number;
}

/** A text field that saves by itself: shortly after typing stops, on leaving, and when it disappears. */
export function Field({ label, value, save, check, hint, lines, hideLabel, placeholder, maxLength }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const problem = draft === null ? '' : (check?.(draft) ?? '');
  const pending = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (draft === null || problem || draft === value) {
      pending.current = null;
      return;
    }
    const commit = () => { pending.current = null; save(draft); };
    pending.current = commit;
    const t = setTimeout(commit, 500);
    return () => clearTimeout(t);
    // `save` is a new function on every render and must not restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, problem, value]);

  useEffect(() => {
    const flush = () => pending.current?.();
    addEventListener('pagehide', flush);
    return () => { removeEventListener('pagehide', flush); flush(); };
  }, []);

  const shared = {
    value: draft ?? value, placeholder, maxLength, 'aria-invalid': problem !== '', 'aria-label': hideLabel ? label : undefined,
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onBlur: () => { pending.current?.(); if (!problem) setDraft(null); },
  };
  return (
    <label className="field">
      {!hideLabel && <span>{label}</span>}
      {lines ? <textarea rows={lines} {...shared} /> : <input {...shared} />}
      {problem ? <span className="error" role="alert">{problem}</span> : hint && <span className="muted small">{hint}</span>}
    </label>
  );
}
