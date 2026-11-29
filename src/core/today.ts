// Экран «Сегодня»: очередь разминки, порция новых понятий, вопрос дня, серия дней, напоминание об архиве.
// Всё считается от текущего контента: записи прогресса о пропавших id не видны (APP-STAGE2, раздел 5).
// Распад уровней (progress.decayProgress) интерфейс применяет при загрузке прогресса, до этих функций.

import { hasSheet } from './content';
import type { ContentIndex } from './content';
import { addDays, daysBetween, localDate } from './dates';
import { dueMisses, gradeMiss } from './misses';
import { cardOf, gradeConcept, isStarted } from './progress';
import type { GradeResult, ProgressDoc } from './progress';
import { shuffle } from './random';
import { DIRECTIONS, formDue } from './srs';
import type { Direction, Grade } from './srs';
import type { ChecklistItem, Concept, Question, SheetQuestion } from './types';
import { own } from './util';

export type WarmupItem =
  | { kind: 'concept'; key: string; concept: Concept; dir: Direction }
  | { kind: 'miss'; key: string; question: SheetQuestion; item: ChecklistItem };

/**
 * Все карточки, которые ждут разминки, в порядке контента: сначала формы понятий, потом пропуски.
 * Форма понятия ждёт, если понятие начато и форма доступна по движку (srs.formDue): ниже гейта расписания
 * (уровни 0–2, шаги заучивания) или срок наступил. Неначатые понятия сюда не попадают – их вводит «Новые понятия».
 */
export function warmupDue(index: ContentIndex, doc: ProgressDoc, now: number): WarmupItem[] {
  const items: WarmupItem[] = [];
  for (const concept of index.concepts) {
    if (!isStarted(doc, concept.id)) continue;
    const card = cardOf(doc, concept.id);
    for (const dir of DIRECTIONS) {
      if (formDue(card[dir], now)) items.push({ kind: 'concept', key: `c:${concept.id}:${dir}`, concept, dir });
    }
  }
  for (const { question, item } of dueMisses(index, doc, now)) {
    items.push({ kind: 'miss', key: `m:${question.id}:${item.id}`, question, item });
  }
  return items;
}

export interface WarmupQueue {
  /** Сколько карточек ждёт всего, до лимита: это число на экране «Сегодня». */
  total: number;
  /** Очередь: всё ждущее, перемешанное с зерном, не длиннее лимита. */
  items: WarmupItem[];
}

/** Очередь разминки. limit по умолчанию – settings.warmupLimit. */
export function warmupQueue(
  index: ContentIndex,
  doc: ProgressDoc,
  { now, seed, limit = doc.settings.warmupLimit }: { now: number; seed: number; limit?: number },
): WarmupQueue {
  const due = warmupDue(index, doc, now);
  return { total: due.length, items: shuffle(due, seed).slice(0, Math.max(0, limit)) };
}

/** Оценка карточки разминки: «Не знал» – no, «Забыл» – forgot, «Знал» – yes. */
export function gradeWarmupItem(doc: ProgressDoc, item: WarmupItem, grade: Grade, now: number): GradeResult {
  if (item.kind === 'concept') return gradeConcept(doc, item.concept.id, item.dir, grade, now, 'cards');
  return { progress: gradeMiss(doc, item.question.id, item.item.id, grade, now), hint: '' };
}

/**
 * Порция новых понятий: модули по order, внутри модуля – по уровню, затем по порядку в файле.
 * Начатые не предлагаются. moduleId – «Учить новые из этого модуля». limit по умолчанию – settings.newBatch.
 */
export function newConcepts(
  index: ContentIndex,
  doc: ProgressDoc,
  { limit = doc.settings.newBatch, moduleId }: { limit?: number; moduleId?: string } = {},
): Concept[] {
  const out: Concept[] = [];
  for (const mod of index.modules) {
    if (moduleId !== undefined && mod.id !== moduleId) continue;
    const fresh = mod.concepts
      .map((concept, i) => ({ concept, i }))
      .filter(({ concept }) => !isStarted(doc, concept.id))
      .sort((a, b) => a.concept.level - b.concept.level || a.i - b.i);
    for (const { concept } of fresh) {
      if (out.length >= limit) return out;
      out.push(concept);
    }
  }
  return out;
}

