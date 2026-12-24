import { useState } from 'react';

/** Small per-browser choices. Synchronous, so pages open in the right colours. */
function stored<T extends string>(key: string, options: readonly T[]): [() => T, (v: T) => void] {
  return [() => options.find((o) => o === localStorage.getItem(key)) ?? options[0]!, (v) => localStorage.setItem(key, v)];
}

export const THEMES = ['system', 'light', 'dark'] as const;
const [getTheme, setTheme] = stored('theme', THEMES);
const [getStyle, setStyle] = stored('citation-style', ['apa', 'mla', 'chicago'] as const);

export function applyTheme(theme = getTheme()) {
  document.documentElement.dataset.theme = theme;
}
export function useTheme() {
  const [theme, set] = useState(getTheme);
  return [theme, (t: (typeof THEMES)[number]) => { setTheme(t); applyTheme(t); set(t); }] as const;
}
export function useCitationStyle() {
  const [style, set] = useState(getStyle);
  return [style, (s: typeof style) => { setStyle(s); set(s); }] as const;
}
