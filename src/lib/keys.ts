// Клавиши кликера: пробел или Enter – перевернуть, 1, 2, 3 – оценка, Esc – выйти.
// Пробел и Enter на кнопке или ссылке в фокусе – это её нажатие: глобальная клавиша его не перехватывает.

import { onBeforeUnmount, onMounted } from 'vue';
import type { Grade } from '../core';
import { dialog } from './dialog';

const CONTROLS = 'button, a[href], input, select, textarea, summary, [role="button"], [contenteditable="true"]';
const TYPING = 'input, select, textarea, [contenteditable="true"]';

function closest(target: EventTarget | null, selector: string): Element | null {
  return target instanceof Element ? target.closest(selector) : null;
}

export type ClickerKey = { kind: 'flip' } | { kind: 'grade'; grade: Grade } | { kind: 'exit' };

/** Что значит нажатие для кликера; null – не наше (модификаторы, ввод текста, нажатие кнопки в фокусе). */
export function clickerKey(e: KeyboardEvent): ClickerKey | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;
  if (closest(e.target, TYPING)) return null;
  if (e.key === 'Escape') return { kind: 'exit' };
  if (e.key === ' ' || e.key === 'Enter') {
    if (closest(e.target, CONTROLS)) return null;
    return { kind: 'flip' };
  }
  if (e.key === '1') return { kind: 'grade', grade: 'no' };
  if (e.key === '2') return { kind: 'grade', grade: 'forgot' };
  if (e.key === '3') return { kind: 'grade', grade: 'yes' };
  return null;
}

/** Обработчик клавиш на время жизни экрана. Вернул true – клавиша обработана, прокрутки пробелом не будет. */
export function useClickerKeys(handler: (key: ClickerKey) => boolean): void {
  const onKey = (e: KeyboardEvent) => {
    if (dialog.value) return; // открыт диалог – клавиши его
    const key = clickerKey(e);
    if (key && handler(key)) e.preventDefault();
  };
  onMounted(() => document.addEventListener('keydown', onKey));
  onBeforeUnmount(() => document.removeEventListener('keydown', onKey));
}
