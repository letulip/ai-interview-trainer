// Состояние приложения: прогресс, попытки, личный слой и их сохранение.
// Прогресс – неизменяемый документ ядра; каждое изменение – операция (sync.ts), она сразу меняет экран и уходит
// в IndexedDB условной записью. Другие вкладки и установленный PWA узнают о записи через BroadcastChannel
// и перечитывают прогресс, попытки и личный слой. При уходе со страницы очередь записи запускается сразу.

import { reactive, ref, shallowRef } from 'vue';
import { content } from '../content';
import {
  coverageOf,
  decayProgress,
  defaultProgress,
  localDate,
  markExported,
  migrate,
  parsePersonal,
  recordAttempt,
  updateSettings,
} from '../core';
import type { AttemptOutcome, PersonalLayer, ProgressDoc, Question, Settings } from '../core';
import { archiveFileName, packArchive } from './archive';
import type { UnpackedArchive } from './archive';
import { attemptId, sortAttempts } from './attempts';
import type { AttemptRecord } from './attempts';
import { isPersisted, memoryStore, MEMORY_WARNING, openStore, requestPersistence } from './db';
import type { Store } from './db';
import { loadPersonal } from './persist';
import { ProgressSync } from './sync';
import type { ProgressOp } from './sync';

export const APP_VERSION = __APP_VERSION__;

export const progress = shallowRef<ProgressDoc>(defaultProgress());
export const attempts = shallowRef<AttemptRecord[]>([]);
export const personal = shallowRef<PersonalLayer | null>(null);

export const status = reactive({
  ready: false,
  /** Ошибка запуска, после которой работать нельзя. */
  fatal: '',
  storageKind: 'idb' as Store['kind'],
  /** «Прогресс не сохранится…» – IndexedDB недоступна. */
  storageWarning: '',
  /** Прогресс записан более новой версией: он не перезаписывается, пока приложение не обновят. */
  locked: '',
  saveError: '',
  /** Есть изменения прогресса, которых ещё нет в хранилище (запись идёт или ждёт повтора). */
  unsaved: false,
  personalNote: '',
  /** Разовое сообщение после запуска (прогресс был в старом или испорченном виде). */
  notice: '',
  /** true – браузер обещал не удалять данные сам; false – может удалить; null – не сообщает. */
  persisted: null as boolean | null,
});

/** Часы для расчётов «Сегодня»: раз в минуту и при возвращении на вкладку. */
export const clock = ref(Date.now());

let store: Store = memoryStore();
let sync: ProgressSync | null = null;

// --- соседние вкладки ---

type Message = { kind: 'progress'; rev: number } | { kind: 'attempts' } | { kind: 'personal' };
let channel: BroadcastChannel | null = null;

function post(message: Message): void {
  try {
    channel?.postMessage(message);
  } catch {
    // канал закрыт – соседи перечитают всё при возвращении на вкладку
  }
}

function onMessage(message: Message): void {
  if (message.kind === 'progress') void sync?.reload();
  else if (message.kind === 'attempts') void reloadAttempts();
  else if (message.kind === 'personal') void reloadPersonal();
}

// --- запуск ---

export async function initApp(): Promise<void> {
  try {
    const opened = await openStore();
    store = opened.store;
    status.storageKind = store.kind;
    status.storageWarning = opened.warning;

    const events = {
      change: (doc: ProgressDoc) => (progress.value = doc),
      saved: (rev: number) => {
        status.saveError = '';
        status.unsaved = sync?.dirty ?? false;
        post({ kind: 'progress', rev });
      },
      error: (message: string) => {
        status.saveError = message;
        status.unsaved = true;
      },
      locked: (message: string) => (status.locked = message),
    };
    let loaded: { backedUp: boolean };
    try {
      sync = new ProgressSync(store, events);
      loaded = await sync.load();
    } catch {
      // Хранилище открылось, но не читается: работаем в памяти, чтобы не затереть то, что там лежит.
      store = memoryStore();
      status.storageKind = 'memory';
      status.storageWarning = MEMORY_WARNING;
      sync = new ProgressSync(store, events);
      loaded = await sync.load();
    }
    progress.value = sync.doc;
    if (loaded.backedUp) {
      status.notice =
        'Сохранённый прогресс был в старом или испорченном виде: он приведён к текущей схеме, а прежняя версия сохранена – «Данные» → «Скачать снимок».';
    }

    const p = await loadPersonal(store, content);
    personal.value = p.layer;
    status.personalNote = p.note;
    attempts.value = sortAttempts(await store.listAttempts());

    status.persisted = await isPersisted();
    if (status.persisted === false && store.kind === 'idb') {
      const granted = await requestPersistence();
      if (granted !== null) status.persisted = granted;
    }
  } catch (e) {
    status.fatal = `Приложение не запустилось: ${e instanceof Error ? e.message : String(e)}`;
  }
  clock.value = Date.now();
  status.ready = true;

  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('ai-interview-trainer');
    channel.onmessage = (e: MessageEvent<Message>) => onMessage(e.data);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushNow();
    else {
      tick();
      sync?.kick(true);
      void sync?.reload();
      void reloadAttempts();
    }
  });
  window.addEventListener('pagehide', flushNow);
  setInterval(tick, 60_000);
}

