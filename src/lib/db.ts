// Хранилище в браузере: IndexedDB, база ait (APP-STAGE2, раздел 6).
//   kv        строка -> значение: progress (документ прогресса), progress.meta (ревизия и схема записанного
//             прогресса), progress.bak (снимок перед миграцией), personal (личный слой);
//   attempts  попытки ответа вслух, ключ – поле id;
//   audio     записи ответов (Blob), ключ – id попытки.
// Если IndexedDB недоступна, всё живёт в памяти вкладки, а приложение показывает MEMORY_WARNING.
//
// Прогресс пишется только условно: в одной транзакции проверяется, что записанная ревизия – та, от которой
// работала вкладка, а схема не новее этой версии приложения – и по progress.meta, и по собственной schemaVersion
// документа (его мог записать кто-то, кто meta не ведёт); непонятный документ считается более новым. Иначе запись
// не делается: при чужой ревизии вкладка перечитывает прогресс и повторяет свои изменения поверх (sync.ts), при
// новой схеме – перестаёт писать. Так два окна не затирают друг друга, а старая версия приложения не пишет поверх
// прогресса новой схемы. Инвариант для следующих версий: каждая запись прогресса пишет и progress.meta.

import { isPlainObject, SCHEMA_VERSION } from '../core';
import type { AttemptRecord } from './attempts';

export const DB_NAME = 'ait';
export const DB_VERSION = 1;
const KV = 'kv';
const ATTEMPTS = 'attempts';
const AUDIO = 'audio';
const META = 'progress.meta';

export const MEMORY_WARNING = 'Прогресс не сохранится: браузер не даёт хранилище';

/** Ревизия и схема записанного прогресса. Ревизия растёт на каждой записи. */
export interface ProgressMeta {
  rev: number;
  schemaVersion: number;
}

export interface StoredProgress {
  /** Документ как есть (undefined – прогресса ещё нет). */
  raw: unknown;
  rev: number;
}

export type WriteResult =
  | { ok: true; rev: number }
  /** Прогресс записала другая вкладка: rev – текущая ревизия. */
  | { ok: false; conflict: true; rev: number }
  /** Прогресс записан более новой версией приложения: писать нельзя. */
  | { ok: false; newer: number }
  /** Записанный документ не понять (не объект, испорченная schemaVersion): считаем его новее и не трогаем. */
  | { ok: false; unreadable: true };

export interface WriteOptions {
  /**
   * Только для чтения при запуске: непонятный документ уже сохранён в progress.bak, его можно заменить.
   * Во всех остальных записях непонятный документ считается более новым и не перезаписывается.
   */
  replaceUnreadable?: boolean;
}

export interface Store {
  readonly kind: 'idb' | 'memory';
  getKv(key: string): Promise<unknown>;
  putKv(key: string, value: unknown): Promise<void>;
  deleteKv(key: string): Promise<void>;
  readProgress(): Promise<StoredProgress>;
  /**
   * Записать прогресс, если в хранилище всё ещё ревизия expectedRev, а записанный документ не новее этой версии –
   * ни по progress.meta, ни по своей schemaVersion – и понятен (см. WriteOptions).
   */
  writeProgress(doc: unknown, expectedRev: number, options?: WriteOptions): Promise<WriteResult>;
  /** Попытка и её запись – одной транзакцией. Попытка с таким id уже есть – ошибка, ничего не меняется. */
  addAttempt(attempt: AttemptRecord, audio: Blob | null): Promise<void>;
  listAttempts(): Promise<AttemptRecord[]>;
  getAudio(id: string): Promise<Blob | undefined>;
  /** Сколько байт занимают все записи (размер Blob, без чтения содержимого). */
  audioBytes(): Promise<number>;
  /**
   * Загрузка архива: прогресс, попытки и записи заменяются одной транзакцией; возвращает новую ревизию.
   * keepAudio – id попыток, чьи записи остаются (архив без записей). Личный слой не трогается.
   */
  replaceAll(progress: unknown, attempts: readonly AttemptRecord[], audio: ReadonlyMap<string, Blob>, keepAudio?: ReadonlySet<string>): Promise<number>;
}