/**
 * Вопрос дня:
 * 1) самый просроченный вопрос с листом ответа (дата показа сегодня или раньше; при равенстве – первый по контенту);
 * 2) иначе – первый неотвеченный вопрос с листом из модуля с наименьшей волной (при равной волне – по order);
 * 3) иначе – любой неотвеченный: первый в том же порядке. Нет и таких – null.
 * «Неотвеченный с листом» – ни одной попытки по чек-листу; «неотвеченный» – ни одной попытки вообще.
 */
export function questionOfDay(index: ContentIndex, doc: ProgressDoc, now: number): Question | null {
  const today = localDate(now);
  let best: Question | null = null;
  let bestDue = '';
  for (const q of index.questions) {
    const due = hasSheet(q) ? own(doc.questions, q.id)?.due : null;
    if (due && due <= today && (best === null || due < bestDue)) {
      best = q;
      bestDue = due;
    }
  }
  if (best) return best;

  const byWave = [...index.modules].sort((a, b) => a.wave - b.wave || a.order - b.order);
  for (const mod of byWave) {
    for (const q of mod.questions) {
      if (hasSheet(q) && (own(doc.questions, q.id)?.lastScoredAt ?? null) === null) return q;
    }
  }
  for (const mod of byWave) {
    for (const q of mod.questions) {
      if ((own(doc.questions, q.id)?.attempts ?? 0) === 0) return q;
    }
  }
  return null;
}

export interface Streak {
  /** Дней подряд с занятиями, считая сегодня или, если сегодня ещё не занимались, вчера. */
  days: number;
  /** Сегодня уже было хотя бы одно действие. */
  today: boolean;
}

/** Серия дней подряд по activity: день засчитан, если в нём была хотя бы одна оценка или попытка. */
export function streak(doc: ProgressDoc, now: number): Streak {
  const today = localDate(now);
  const active = (day: string) => (own(doc.activity, day) ?? 0) > 0;
  const activeToday = active(today);
  let day = activeToday ? today : addDays(today, -1);
  let days = 0;
  const max = Object.keys(doc.activity).length;
  while (days < max && active(day)) {
    days += 1;
    day = addDays(day, -1);
  }
  return { days, today: activeToday };
}

/** Напоминание скачать архив: с прошлого архива прошло больше 7 дней. */
export const ARCHIVE_REMIND_DAYS = 7;
/** …или 10 попыток. */
export const ARCHIVE_REMIND_ATTEMPTS = 10;

/**
 * Пора напомнить про архив: с прошлого архива больше 7 календарных дней или 10 попыток и больше.
 * Архива ещё не было – дни считаются от первого дня с занятиями; занятий не было – напоминать не о чем.
 */
export function archiveReminder(doc: ProgressDoc, now: number): boolean {
  if (doc.archive.attemptsSinceExport >= ARCHIVE_REMIND_ATTEMPTS) return true;
  const since =
    doc.archive.lastExportAt !== null ? localDate(doc.archive.lastExportAt) : Object.keys(doc.activity).sort()[0];
  if (since === undefined) return false;
  return daysBetween(since, localDate(now)) > ARCHIVE_REMIND_DAYS;
}

export interface TodaySummary {
  warmup: WarmupQueue;
  newBatch: Concept[];
  questionOfDay: Question | null;
  streak: Streak;
  archiveReminder: boolean;
}

/** Всё для экрана «Сегодня» одним вызовом. */
export function todaySummary(index: ContentIndex, doc: ProgressDoc, { now, seed }: { now: number; seed: number }): TodaySummary {
  return {
    warmup: warmupQueue(index, doc, { now, seed }),
    newBatch: newConcepts(index, doc),
    questionOfDay: questionOfDay(index, doc, now),
    streak: streak(doc, now),
    archiveReminder: archiveReminder(doc, now),
  };
}
