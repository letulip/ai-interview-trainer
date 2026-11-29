// Архив прогресса – zip (APP-STAGE2, раздел 6):
//   ait-<ГГГГ-ММ-ДД>/
//     manifest.json      { app, schemaVersion, contentVersion, exportedAt, appVersion, withAudio }
//     progress.json
//     attempts/<id>.json
//     attempts/<id>.webm   (или .mp4)
// Им переносят прогресс на другое устройство и отдают ответы на разбор (этап 3). Личного слоя в архиве нет.
// Загрузка проверяет манифест и прогресс, лишние пути игнорирует, слишком большой архив не распаковывает.

import { Zip, ZipDeflate, ZipPassThrough, strFromU8, strToU8, unzipSync } from 'fflate';
import { inspectProgress, isPlainObject, localDate, SCHEMA_VERSION } from '../core';
import type { ProgressDoc } from '../core';
import { parseAttempt, SAFE_ID } from './attempts';
import type { AttemptRecord } from './attempts';
import { extFor } from './recorder';

export const ARCHIVE_APP = 'ai-interview-trainer';

const MB = 1024 * 1024;
export interface ArchiveLimits {
  /** Сам zip-файл. */
  archiveBytes: number;
  /** Всё, что будет распаковано, по размерам из оглавления архива. */
  unpackedBytes: number;
  /** Один JSON: манифест, прогресс, попытка. */
  jsonBytes: number;
}
/** Запись в 64 кбит/с – около 0,5 МБ в минуту: в 2 ГБ помещается больше 60 часов ответов. */
export const LIMITS: Readonly<ArchiveLimits> = { archiveBytes: 2048 * MB, unpackedBytes: 2048 * MB, jsonBytes: 32 * MB };

export interface ArchiveManifest {
  app: typeof ARCHIVE_APP;
  schemaVersion: number;
  contentVersion: number;
  exportedAt: string;
  appVersion?: string;
  /** false – архив без записей: при загрузке записи этого браузера у тех же попыток остаются. */
  withAudio: boolean;
}

export class ArchiveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArchiveError';
  }
}

export const archiveRoot = (now: number) => `ait-${localDate(now)}`;
export const archiveFileName = (now: number, withAudio = true) => `${archiveRoot(now)}${withAudio ? '' : '-no-audio'}.zip`;

const AUDIO_EXT: Record<string, string> = { webm: 'audio/webm', mp4: 'audio/mp4', m4a: 'audio/mp4', ogg: 'audio/ogg' };
const ATTEMPT_FILE = /^attempts\/([^/]+)\.(json|webm|mp4|m4a|ogg)$/;

export interface PackInput {
  progress: ProgressDoc;
  attempts: { record: AttemptRecord; audio: Blob | null }[];
  contentVersion: number;
  appVersion: string;
  now: number;
  /** false – архив без записей (записи в attempts игнорируются). По умолчанию true. */
  withAudio?: boolean;
}

const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;

/** Собирает архив. Записи уже сжаты кодеком и кладутся без сжатия; JSON – со сжатием. */
export async function packArchive(input: PackInput): Promise<Blob> {
  const root = archiveRoot(input.now);
  const parts: Uint8Array[] = [];
  let failure: Error | null = null;
  const zip = new Zip((err, chunk) => {
    if (err) failure = err;
    else parts.push(chunk);
  });
  const addText = (path: string, text: string) => {
    const file = new ZipDeflate(`${root}/${path}`, { level: 6 });
    zip.add(file);
    file.push(strToU8(text), true);
  };
  const addBytes = (path: string, bytes: Uint8Array) => {
    const file = new ZipPassThrough(`${root}/${path}`);
    zip.add(file);
    file.push(bytes, true);
  };

  const withAudio = input.withAudio ?? true;
  const manifest: ArchiveManifest = {
    app: ARCHIVE_APP,
    schemaVersion: SCHEMA_VERSION,
    contentVersion: input.contentVersion,
    exportedAt: new Date(input.now).toISOString(),
    appVersion: input.appVersion,
    withAudio,
  };
  addText('manifest.json', json(manifest));
  addText('progress.json', json(input.progress));
  for (const { record, audio } of input.attempts) {
    addText(`attempts/${record.id}.json`, json(record));
    if (audio && withAudio) addBytes(`attempts/${record.id}.${extFor(audio.type || record.mimeType)}`, new Uint8Array(await audio.arrayBuffer()));
  }
  zip.end();
  if (failure) throw failure;
  // Куски fflate лежат на обычных ArrayBuffer: копировать их ради типа BlobPart незачем.
  return new Blob(parts as BlobPart[], { type: 'application/zip' });
}

export interface UnpackedArchive {
  /** Папка внутри архива ('' – файлы лежат в корне). */
  root: string;
  manifest: ArchiveManifest;
  /** progress.json как есть; прошёл inspectProgress. Перед заменой – migrate(). */
  progress: unknown;
  attempts: AttemptRecord[];
  /** id попытки -> запись. */
  audio: Map<string, { bytes: Uint8Array; mime: string }>;
  /** Пропущенные пути: лишние файлы, битые попытки, записи без попытки. */
  ignored: string[];
}

const SKIP = (name: string) => name.endsWith('/') || name.startsWith('__MACOSX/') || name.split('/').pop() === '.DS_Store';

/**
 * Разбирает архив. Ошибки – ArchiveError с текстом для владельца.
 * Папка архива – та, где лежит manifest.json: ait-<дата>/ или корень (если архив пересобрали без папки).
 */