export const UNREADABLE_PROGRESS =
  'Прогресс в браузере записан в виде, который эта версия не понимает, – возможно, более новой версией приложения. ' +
  'Чтобы ничего не затереть, эта вкладка его не перезаписывает. Обновите приложение или перезагрузите страницу.';

export class NewerSchemaError extends Error {
  constructor(readonly schemaVersion: number | null) {
    super(
      schemaVersion === null
        ? UNREADABLE_PROGRESS
        : `Прогресс в браузере записан более новой версией приложения (схема ${schemaVersion}). Обновите приложение.`,
    );
    this.name = 'NewerSchemaError';
  }
}

/** progress.meta, если она целая; иначе null (прогресс записан до неё или она испорчена) – тогда ревизия 0. */
function validMeta(meta: unknown): ProgressMeta | null {
  if (!isPlainObject(meta)) return null;
  const { rev, schemaVersion } = meta;
  return typeof rev === 'number' && Number.isInteger(rev) && typeof schemaVersion === 'number' && Number.isInteger(schemaVersion)
    ? { rev, schemaVersion }
    : null;
}

/**
 * Схема записанного документа по его собственному полю: undefined – документа нет; 0 – документ без schemaVersion
 * (схема 0); 'unreadable' – не объект или schemaVersion не целое неотрицательное число.
 */
export function storedSchema(doc: unknown): number | 'unreadable' | undefined {
  if (doc === undefined) return undefined;
  if (!isPlainObject(doc)) return 'unreadable';
  const v = doc.schemaVersion;
  if (v === undefined) return 0;
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 'unreadable';
}

type Guard = { kind: 'ok'; rev: number } | { kind: 'newer'; schema: number } | { kind: 'unreadable' };

/**
 * Можно ли писать поверх записанного: схема – большая из progress.meta и собственной schemaVersion документа
 * (документ мог записать кто-то, кто meta не ведёт); непонятный документ – как более новый.
 */
function guardWrite(meta: unknown, doc: unknown, replaceUnreadable = false): Guard {
  const m = validMeta(meta);
  const own = storedSchema(doc);
  if (own === 'unreadable' && !replaceUnreadable) return { kind: 'unreadable' };
  const newest = Math.max(m?.schemaVersion ?? 0, typeof own === 'number' ? own : 0);
  if (newest > SCHEMA_VERSION) return { kind: 'newer', schema: newest };
  return { kind: 'ok', rev: m?.rev ?? 0 };
}

function refusal(g: Exclude<Guard, { kind: 'ok' }>): WriteResult {
  return g.kind === 'newer' ? { ok: false, newer: g.schema } : { ok: false, unreadable: true };
}

// --- IndexedDB ---

function openDb(timeoutMs: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined' || indexedDB === null) {
      reject(new Error('IndexedDB нет'));
      return;
    }
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (e) {
      reject(e);
      return;
    }
    // Открытие может зависнуть (blocked, сломанный профиль): тогда работаем в памяти, а не висим на заставке.
    const timer = setTimeout(() => reject(new Error('IndexedDB не открылась вовремя')), timeoutMs);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV);
      if (!db.objectStoreNames.contains(ATTEMPTS)) db.createObjectStore(ATTEMPTS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(AUDIO)) db.createObjectStore(AUDIO);
    };
    req.onsuccess = () => {
      clearTimeout(timer);
      const db = req.result;
      // Новая версия приложения в другой вкладке хочет обновить схему базы: не мешаем ей.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => {
      clearTimeout(timer);
      reject(req.error ?? new Error('IndexedDB не открылась'));
    };
  });
}

