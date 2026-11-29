// Документ прогресса: один JSON со schemaVersion. Живёт в IndexedDB (kv: progress) и в архиве (progress.json).
// Все функции чистые: возвращают новый документ и не меняют переданный.
//
// Миграции: отгруженный шаг не правится. Новая схема – новый шаг `if (v < N)` в migrate() и тест перехода из N-1.
// Пропавшие id: записи о понятиях, вопросах и пунктах, которых нет в текущем контенте, не удаляются никогда –
// показ строится от контента, поэтому они просто не видны.

import { isLocalDate, localDate } from './dates';
import { applyAnswer, decayForm, FORM_MAX, newForm } from './srs';
import type { CardProgress, Direction, Form, Grade, SrsMode } from './srs';
import { cloneJson, isPlainObject, own, withKey } from './util';
import type { Dict } from './util';

// Хранилище пишет рядом с прогрессом progress.meta { rev, schemaVersion } и не пишет поверх более новой схемы
// (src/lib/db.ts, writeProgress). Новая схема – новый шаг в migrate(), запись – по-прежнему с meta.
export const SCHEMA_VERSION = 1;

/** Состояние вопроса. Расписание – в questions.ts. */
export interface QuestionProgress {
  /** Все сохранённые попытки, включая попытки заготовки. */
  attempts: number;
  /** Время последней попытки (ms). */
  lastAt: number;
  /** Время последней попытки с листом ответа (ms); null – вопрос ещё ни разу не оценивался по чек-листу. */
  lastScoredAt: number | null;
  /** Отмеченные пункты последней оценённой попытки. Покрытие по ним считается против текущего листа. */
  lastChecked: string[];
  /** Ступень лестницы 7 – 14 – 30 дней: сколько раз подряд было 80 % и выше (0..3). */
  step: number;
  /** Дата следующего показа ГГГГ-ММ-ДД; null – вопрос ещё не оценивался. */
  due: string | null;
}

/** Пропуск: пара «вопрос, пункт чек-листа». Лежит в misses[questionId][itemId]. */
export interface MissProgress {
  /** Когда пункт в последний раз попал в пропуски (ms). */
  addedAt: number;
  /** Сколько «знал» в разные дни с последнего сброса (0 или 1): на втором пункт уходит из очереди. */
  known: number;
  /** Дата последнего засчитанного «знал»; null – после сброса ещё не было. */
  knownDate: string | null;
  /** Последняя оценка (ms); 0 – ещё не показывался. */
  lastSeen: number;
}

export type Theme = 'system' | 'light' | 'dark';
export const THEMES: readonly Theme[] = ['system', 'light', 'dark'];