/** Сменился день – распад уровней и пересчёт экрана «Сегодня». */
function tick(): void {
  const now = Date.now();
  const dayChanged = localDate(now) !== localDate(clock.value);
  clock.value = now;
  if (dayChanged && decayProgress(progress.value, now) !== progress.value) update((d) => decayProgress(d, now));
}

async function reloadAttempts(): Promise<void> {
  try {
    const list = sortAttempts(await store.listAttempts());
    if (list.length !== attempts.value.length || list[0]?.id !== attempts.value[0]?.id) attempts.value = list;
  } catch {
    // не прочиталось – остаётся то, что на экране
  }
}

async function reloadPersonal(): Promise<void> {
  try {
    const p = await loadPersonal(store, content);
    personal.value = p.layer;
    status.personalNote = p.note;
  } catch {
    // не прочиталось – остаётся то, что на экране
  }
}

// --- изменения прогресса ---

/** Изменить прогресс: операция над документом. Экран меняется сразу, запись – следом. */
export function update(op: ProgressOp): ProgressDoc {
  progress.value = sync ? sync.apply(op) : op(progress.value);
  status.unsaved = sync?.dirty ?? false;
  return progress.value;
}

export function changeSettings(patch: Partial<Settings>): void {
  update((d) => updateSettings(d, patch));
}

/** Уход со страницы: ждать некогда – запись очереди начинается сразу. */
export function flushNow(): void {
  sync?.kick(true);
}

/** Дождаться записи прогресса – перед перезагрузкой страницы на новую версию. */
export async function flushAndWait(): Promise<void> {
  await sync?.flushAndWait();
}

// --- попытки ---

export interface AttemptDraft {
  startedAt: number;
  durationMs: number;
  prepMs: number;
  plannedMinutes: number;
  short: boolean;
  audio: Blob | null;
  mimeType: string | null;
}

/**
 * «Сохранить попытку»: сначала попытка и запись – в хранилище (не вышло – ошибка, прогресс не тронут),
 * затем вопрос получает дату показа, а неотмеченные пункты уходят в пропуски.
 */
export async function saveAttempt(q: Question, draft: AttemptDraft, checked: readonly string[]): Promise<AttemptOutcome> {
  const now = Date.now();
  const coverage = coverageOf(q, checked);
  // Занятые имена – из хранилища, а не из памяти: попытку могла сохранить другая вкладка.
  const taken = new Set([...attempts.value, ...(await store.listAttempts())].map((a) => a.id));
  const record: AttemptRecord = {
    v: 1,
    id: attemptId(q.id, draft.startedAt, taken),
    questionId: q.id,
    startedAt: draft.startedAt,
    durationMs: Math.round(draft.durationMs),
    prepMs: Math.round(draft.prepMs),
    plannedMinutes: draft.plannedMinutes,
    short: draft.short,
    recorded: !!draft.audio,
    mimeType: draft.audio ? draft.mimeType || draft.audio.type || null : null,
    checked: coverage ? coverage.checkedIds : [],
    coverage: coverage ? coverage.percent : null,
    contentVersion: content.contentVersion,
  };
  await store.addAttempt(record, draft.audio);
  attempts.value = sortAttempts([record, ...attempts.value]);
  post({ kind: 'attempts' });
  // Экрану – итог по текущему прогрессу. Если его тем временем записала другая вкладка, операция ляжет поверх её версии.
  const base = progress.value;
  const outcome = recordAttempt(base, q, checked, now);
  update((d) => (d === base ? outcome.progress : recordAttempt(d, q, checked, now).progress));
  return outcome;
}

