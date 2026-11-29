// Подтверждение внутри приложения, а не window.confirm: одинаково выглядит в браузере и в установленном PWA.

import { shallowRef } from 'vue';

export interface DialogOptions {
  title: string;
  /** Строки текста под заголовком. */
  lines?: string[];
  ok: string;
  cancel?: string;
  /** Опасное действие: кнопка подтверждения красная, фокус – на «Отмена». */
  danger?: boolean;
}

export interface OpenDialog extends DialogOptions {
  resolve: (ok: boolean) => void;
}

export const dialog = shallowRef<OpenDialog | null>(null);

/** Показывает диалог; true – владелец подтвердил. Новый диалог закрывает прежний как «Отмена». */
export function confirmDialog(options: DialogOptions): Promise<boolean> {
  dialog.value?.resolve(false);
  return new Promise((resolve) => {
    const open: OpenDialog = {
      ...options,
      resolve: (ok) => {
        if (dialog.value === open) dialog.value = null;
        resolve(ok);
      },
    };
    dialog.value = open;
  });
}
