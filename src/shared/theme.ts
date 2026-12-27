import type { DarkModeSetting } from './types';

export function resolveTheme(mode: DarkModeSetting): 'dark' | 'light' {
  if (mode === 'on') return 'dark';
  if (mode === 'off') return 'light';
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyUiTheme(mode: DarkModeSetting): void {
  const resolved = resolveTheme(mode);
  document.documentElement.setAttribute('data-theme', resolved);
}