export interface Settings {
  /** Размер порции новых понятий. */
  newBatch: number;
  /** Сколько карточек максимум в одной разминке. */
  warmupLimit: number;
  theme: Theme;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = { newBatch: 7, warmupLimit: 20, theme: 'system' };
export const SETTINGS_LIMITS = { newBatch: { min: 1, max: 30 }, warmupLimit: { min: 5, max: 200 } } as const;

export interface ArchiveInfo {
  /** Когда скачан последний архив (ms); null – ещё ни разу. */
  lastExportAt: number | null;
  /** Попыток с тех пор. */
  attemptsSinceExport: number;
}

export interface ProgressDoc {
  schemaVersion: typeof SCHEMA_VERSION;
  /** id понятия -> обе формы. Запись появляется после первой самооценки: это и есть «понятие начато». */
  concepts: Dict<CardProgress>;
  questions: Dict<QuestionProgress>;
  /** id вопроса -> id пункта -> пропуск. */
  misses: Dict<Dict<MissProgress>>;
  /** Местная дата ГГГГ-ММ-ДД -> число действий за день (оценки и попытки). По ней считается серия дней. */
  activity: Dict<number>;
  settings: Settings;
  archive: ArchiveInfo;
}

export function defaultProgress(): ProgressDoc {
  return {
    schemaVersion: SCHEMA_VERSION,
    concepts: {},
    questions: {},
    misses: {},
    activity: {},
    settings: { ...DEFAULT_SETTINGS },
    archive: { lastExportAt: null, attemptsSinceExport: 0 },
  };
}

/** Прогресс записан более новой версией приложения: читать его эта версия не умеет, затирать нельзя. */
export class ProgressSchemaError extends Error {
  readonly schemaVersion: number;
  constructor(schemaVersion: number) {
    super(
      `Прогресс записан более новой версией приложения (схема ${schemaVersion}, эта версия понимает до ${SCHEMA_VERSION}). ` +
        'Обновите приложение.',
    );
    this.name = 'ProgressSchemaError';
    this.schemaVersion = schemaVersion;
  }
}

/** Версия схемы сырого документа: нет поля или оно не целое неотрицательное число – схема 0. */
export function schemaOf(raw: unknown): number {
  if (!isPlainObject(raw)) return 0;
  const v = raw.schemaVersion;
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0;
}

/** Нужна ли миграция (а значит, и снимок progress.bak перед ней). */
export function needsMigration(raw: unknown): boolean {
  return schemaOf(raw) < SCHEMA_VERSION;
}

/**
 * Приводит сырой документ к текущей схеме. Мусор на входе даёт прогресс по умолчанию.
 * Более новая схема – ProgressSchemaError. Вход не меняется.
 */
export function migrate(raw: unknown): ProgressDoc {
  const doc: Record<string, unknown> = isPlainObject(raw) ? cloneJson(raw) : {};
  const v = schemaOf(doc);
  if (v > SCHEMA_VERSION) throw new ProgressSchemaError(v);

  // v1 (29.11.2026): первый документ прогресса. Схема 0 – документ без schemaVersion: те же поля, без версии.
  // Всё, что похоже на прогресс, сохраняется; недостающее заполняется ниже, в normalize().
  if (v < 1) {
    doc.schemaVersion = 1;
  }

  // Будущие шаги – здесь, по возрастанию версии: if (v < 2) { …; doc.schemaVersion = 2; }

  return normalize(doc);
}

export type ProgressCheck = { ok: true; schemaVersion: number } | { ok: false; reason: string };

/** Проверка «похоже на прогресс» перед импортом: отсекает чужие и битые файлы до замены прогресса. */
export function inspectProgress(raw: unknown): ProgressCheck {
  if (!isPlainObject(raw)) return { ok: false, reason: 'Это не прогресс тренажёра: ожидался объект JSON.' };
  const v = raw.schemaVersion;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) {
    return { ok: false, reason: 'Это не прогресс тренажёра: нет версии схемы.' };
  }
  if (v > SCHEMA_VERSION) return { ok: false, reason: new ProgressSchemaError(v).message };
  for (const key of ['concepts', 'questions', 'misses'] as const) {
    if (!isPlainObject(raw[key])) return { ok: false, reason: `Это не прогресс тренажёра: нет раздела ${key}.` };
  }
  return { ok: true, schemaVersion: v };
}

export function looksLikeProgress(raw: unknown): boolean {
  return inspectProgress(raw).ok;
}

export interface ProgressSummary {
  /** Начатых понятий. */
  concepts: number;
  /** Вопросов хотя бы с одной попыткой. */
  questions: number;
  /** Попыток всего. */
  attempts: number;
  /** Пунктов в пропусках. */
  misses: number;
  /** Дней с занятиями. */
  days: number;
  /** Последний день с занятиями или null. */
  lastDay: string | null;
}

/** Сводка для подтверждения перед заменой прогресса архивом. Считает всё, что лежит в документе, включая пропавшие id. */
export function summarizeProgress(doc: ProgressDoc): ProgressSummary {
  const questions = Object.values(doc.questions).filter((q) => q.attempts > 0);
  const days = Object.keys(doc.activity).sort();
  return {
    concepts: Object.keys(doc.concepts).length,
    questions: questions.length,
    attempts: questions.reduce((n, q) => n + q.attempts, 0),
    misses: Object.values(doc.misses).reduce((n, items) => n + Object.keys(items).length, 0),
    days: days.length,
    lastDay: days[days.length - 1] ?? null,
  };
}

