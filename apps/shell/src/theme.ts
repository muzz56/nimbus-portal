import type { Theme } from '@nimbus/contracts';

const KEY = 'nimbus.theme';

export function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    /* ignore */
  }
  return 'dark'; // dark by default, like the rest of Nimbus
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#121433' : '#f5f4ff');
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* ignore */
  }
}