/** Промис транзакции: разрешается, когда она зафиксирована, а не когда выполнен запрос. */
function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('ошибка транзакции'));
    tx.onabort = () => reject(tx.error ?? new Error('транзакция прервана'));
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('ошибка запроса'));
  });
}

function idbStore(db: IDBDatabase): Store {
  return {
    kind: 'idb',
    async getKv(key) {
      return request(db.transaction(KV, 'readonly').objectStore(KV).get(key));
    },
    async putKv(key, value) {
      const tx = db.transaction(KV, 'readwrite');
      tx.objectStore(KV).put(value, key);
      await done(tx);
    },
    async deleteKv(key) {
      const tx = db.transaction(KV, 'readwrite');
      tx.objectStore(KV).delete(key);
      await done(tx);
    },
    async readProgress() {
      const tx = db.transaction(KV, 'readonly');
      const kv = tx.objectStore(KV);
      const [raw, meta] = await Promise.all([request(kv.get('progress')), request(kv.get(META))]);
      return { raw, rev: validMeta(meta)?.rev ?? 0 };
    },
    async writeProgress(doc, expectedRev, options = {}) {
      // Проверка и запись – в одной транзакции readwrite: между ними никто другой в kv не пишет.
      const tx = db.transaction(KV, 'readwrite');
      const kv = tx.objectStore(KV);
      let result: WriteResult = { ok: false, conflict: true, rev: -1 };
      // Запросы одной транзакции выполняются по порядку: к ответу на второй готов и первый.
      const docReq = kv.get('progress');
      const metaReq = kv.get(META);
      metaReq.onsuccess = () => {
        const g = guardWrite(metaReq.result, docReq.result, options.replaceUnreadable);
        if (g.kind !== 'ok') result = refusal(g);
        else if (g.rev !== expectedRev) result = { ok: false, conflict: true, rev: g.rev };
        else {
          kv.put(doc, 'progress');
          kv.put({ rev: g.rev + 1, schemaVersion: SCHEMA_VERSION } satisfies ProgressMeta, META);
          result = { ok: true, rev: g.rev + 1 };
        }
      };
      await done(tx);
      return result;
    },
    async addAttempt(attempt, audio) {
      const tx = db.transaction([ATTEMPTS, AUDIO], 'readwrite');
      tx.objectStore(ATTEMPTS).add(attempt);
      if (audio) tx.objectStore(AUDIO).put(audio, attempt.id);
      await done(tx);
    },
    async listAttempts() {
      return request(db.transaction(ATTEMPTS, 'readonly').objectStore(ATTEMPTS).getAll() as IDBRequest<AttemptRecord[]>);
    },
    async getAudio(id) {
      return request(db.transaction(AUDIO, 'readonly').objectStore(AUDIO).get(id) as IDBRequest<Blob | undefined>);
    },
    async audioBytes() {
      const blobs = await request(db.transaction(AUDIO, 'readonly').objectStore(AUDIO).getAll() as IDBRequest<Blob[]>);
      return blobs.reduce((n, b) => n + (b?.size ?? 0), 0);
    },
    async replaceAll(progress, attempts, audio, keepAudio = new Set()) {
      const tx = db.transaction([KV, ATTEMPTS, AUDIO], 'readwrite');
      const kv = tx.objectStore(KV);
      const a = tx.objectStore(ATTEMPTS);
      const au = tx.objectStore(AUDIO);
      let rev = 0;
      let refused: Exclude<Guard, { kind: 'ok' }> | null = null;
      // Запросы одной транзакции выполняются по порядку: к ответу на последний готовы и два первых.
      const docReq = kv.get('progress');
      const metaReq = kv.get(META);
      const keysReq = au.getAllKeys();
      keysReq.onsuccess = () => {
        const g = guardWrite(metaReq.result, docReq.result);
        if (g.kind !== 'ok') {
          refused = g;
          tx.abort();
          return;
        }
        rev = g.rev + 1;
        kv.put(progress, 'progress');
        kv.put({ rev, schemaVersion: SCHEMA_VERSION } satisfies ProgressMeta, META);
        a.clear();
        for (const attempt of attempts) a.put(attempt);
        for (const key of keysReq.result) if (!keepAudio.has(String(key))) au.delete(key);
        for (const [id, blob] of audio) au.put(blob, id);
      };
      try {
        await done(tx);
      } catch (e) {
        const r = refused as Exclude<Guard, { kind: 'ok' }> | null;
        if (r) throw new NewerSchemaError(r.kind === 'newer' ? r.schema : null);
        throw e;
      }
      return rev;
    },
  };
}