/** Понятие начато – после первой самооценки у него есть запись. */
export function isStarted(doc: ProgressDoc, conceptId: string): boolean {
  return own(doc.concepts, conceptId) !== undefined;
}

/** Прогресс понятия; у неначатого – пустые формы (без записи в документ). */
export function cardOf(doc: ProgressDoc, conceptId: string): CardProgress {
  return own(doc.concepts, conceptId) ?? { fwd: newForm(), rev: newForm(), lastSeen: 0 };
}

export interface GradeResult {
  progress: ProgressDoc;
  /** Подсказка движка для интерфейса, может быть пустой. */
  hint: string;
}

/**
 * Самооценка формы понятия: «Новые понятия» (первая проверка – стороной fwd) и разминка.
 * Первая оценка создаёт запись – с этого момента понятие начато.
 */
export function gradeConcept(
  doc: ProgressDoc,
  conceptId: string,
  dir: Direction,
  grade: Grade,
  now: number,
  mode: SrsMode = 'cards',
): GradeResult {
  const card = cardOf(doc, conceptId);
  const { form, hint } = applyAnswer(card[dir], { grade, mode, now });
  const next: CardProgress = { ...card, [dir]: form, lastSeen: now };
  return { progress: bumpActivity({ ...doc, concepts: withKey(doc.concepts, conceptId, next) }, now), hint };
}

/**
 * Распад уровней при долгой просрочке (srs.decayForm) по всем понятиям, на копиях форм.
 * Звать при загрузке прогресса и при смене дня. Ничего не изменилось – возвращает тот же объект.
 */
export function decayProgress(doc: ProgressDoc, now: number): ProgressDoc {
  let changed = false;
  const concepts = Object.fromEntries(
    Object.entries(doc.concepts).map(([id, card]) => {
      const fwd = { ...card.fwd };
      const rev = { ...card.rev };
      decayForm(fwd, now);
      decayForm(rev, now);
      if (sameForm(fwd, card.fwd) && sameForm(rev, card.rev)) return [id, card];
      changed = true;
      return [id, { ...card, fwd, rev }];
    }),
  );
  return changed ? { ...doc, concepts } : doc;
}

/** Новые настройки; числа зажимаются в SETTINGS_LIMITS, неизвестная тема игнорируется. */
export function updateSettings(doc: ProgressDoc, patch: Partial<Settings>): ProgressDoc {
  return { ...doc, settings: normalizeSettings({ ...doc.settings, ...patch }) };
}

/** Архив скачан: счётчик попыток с прошлого архива обнуляется. */
export function markExported(doc: ProgressDoc, now: number): ProgressDoc {
  return { ...doc, archive: { lastExportAt: now, attemptsSinceExport: 0 } };
}

/** +1 действие в activity за местную дату now. Зовут функции оценки и сохранения попытки. */
export function bumpActivity(doc: ProgressDoc, now: number): ProgressDoc {
  const day = localDate(now);
  return { ...doc, activity: withKey(doc.activity, day, (own(doc.activity, day) ?? 0) + 1) };
}

// --- нормализация: документ после миграций приводится к типам текущей схемы ---
// Лишние поля верхнего уровня и записей сохраняются (ничего не теряем), испорченные значения заменяются по умолчанию,
// записи, которые не объекты, отбрасываются: в них нет данных.

function normalize(doc: Record<string, unknown>): ProgressDoc {
  const base = defaultProgress();
  return {
    ...doc,
    schemaVersion: SCHEMA_VERSION,
    concepts: mapRecord(doc.concepts, normalizeCard),
    questions: mapRecord(doc.questions, normalizeQuestion),
    misses: mapRecord(doc.misses, (items) => {
      const out = mapRecord(items, normalizeMiss);
      return Object.keys(out).length ? out : undefined;
    }),
    activity: mapRecord(doc.activity, (n, day) => (isLocalDate(day) && typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : undefined)),
    settings: normalizeSettings(isPlainObject(doc.settings) ? { ...base.settings, ...doc.settings } : base.settings),
    archive: normalizeArchive(doc.archive),
  };
}

