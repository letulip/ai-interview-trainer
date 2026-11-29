// Вопросы вслух: покрытие чек-листа и расписание следующего показа (SPEC 6.2).
//   меньше 50 %  – завтра;
//   50–79 %      – через 3 дня;
//   80 % и выше  – через 7 дней, при следующем таком же результате – через 14, затем через 30 (и дальше 30);
//   результат ниже 80 % сбрасывает ступень.
// Повторный ответ до даты показа: 80 % и выше – ступень и дата не меняются (как досрочный верный ответ в srs.ts);
// ниже 80 % – по общему правилу: ступень сбрасывается, дата – завтра или через 3 дня.
// Покрытие считается по пунктам текущего листа: пункты, которых в листе больше нет, не учитываются,
// новые пункты листа считаются несказанными. Процент – с округлением вниз, поэтому 79,9 % – это 79, а не 80.

import { hasSheet } from './content';
import { addDays, daysBetween, localDate } from './dates';
import { addMisses } from './misses';
import { bumpActivity } from './progress';
import type { ProgressDoc, QuestionProgress } from './progress';
import type { Question } from './types';
import { own, withKey } from './util';

export const PASS_PERCENT = 80;
export const MID_PERCENT = 50;
/** Ниже MID_PERCENT – завтра. */
export const LOW_DAYS = 1;
/** От MID_PERCENT до PASS_PERCENT – через 3 дня. */
export const MID_DAYS = 3;
/** Лестница для PASS_PERCENT и выше: ступень 1 – 7 дней, 2 – 14, 3 и дальше – 30. */
export const QUESTION_LADDER: readonly number[] = [7, 14, 30];

export interface Coverage {
  /** Сколько пунктов текущего листа отмечено. */
  checked: number;
  /** Сколько пунктов в текущем листе. */
  total: number;
  /** Процент с округлением вниз. */
  percent: number;
  /** Отмеченные пункты текущего листа, в порядке листа. */
  checkedIds: string[];
  /** Неотмеченные пункты текущего листа, в порядке листа: они уходят в пропуски. */
  missedIds: string[];
}

/** Покрытие отметок по текущему листу; у заготовки – null. Отметки пунктов, которых в листе нет, не учитываются. */
export function coverageOf(q: Question, checked: Iterable<string>): Coverage | null {
  if (!hasSheet(q)) return null;
  const marked = new Set(checked);
  const ids = q.mustInclude.map((item) => item.id);
  const checkedIds = ids.filter((id) => marked.has(id));
  const missedIds = ids.filter((id) => !marked.has(id));
  const total = ids.length;
  return {
    checked: checkedIds.length,
    total,
    percent: total ? Math.floor((100 * checkedIds.length) / total) : 0,
    checkedIds,
    missedIds,
  };
}

export interface Schedule {
  /** Новая ступень лестницы (0 – результат ниже 80 %). */
  step: number;
  /** Через сколько дней следующий показ. */
  days: number;
  /** Дата следующего показа ГГГГ-ММ-ДД. */
  due: string;
  /** Есть только у повтора до даты показа с 80 % и выше: ступень и дата остались прежними. */
  kept?: true;
}

/**
 * Следующий показ по проценту покрытия. prevStep – ступень до этой попытки, today – местная дата попытки,
 * prevDue – дата показа до этой попытки (null – вопрос ещё не оценивался).
 * Ответ до prevDue с 80 % и выше ничего не двигает; ниже 80 % идёт по общему правилу.
 */
export function scheduleQuestion(prevStep: number, percent: number, today: string, prevDue: string | null = null): Schedule {
  if (percent >= PASS_PERCENT) {
    if (prevDue !== null && daysBetween(today, prevDue) > 0) {
      return { step: prevStep, days: daysBetween(today, prevDue), due: prevDue, kept: true };
    }
    const step = Math.min(Math.max(prevStep, 0) + 1, QUESTION_LADDER.length);
    const days = QUESTION_LADDER[step - 1] as number;
    return { step, days, due: addDays(today, days) };
  }
  const days = percent < MID_PERCENT ? LOW_DAYS : MID_DAYS;
  return { step: 0, days, due: addDays(today, days) };
}

export function emptyQuestionProgress(): QuestionProgress {
  return { attempts: 0, lastAt: 0, lastScoredAt: null, lastChecked: [], step: 0, due: null };
}

export interface AttemptOutcome {
  progress: ProgressDoc;
  /** null у заготовки: попытка без покрытия. */
  coverage: Coverage | null;
  /** null у заготовки: попытка без даты показа. */
  schedule: Schedule | null;
}

/**
 * «Сохранить попытку»: вопрос получает дату следующего показа, неотмеченные пункты уходят в пропуски,
 * счётчик попыток с прошлого архива растёт. У заготовки (stub) – только счётчики: без покрытия и без даты.
 * Саму попытку (длительность, запись, отметки, покрытие) интерфейс кладёт в хранилище attempts.
 */
export function recordAttempt(doc: ProgressDoc, q: Question, checked: Iterable<string>, now: number): AttemptOutcome {
  const prev = own(doc.questions, q.id) ?? emptyQuestionProgress();
  const coverage = coverageOf(q, checked);
  const archive = { ...doc.archive, attemptsSinceExport: doc.archive.attemptsSinceExport + 1 };

  if (!coverage) {
    const next: QuestionProgress = { ...prev, attempts: prev.attempts + 1, lastAt: now };
    const progress = bumpActivity({ ...doc, questions: withKey(doc.questions, q.id, next), archive }, now);
    return { progress, coverage: null, schedule: null };
  }

  const schedule = scheduleQuestion(prev.step, coverage.percent, localDate(now), prev.due);
  const next: QuestionProgress = {
    ...prev,
    attempts: prev.attempts + 1,
    lastAt: now,
    lastScoredAt: now,
    lastChecked: coverage.checkedIds,
    step: schedule.step,
    due: schedule.due,
  };
  const progress = bumpActivity(
    {
      ...doc,
      questions: withKey(doc.questions, q.id, next),
      misses: addMisses(doc.misses, q.id, coverage.missedIds, now),
      archive,
    },
    now,
  );
  return { progress, coverage, schedule };
}

export interface QuestionState {
  attempts: number;
  /** Время последней попытки (ms) или null. */
  lastAt: number | null;
  /** Покрытие последней оценённой попытки по текущему листу; null – не оценивался или заготовка. */
  coverage: Coverage | null;
  /** Дата следующего показа или null. */
  due: string | null;
  /** Дней до показа: 0 – сегодня, отрицательное – просрочен на столько дней; null – даты нет. */
  dueIn: number | null;
  /** Пора показывать: дата показа сегодня или раньше. */
  isDue: boolean;
  step: number;
}

/** Состояние вопроса для экранов. today – местная дата (localDate(now)). */
export function questionState(q: Question, doc: ProgressDoc, today: string): QuestionState {
  const p = own(doc.questions, q.id);
  if (!p) return { attempts: 0, lastAt: null, coverage: null, due: null, dueIn: null, isDue: false, step: 0 };
  const due = hasSheet(q) ? p.due : null;
  const dueIn = due === null ? null : daysBetween(today, due);
  return {
    attempts: p.attempts,
    lastAt: p.attempts > 0 ? p.lastAt : null,
    coverage: p.lastScoredAt !== null ? coverageOf(q, p.lastChecked) : null,
    due,
    dueIn,
    isDue: dueIn !== null && dueIn <= 0,
    step: p.step,
  };
}
