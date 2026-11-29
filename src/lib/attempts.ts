// Попытка ответа вслух: документ в хранилище attempts и файл attempts/<id>.json в архиве (APP-STAGE2, раздел 6).
// Ядро ведёт по вопросу только счётчики, дату показа и пропуски; сама попытка – здесь.

import { isPlainObject } from '../core';

export interface AttemptRecord {
  /** Версия формата записи попытки. */
  v: 1;
  /** Имя файлов в архиве: attempts/<id>.json и attempts/<id>.webm. Вид – 20261129-103012-au55.q09. */
  id: string;
  questionId: string;
  /** Начало ответа (ms). */
  startedAt: number;
  /** Длительность ответа (ms). */
  durationMs: number;
  /** Подготовка перед ответом (ms); 0 – без неё. */
  prepMs: number;
  /** План в минутах: длина ответа вопроса или 5 у короткого варианта. */
  plannedMinutes: number;
  /** Короткий вариант на 5 минут вместо полного. */
  short: boolean;
  /** Была ли запись голоса. */
  recorded: boolean;
  /** Тип записи (audio/webm;codecs=opus, audio/mp4…); null – без записи. */
  mimeType: string | null;
  /** Отмеченные пункты чек-листа в порядке листа. */
  checked: string[];
  /** Покрытие в процентах; null – у заготовки, листа нет. */
  coverage: number | null;
  contentVersion: number;
}

/** Безопасное имя файла попытки: латиница, цифры, точка, дефис и подчёркивание, без «..». */
export const SAFE_ID = /^[A-Za-z0-9](?:[A-Za-z0-9_-]|\.(?!\.)){0,159}$/;

/** id попытки по местному времени начала: 20261129-103012-au55.q09. Повтор – с суффиксом -2, -3… */
export function attemptId(questionId: string, startedAt: number, taken: ReadonlySet<string> = new Set()): string {
  const d = new Date(startedAt);
  const p = (n: number) => String(n).padStart(2, '0');
  const base = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${questionId}`;
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  return id;
}

const finite = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/**
 * Запись попытки из архива. id берётся из имени файла и должен совпасть с полем id.
 * Без вопроса или времени начала – null: такую запись не восстановить. Остальное приводится к типам.
 */
export function parseAttempt(raw: unknown, id: string): AttemptRecord | null {
  if (!isPlainObject(raw) || raw.id !== id || !SAFE_ID.test(id)) return null;
  if (typeof raw.questionId !== 'string' || !raw.questionId) return null;
  if (typeof raw.startedAt !== 'number' || !Number.isFinite(raw.startedAt)) return null;
  const checked = Array.isArray(raw.checked) ? raw.checked.filter((x): x is string => typeof x === 'string') : [];
  return {
    v: 1,
    id,
    questionId: raw.questionId,
    startedAt: raw.startedAt,
    durationMs: Math.max(0, finite(raw.durationMs, 0)),
    prepMs: Math.max(0, finite(raw.prepMs, 0)),
    plannedMinutes: Math.max(0, finite(raw.plannedMinutes, 0)),
    short: raw.short === true,
    recorded: raw.recorded === true,
    mimeType: typeof raw.mimeType === 'string' && raw.mimeType ? raw.mimeType : null,
    checked,
    coverage: typeof raw.coverage === 'number' && Number.isFinite(raw.coverage) ? raw.coverage : null,
    contentVersion: finite(raw.contentVersion, 0),
  };
}

/** Новые попытки – первыми. */
export function sortAttempts(list: readonly AttemptRecord[]): AttemptRecord[] {
  return [...list].sort((a, b) => b.startedAt - a.startedAt || (a.id < b.id ? 1 : -1));
}