export function attemptAudio(id: string): Promise<Blob | undefined> {
  return store.getAudio(id);
}

// --- архив ---

export interface ArchiveSizes {
  /** Записи, байт. */
  audio: number;
  /** Прогресс и попытки в JSON, байт (без сжатия – оценка сверху). */
  json: number;
}

/** Сколько займёт архив: записи кладутся как есть, JSON сжимается, поэтому его размер – оценка сверху. */
export async function archiveSizes(): Promise<ArchiveSizes> {
  const list = await store.listAttempts();
  const json = JSON.stringify(progress.value).length + list.reduce((n, a) => n + JSON.stringify(a).length + 200, 0) + 1024;
  return { audio: await store.audioBytes(), json };
}

/**
 * Архив прогресса и попыток; withAudio: false – без записей (лёгкий перенос прогресса).
 * Отметка «архив скачан» входит в сам архив и ставится, только если он собрался.
 */
export async function buildArchive({ withAudio = true }: { withAudio?: boolean } = {}): Promise<{ blob: Blob; name: string }> {
  if (status.locked) throw new Error('прогресс в браузере записан более новой версией – сначала обновите приложение');
  const now = Date.now();
  const marked = markExported(progress.value, now);
  const list = sortAttempts(await store.listAttempts()).reverse();
  const items = [];
  for (const record of list) {
    const audio = withAudio && record.recorded ? ((await store.getAudio(record.id)) ?? null) : null;
    items.push({ record, audio });
  }
  const blob = await packArchive({ progress: marked, attempts: items, contentVersion: content.contentVersion, appVersion: APP_VERSION, now, withAudio });
  // Отметку ставим на текущий прогресс: пока архив собирался, он мог измениться.
  update((d) => markExported(d, now));
  return { blob, name: archiveFileName(now, withAudio) };
}

/**
 * Замена прогресса и попыток архивом. Личный слой остаётся. Архив без записей не стирает записи этого браузера
 * у попыток, которые в нём есть. Пока идёт замена, прогресс не пишется, а сделанное за это время уступает архиву.
 */
export async function restoreArchive(archive: UnpackedArchive): Promise<void> {
  const doc = decayProgress(migrate(archive.progress), Date.now());
  const audio = new Map<string, Blob>();
  for (const [id, file] of archive.audio) audio.set(id, new Blob([file.bytes as BlobPart], { type: file.mime }));
  const keep = archive.manifest.withAudio ? new Set<string>() : new Set(archive.attempts.map((a) => a.id));
  const write = () => store.replaceAll(doc, archive.attempts, audio, keep);
  if (sync) await sync.replace(doc, write);
  else {
    await write();
    progress.value = doc;
  }
  status.locked = '';
  attempts.value = sortAttempts(archive.attempts);
  post({ kind: 'attempts' });
}

/** Снимок прогресса перед миграцией (kv progress.bak) или undefined. */
export function progressBackup(): Promise<unknown> {
  return store.getKv('progress.bak');
}

// --- личный слой ---

export type PersonalLoad = { ok: true; warnings: string[] } | { ok: false; error: string };

/** Ошибки разбора возвращаются, ошибки хранилища – бросаются: экран показывает и те, и другие. */
export async function loadPersonalFile(text: string): Promise<PersonalLoad> {
  const parsed = parsePersonal(text, content);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  await store.putKv('personal', parsed.layer);
  personal.value = parsed.layer;
  status.personalNote = '';
  post({ kind: 'personal' });
  return { ok: true, warnings: parsed.warnings };
}

export async function removePersonal(): Promise<void> {
  await store.deleteKv('personal');
  personal.value = null;
  status.personalNote = '';
  post({ kind: 'personal' });
}

// --- хранилище ---

/** Попросить браузер не удалять данные сайта; результат – в status.persisted. */
export async function askPersistence(): Promise<boolean | null> {
  const granted = await requestPersistence();
  status.persisted = granted ?? (await isPersisted());
  return status.persisted;
}
