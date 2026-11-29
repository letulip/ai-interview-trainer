// Общее для модульных тестов: индекс на выдуманных фикстурах и местное время.
import { buildContentIndex, contentFilesFromGlob } from '../../src/core/content';
import type { ContentIndex } from '../../src/core/content';
import type { Question, SheetQuestion } from '../../src/core/types';

const glob = import.meta.glob('../fixtures/content/**/*.json', { eager: true, import: 'default' });

export const fixtureFiles = contentFilesFromGlob(glob, '../fixtures/content/');

export function fixtureIndex(): ContentIndex {
  return buildContentIndex(fixtureFiles);
}

/** Метка времени по местным часам: at('2026-11-29', 10) – 10:00 этого дня там, где идут тесты. */
export function at(date: string, hour = 10, minute = 0): number {
  const p = (n: number) => String(n).padStart(2, '0');
  return new Date(`${date}T${p(hour)}:${p(minute)}:00`).getTime();
}

export function question(index: ContentIndex, id: string): Question {
  const q = index.questionById.get(id);
  if (!q) throw new Error(`нет вопроса ${id} в фикстурах`);
  return q;
}

export function sheetQuestion(index: ContentIndex, id: string): SheetQuestion {
  const q = question(index, id);
  if (q.status === 'stub') throw new Error(`${id} – заготовка`);
  return q;
}
