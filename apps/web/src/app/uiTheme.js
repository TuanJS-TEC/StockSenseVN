// VITE_UI_THEME picks the app layout: 'focus' (default since 2026-11-19, 4 columns + symbol pop-up) or 'classic'
// (the earlier sidebar layout, where opening a symbol goes to /symbols/:symbol). Focus styles only apply under
// <html data-ui="focus">, so 'classic' renders exactly as before.
export const UI_FOCUS = import.meta.env.VITE_UI_THEME !== 'classic';

const THEME_KEY = 'ss-theme';

export function initUi() {
  if (!UI_FOCUS) return;
  document.documentElement.dataset.ui = 'focus';
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
  } catch { /* storage blocked: follow the system theme */ }
}

export function currentTheme() {
  return document.documentElement.dataset.theme
    ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}

export function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(THEME_KEY, theme); } catch { /* not remembered */ }
}