export function unpackArchive(bytes: Uint8Array, limits: ArchiveLimits = LIMITS): UnpackedArchive {
  if (bytes.length > limits.archiveBytes) {
    throw new ArchiveError(`Архив слишком большой: ${Math.round(bytes.length / MB)} МБ, а можно до ${Math.round(limits.archiveBytes / MB)} МБ.`);
  }

  // Первый проход – только оглавление: ничего не распаковываем, пока не ясно, что архив наш и не слишком велик.
  const listed: { name: string; originalSize: number }[] = [];
  try {
    unzipSync(bytes, {
      filter: (f) => {
        listed.push({ name: f.name, originalSize: f.originalSize });
        return false;
      },
    });
  } catch {
    throw new ArchiveError('Это не zip-архив или он повреждён.');
  }

  const names = listed.filter((f) => !SKIP(f.name));
  const manifests = names.filter((f) => f.name === 'manifest.json' || /^[^/]+\/manifest\.json$/.test(f.name));
  if (manifests.length === 0) throw new ArchiveError('Это не архив тренажёра: в нём нет manifest.json.');
  if (manifests.length > 1) throw new ArchiveError('В архиве несколько папок с manifest.json – непонятно, какую загружать.');
  const root = manifests[0]!.name.slice(0, -'manifest.json'.length);

  const wanted = new Set<string>();
  const ignored: string[] = [];
  let total = 0;
  for (const f of names) {
    const rel = f.name.startsWith(root) ? f.name.slice(root.length) : null;
    const ok = rel !== null && (rel === 'manifest.json' || rel === 'progress.json' || (ATTEMPT_FILE.test(rel) && SAFE_ID.test(ATTEMPT_FILE.exec(rel)![1]!)));
    if (!ok) {
      ignored.push(f.name);
      continue;
    }
    if (rel.endsWith('.json') && f.originalSize > limits.jsonBytes) {
      throw new ArchiveError(`Файл ${f.name} слишком большой для JSON: ${Math.round(f.originalSize / MB)} МБ.`);
    }
    total += f.originalSize;
    wanted.add(f.name);
  }
  if (total > limits.unpackedBytes) {
    throw new ArchiveError(`Архив распаковывается в ${Math.round(total / MB)} МБ, а можно до ${Math.round(limits.unpackedBytes / MB)} МБ.`);
  }

  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: (f) => wanted.has(f.name) });
  } catch {
    throw new ArchiveError('Архив повреждён: файлы не распаковываются.');
  }
  // Размеры в оглавлении задаёт сам архив; проверяем и то, что получилось на деле.
  let actual = 0;
  for (const data of Object.values(files)) actual += data.length;
  if (actual > limits.unpackedBytes) throw new ArchiveError('Архив распаковывается больше, чем обещает его оглавление.');

  const readJson = (rel: string, what: string): unknown => {
    const data = files[root + rel];
    if (!data) return undefined;
    try {
      return JSON.parse(strFromU8(data));
    } catch {
      throw new ArchiveError(`В архиве испорчен ${what}.`);
    }
  };

  const manifest = readJson('manifest.json', 'manifest.json');
  if (!isPlainObject(manifest)) throw new ArchiveError('В архиве испорчен manifest.json.');
  if (manifest.app !== ARCHIVE_APP) throw new ArchiveError('Это архив другого приложения, а не тренажёра к интервью.');
  const sv = manifest.schemaVersion;
  if (typeof sv !== 'number' || !Number.isInteger(sv) || sv < 1) throw new ArchiveError('В manifest.json нет версии схемы.');
  if (sv > SCHEMA_VERSION) {
    throw new ArchiveError(`Архив записан более новой версией приложения (схема ${sv}, эта версия понимает до ${SCHEMA_VERSION}). Обновите приложение.`);
  }

  const progress = readJson('progress.json', 'progress.json');
  if (progress === undefined) throw new ArchiveError('В архиве нет progress.json.');
  const check = inspectProgress(progress);
  if (!check.ok) throw new ArchiveError(check.reason);

  const attempts: AttemptRecord[] = [];
  const audioFiles = new Map<string, { bytes: Uint8Array; ext: string; path: string }>();
  for (const [path, data] of Object.entries(files)) {
    const m = ATTEMPT_FILE.exec(path.slice(root.length));
    if (!m) continue;
    const [, id, ext] = m as unknown as [string, string, string];
    if (ext !== 'json') {
      audioFiles.set(id, { bytes: data, ext, path });
      continue;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(strFromU8(data));
    } catch {
      ignored.push(path);
      continue;
    }
    const record = parseAttempt(raw, id);
    if (record) attempts.push(record);
    else ignored.push(path);
  }

  const known = new Set(attempts.map((a) => a.id));
  const audio = new Map<string, { bytes: Uint8Array; mime: string }>();
  for (const [id, file] of audioFiles) {
    if (!known.has(id)) {
      ignored.push(file.path);
      continue;
    }
    const record = attempts.find((a) => a.id === id);
    audio.set(id, { bytes: file.bytes, mime: record?.mimeType ?? AUDIO_EXT[file.ext] ?? 'audio/webm' });
  }

  return {
    root: root.replace(/\/$/, ''),
    manifest: {
      app: ARCHIVE_APP,
      schemaVersion: sv,
      contentVersion: typeof manifest.contentVersion === 'number' ? manifest.contentVersion : 0,
      exportedAt: typeof manifest.exportedAt === 'string' ? manifest.exportedAt : '',
      ...(typeof manifest.appVersion === 'string' ? { appVersion: manifest.appVersion } : {}),
      withAudio: manifest.withAudio !== false,
    },
    progress,
    attempts,
    audio,
    ignored: ignored.sort(),
  };
}

/** Скачать файл: ссылка на Blob, клик, через минуту ссылка отзывается. */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
