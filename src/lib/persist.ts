// Личный слой при запуске: сохранённый слой проверяется против текущего контента так же, как файл при загрузке.
// Прогресс читает и пишет sync.ts.

import { validatePersonal } from '../core';
import type { ContentIndex, PersonalLayer } from '../core';
import type { Store } from './db';

export interface LoadedPersonal {
  layer: PersonalLayer | null;
  /** Сохранённый слой не прочитан: что сказать владельцу. */
  note: string;
}

export async function loadPersonal(store: Store, index: Pick<ContentIndex, 'questionById'>): Promise<LoadedPersonal> {
  const stored = await store.getKv('personal');
  if (stored === undefined) return { layer: null, note: '' };
  const parsed = validatePersonal(stored, index);
  if (parsed.ok) return { layer: parsed.layer, note: '' };
  return { layer: null, note: `Сохранённый личный слой не прочитан. ${parsed.error} Загрузите файл заново.` };
}
