// Пропуски (SPEC 6.3): пункт чек-листа, не отмеченный в попытке, становится карточкой разминки –
// вопрос, пропущенный пункт и просьба сказать его одной фразой.
//   «знал» в новый день – +1; второй такой «знал» убирает пункт из очереди;
//   «знал» второй раз за тот же день не считается;
//   «забыл» и «не знал» обнуляют счёт;
//   пункт, снова пропущенный в новой попытке, тоже начинает счёт заново.
// Пропуск показывается, пока по нему нет засчитанного «знал» сегодня.

import { hasSheet } from './content';
import type { ContentIndex } from './content';
import { localDate } from './dates';
import { bumpActivity } from './progress';
import type { MissProgress, ProgressDoc } from './progress';
import type { Grade } from './srs';
import type { ChecklistItem, SheetQuestion } from './types';
import { own, withKey } from './util';
import type { Dict } from './util';

/** Столько «знал» в разные дни убирают пункт из очереди. */
export const MISS_KNOWN_TO_CLEAR = 2;

type Misses = ProgressDoc['misses'];

/** Пункты попытки -> пропуски: новые добавляются, уже лежащие начинают счёт заново. */
export function addMisses(misses: Misses, questionId: string, itemIds: readonly string[], now: number): Misses {
  if (!itemIds.length) return misses;
  let items: Dict<MissProgress> = own(misses, questionId) ?? {};
  for (const itemId of itemIds) {
    const prev = own(items, itemId);
    const miss: MissProgress = { ...prev, addedAt: now, known: 0, knownDate: null, lastSeen: prev?.lastSeen ?? 0 };
    items = withKey(items, itemId, miss);
  }
  return withKey(misses, questionId, items);
}

/** Пропуск ждёт показа: сегодня по нему ещё не было засчитанного «знал». */
export function isMissDue(miss: MissProgress, today: string): boolean {
  return miss.knownDate !== today;
}

/** Оценка карточки пропуска. Пропуска нет (уже ушёл) – документ не меняется. */
export function gradeMiss(doc: ProgressDoc, questionId: string, itemId: string, grade: Grade, now: number): ProgressDoc {
  const items = own(doc.misses, questionId);
  const miss = items && own(items, itemId);
  if (!items || !miss) return doc;

  const today = localDate(now);
  let next: MissProgress | undefined;
  if (grade === 'yes') {
    if (miss.knownDate === today) next = { ...miss, lastSeen: now };
    else {
      const known = miss.known + 1;
      next = known >= MISS_KNOWN_TO_CLEAR ? undefined : { ...miss, known, knownDate: today, lastSeen: now };
    }
  } else {
    next = { ...miss, known: 0, knownDate: null, lastSeen: now };
  }

  const left = withKey(items, itemId, next);
  const misses = withKey(doc.misses, questionId, Object.keys(left).length ? left : undefined);
  return bumpActivity({ ...doc, misses }, now);
}

export interface MissCard {
  question: SheetQuestion;
  item: ChecklistItem;
  miss: MissProgress;
}

/**
 * Пропуски, которые можно показать: вопрос есть в контенте, у него есть лист, пункт ещё в листе.
 * Остальные записи лежат в прогрессе, но не видны. Порядок – вопросы по контенту, пункты по листу.
 */
export function visibleMisses(index: ContentIndex, doc: ProgressDoc): MissCard[] {
  const out: MissCard[] = [];
  for (const question of index.questions) {
    const items = own(doc.misses, question.id);
    if (!items || !hasSheet(question)) continue;
    for (const item of question.mustInclude) {
      const miss = own(items, item.id);
      if (miss) out.push({ question, item, miss });
    }
  }
  return out;
}

/** Видимые пропуски, которые ждут показа сегодня. */
export function dueMisses(index: ContentIndex, doc: ProgressDoc, now: number): MissCard[] {
  const today = localDate(now);
  return visibleMisses(index, doc).filter((c) => isMissDue(c.miss, today));
}