function mapRecord<T>(raw: unknown, fn: (value: unknown, key: string) => T | undefined): Dict<T> {
  if (!isPlainObject(raw)) return {};
  const entries: [string, T][] = [];
  for (const [k, v] of Object.entries(raw)) {
    const out = fn(v, k);
    if (out !== undefined) entries.push([k, out]);
  }
  return Object.fromEntries(entries);
}

function normalizeCard(raw: unknown): CardProgress | undefined {
  if (!isPlainObject(raw)) return undefined;
  return { ...raw, fwd: normalizeForm(raw.fwd), rev: normalizeForm(raw.rev), lastSeen: num(raw.lastSeen, 0) };
}

function normalizeForm(raw: unknown): Form {
  if (!isPlainObject(raw)) return newForm();
  return {
    lvl: int(raw.lvl, 0, FORM_MAX),
    due: num(raw.due, 0),
    peak: int(raw.peak, 0, FORM_MAX),
    correct: int(raw.correct, 0, Number.MAX_SAFE_INTEGER),
    wrong: int(raw.wrong, 0, Number.MAX_SAFE_INTEGER),
  };
}

function normalizeQuestion(raw: unknown): QuestionProgress | undefined {
  if (!isPlainObject(raw)) return undefined;
  return {
    ...raw,
    attempts: int(raw.attempts, 0, Number.MAX_SAFE_INTEGER),
    lastAt: num(raw.lastAt, 0),
    lastScoredAt: typeof raw.lastScoredAt === 'number' && Number.isFinite(raw.lastScoredAt) ? raw.lastScoredAt : null,
    lastChecked: Array.isArray(raw.lastChecked) ? raw.lastChecked.filter((x): x is string => typeof x === 'string') : [],
    step: int(raw.step, 0, 3), // 3 – длина лестницы QUESTION_LADDER (questions.ts)
    due: isLocalDate(raw.due) ? raw.due : null,
  };
}

function normalizeMiss(raw: unknown): MissProgress | undefined {
  if (!isPlainObject(raw)) return undefined;
  const knownDate = isLocalDate(raw.knownDate) ? raw.knownDate : null;
  return {
    ...raw,
    addedAt: num(raw.addedAt, 0),
    known: knownDate === null ? 0 : int(raw.known, 0, 1),
    knownDate,
    lastSeen: num(raw.lastSeen, 0),
  };
}

function normalizeSettings(raw: Readonly<Record<string, unknown>> | Readonly<Settings>): Settings {
  const r = raw as Readonly<Record<string, unknown>>;
  const lim = SETTINGS_LIMITS;
  return {
    ...r,
    newBatch: int(r.newBatch, lim.newBatch.min, lim.newBatch.max, DEFAULT_SETTINGS.newBatch),
    warmupLimit: int(r.warmupLimit, lim.warmupLimit.min, lim.warmupLimit.max, DEFAULT_SETTINGS.warmupLimit),
    theme: THEMES.includes(r.theme as Theme) ? (r.theme as Theme) : DEFAULT_SETTINGS.theme,
  };
}

function normalizeArchive(raw: unknown): ArchiveInfo {
  const a = isPlainObject(raw) ? raw : {};
  return {
    ...a,
    lastExportAt: typeof a.lastExportAt === 'number' && Number.isFinite(a.lastExportAt) ? a.lastExportAt : null,
    attemptsSinceExport: int(a.attemptsSinceExport, 0, Number.MAX_SAFE_INTEGER),
  };
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** Целое в [min, max]; не число – fallback (по умолчанию min), дробное – вниз, за пределами – к границе. */
function int(v: unknown, min: number, max: number, fallback = min): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(v)));
}

function sameForm(a: Form, b: Form): boolean {
  return a.lvl === b.lvl && a.due === b.due && a.peak === b.peak && a.correct === b.correct && a.wrong === b.wrong;
}
