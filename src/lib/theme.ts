// Тема: по системной настройке или явно светлая или тёмная (настройка в прогрессе). Цвета – переменные CSS
// в styles/base.css; здесь только атрибут data-theme и цвет панели браузера.

import type { Theme } from '../core';

const COLORS = { light: '#f4f3ef', dark: '#12151b' } as const;

let media: MediaQueryList | null = null;
let current: Theme = 'system';

function effective(theme: Theme): 'light' | 'dark' {
  if (theme !== 'system') return theme;
  return media?.matches ? 'dark' : 'light';
}

function paint(): void {
  const root = document.documentElement;
  if (current === 'system') delete root.dataset.theme;
  else root.dataset.theme = current;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = COLORS[effective(current)];
}

export function applyTheme(theme: Theme): void {
  if (!media && typeof matchMedia === 'function') {
    media = matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', paint);
  }
  current = theme;
  paint();
}