// --- память: запасной вариант, если IndexedDB нет ---

/** Хранилище в памяти вкладки. Значения копируются, как при записи в IndexedDB. */
export function memoryStore(): Store {
  const kv = new Map<string, unknown>();
  const attempts = new Map<string, AttemptRecord>();
  const audio = new Map<string, Blob>();
  const copy = <T>(v: T): T => (v === undefined ? v : structuredClone(v));
  return {
    kind: 'memory',
    async getKv(key) {
      return copy(kv.get(key));
    },
    async putKv(key, value) {
      kv.set(key, copy(value));
    },
    async deleteKv(key) {
      kv.delete(key);
    },
    async readProgress() {
      const raw = copy(kv.get('progress'));
      return { raw, rev: validMeta(kv.get(META))?.rev ?? 0 };
    },
    async writeProgress(doc, expectedRev, options = {}) {
      const g = guardWrite(kv.get(META), kv.get('progress'), options.replaceUnreadable);
      if (g.kind !== 'ok') return refusal(g);
      if (g.rev !== expectedRev) return { ok: false, conflict: true, rev: g.rev };
      kv.set('progress', copy(doc));
      kv.set(META, { rev: g.rev + 1, schemaVersion: SCHEMA_VERSION });
      return { ok: true, rev: g.rev + 1 };
    },
    async addAttempt(attempt, blob) {
      if (attempts.has(attempt.id)) throw new Error(`Попытка ${attempt.id} уже есть`);
      attempts.set(attempt.id, copy(attempt));
      if (blob) audio.set(attempt.id, blob);
    },
    async listAttempts() {
      return [...attempts.values()].map(copy);
    },
    async getAudio(id) {
      return audio.get(id);
    },
    async audioBytes() {
      return [...audio.values()].reduce((n, b) => n + b.size, 0);
    },
    async replaceAll(progress, list, blobs, keepAudio = new Set()) {
      const g = guardWrite(kv.get(META), kv.get('progress'));
      if (g.kind !== 'ok') throw new NewerSchemaError(g.kind === 'newer' ? g.schema : null);
      attempts.clear();
      for (const id of [...audio.keys()]) if (!keepAudio.has(id)) audio.delete(id);
      for (const a of list) attempts.set(a.id, copy(a));
      for (const [id, blob] of blobs) audio.set(id, blob);
      kv.set('progress', copy(progress));
      kv.set(META, { rev: g.rev + 1, schemaVersion: SCHEMA_VERSION });
      return g.rev + 1;
    },
  };
}

/** Открывает IndexedDB; не вышло – хранилище в памяти и текст предупреждения. */
export async function openStore(timeoutMs = 5000): Promise<{ store: Store; warning: string }> {
  try {
    return { store: idbStore(await openDb(timeoutMs)), warning: '' };
  } catch {
    return { store: memoryStore(), warning: MEMORY_WARNING };
  }
}

// Просим браузер не чистить данные сайта при нехватке места. Chrome решает сам, по вовлечённости в сайт;
// Firefox спрашивает владельца; Safari соглашается для приложения на экране «Домой».
export async function requestPersistence(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persist) return null;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

export async function isPersisted(): Promise<boolean | null> {
  try {
    return (await navigator.storage?.persisted?.()) ?? null;
  } catch {
    return null;
  }
}
