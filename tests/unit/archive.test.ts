// @vitest-environment node
// Архив туда и обратно (APP-STAGE2, разделы 6 и 10): раскладка zip, проверка манифеста и прогресса,
// лишние пути, битые попытки, защита от слишком больших архивов.
import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { defaultProgress, gradeConcept, SCHEMA_VERSION } from '../../src/core/index';
import type { ProgressDoc } from '../../src/core/index';
import { ArchiveError, archiveFileName, LIMITS, packArchive, unpackArchive } from '../../src/lib/archive';
import type { ArchiveLimits } from '../../src/lib/archive';
import type { AttemptRecord } from '../../src/lib/attempts';
import { at } from './helpers';

const NOW = at('2026-11-29', 7, 30); // по UTC это ещё 28 ноября: имя архива – по местной дате

function attempt(id: string, over: Partial<AttemptRecord> = {}): AttemptRecord {
  return {
    v: 1,
    id,
    questionId: 'au55.q46',
    startedAt: NOW - 60_000,
    durationMs: 61_500,
    prepMs: 0,
    plannedMinutes: 5,
    short: false,
    recorded: true,
    mimeType: 'audio/webm;codecs=opus',
    checked: ['a', 'c'],
    coverage: 40,
    contentVersion: 3,
    ...over,
  };
}

function progressWithData(): ProgressDoc {
  return gradeConcept(defaultProgress(), 'alpha.one', 'fwd', 'yes', NOW).progress;
}

async function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

const AUDIO = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8]);

async function sample(): Promise<Uint8Array> {
  return bytesOf(
    await packArchive({
      progress: progressWithData(),
      attempts: [
        { record: attempt('20261129-072830-au55.q46'), audio: new Blob([AUDIO], { type: 'audio/webm;codecs=opus' }) },
        { record: attempt('20261129-073000-au55.q46', { recorded: false, mimeType: null, coverage: 100 }), audio: null },
      ],
      contentVersion: 3,
      appVersion: '9.9.9',
      now: NOW,
    }),
  );
}

/** Zip из словаря путь -> текст или байты. */
function zipOf(files: Record<string, string | Uint8Array>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v])));
}

const manifest = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ app: 'ai-interview-trainer', schemaVersion: SCHEMA_VERSION, contentVersion: 1, exportedAt: '2026-11-29T00:00:00.000Z', ...over });

describe('архив: сборка', () => {
  it('раскладка по разделу 6: папка ait-<местная дата>, манифест, прогресс, попытки и записи', async () => {
    expect(archiveFileName(NOW)).toBe('ait-2026-11-29.zip');
    const names = Object.keys(unzipSync(await sample())).sort();
    expect(names).toEqual([
      'ait-2026-11-29/attempts/20261129-072830-au55.q46.json',
      'ait-2026-11-29/attempts/20261129-072830-au55.q46.webm',
      'ait-2026-11-29/attempts/20261129-073000-au55.q46.json',
      'ait-2026-11-29/manifest.json',
      'ait-2026-11-29/progress.json',
    ]);
  });

  it('манифест: приложение, схема, версия контента, время выгрузки', async () => {
    const files = unzipSync(await sample());
    const m = JSON.parse(new TextDecoder().decode(files['ait-2026-11-29/manifest.json']));
    expect(m).toEqual({
      app: 'ai-interview-trainer',
      schemaVersion: SCHEMA_VERSION,
      contentVersion: 3,
      exportedAt: new Date(NOW).toISOString(),
      appVersion: '9.9.9',
      withAudio: true,
    });
  });

  it('архив без записей: только JSON, в манифесте withAudio: false, другое имя файла', async () => {
    const zip = await bytesOf(
      await packArchive({
        progress: defaultProgress(),
        attempts: [{ record: attempt('a1'), audio: new Blob([AUDIO], { type: 'audio/webm' }) }],
        contentVersion: 3,
        appVersion: '9.9.9',
        now: NOW,
        withAudio: false,
      }),
    );
    expect(archiveFileName(NOW, false)).toBe('ait-2026-11-29-no-audio.zip');
    expect(Object.keys(unzipSync(zip)).sort()).toEqual(['ait-2026-11-29/attempts/a1.json', 'ait-2026-11-29/manifest.json', 'ait-2026-11-29/progress.json']);
    const out = unpackArchive(zip);
    expect(out.manifest.withAudio).toBe(false);
    expect(out.attempts.map((a) => a.id)).toEqual(['a1']);
    expect(out.audio.size).toBe(0);
  });

  it('старый архив без поля withAudio считается полным', () => {
    const out = unpackArchive(zipOf({ 'x/manifest.json': manifest(), 'x/progress.json': JSON.stringify(defaultProgress()) }));
    expect(out.manifest.withAudio).toBe(true);
  });

  it('запись лежит в архиве байт в байт и без сжатия', async () => {
    const zip = await sample();
    const files = unzipSync(zip);
    expect(files['ait-2026-11-29/attempts/20261129-072830-au55.q46.webm']).toEqual(AUDIO);
    // Без сжатия байты записи видны в самом zip как есть.
    const hay = Array.from(zip).join(',');
    expect(hay.includes(Array.from(AUDIO).join(','))).toBe(true);
  });

  it('у записи Safari расширение mp4', async () => {
    const zip = await bytesOf(
      await packArchive({
        progress: defaultProgress(),
        attempts: [{ record: attempt('x1', { mimeType: 'audio/mp4' }), audio: new Blob([AUDIO], { type: 'audio/mp4' }) }],
        contentVersion: 1,
        appVersion: '1',
        now: NOW,
      }),
    );
    expect(Object.keys(unzipSync(zip))).toContain('ait-2026-11-29/attempts/x1.mp4');
  });
});

describe('архив: туда и обратно', () => {
  it('прогресс, попытки и записи возвращаются такими же', async () => {
    const out = unpackArchive(await sample());
    expect(out.root).toBe('ait-2026-11-29');
    expect(out.manifest).toMatchObject({ app: 'ai-interview-trainer', schemaVersion: SCHEMA_VERSION, contentVersion: 3, appVersion: '9.9.9' });
    expect(out.progress).toEqual(JSON.parse(JSON.stringify(progressWithData())));
    expect(out.attempts.map((a) => a.id).sort()).toEqual(['20261129-072830-au55.q46', '20261129-073000-au55.q46']);
    expect(out.attempts.find((a) => a.id === '20261129-072830-au55.q46')).toEqual(attempt('20261129-072830-au55.q46'));
    expect(out.audio.get('20261129-072830-au55.q46')).toEqual({ bytes: AUDIO, mime: 'audio/webm;codecs=opus' });
    expect(out.audio.has('20261129-073000-au55.q46')).toBe(false);
    expect(out.ignored).toEqual([]);
  });
});

describe('архив: загрузка чужого и битого', () => {
  const good = { 'ait-2026-11-29/manifest.json': manifest(), 'ait-2026-11-29/progress.json': JSON.stringify(defaultProgress()) };

  it('лишние пути игнорируются, попытки на месте', () => {
    const a = attempt('a1');
    const out = unpackArchive(
      zipOf({
        ...good,
        'ait-2026-11-29/attempts/a1.json': JSON.stringify(a),
        'ait-2026-11-29/attempts/a1.webm': AUDIO,
        'ait-2026-11-29/notes.txt': 'заметки',
        'ait-2026-11-29/attempts/sub/a2.json': '{}',
        'ait-2026-11-29/attempts/a3.exe': AUDIO,
        'other/manifest.txt': 'x',
        'readme.md': 'x',
        '__MACOSX/ait-2026-11-29/._manifest.json': 'x',
        'ait-2026-11-29/.DS_Store': 'x',
      }),
    );
    expect(out.attempts).toEqual([a]);
    expect(out.audio.get('a1')?.bytes).toEqual(AUDIO);
    expect(out.ignored).toEqual([
      'ait-2026-11-29/attempts/a3.exe',
      'ait-2026-11-29/attempts/sub/a2.json',
      'ait-2026-11-29/notes.txt',
      'other/manifest.txt',
      'readme.md',
    ]);
  });

  it('битые попытки и записи без попытки пропускаются', () => {
    const out = unpackArchive(
      zipOf({
        ...good,
        'ait-2026-11-29/attempts/ok.json': JSON.stringify(attempt('ok')),
        'ait-2026-11-29/attempts/broken.json': '{ не json',
        'ait-2026-11-29/attempts/other-id.json': JSON.stringify(attempt('not-the-file-name')),
        'ait-2026-11-29/attempts/no-question.json': JSON.stringify({ ...attempt('no-question'), questionId: 42 }),
        'ait-2026-11-29/attempts/orphan.webm': AUDIO,
      }),
    );
    expect(out.attempts.map((a) => a.id)).toEqual(['ok']);
    expect(out.ignored).toEqual([
      'ait-2026-11-29/attempts/broken.json',
      'ait-2026-11-29/attempts/no-question.json',
      'ait-2026-11-29/attempts/orphan.webm',
      'ait-2026-11-29/attempts/other-id.json',
    ]);
  });

  it('пути с «..» и подозрительные имена не принимаются', () => {
    const out = unpackArchive(
      zipOf({
        ...good,
        'ait-2026-11-29/attempts/..evil.json': JSON.stringify(attempt('..evil')),
        'ait-2026-11-29/attempts/a..b.json': JSON.stringify(attempt('a..b')),
      }),
    );
    expect(out.attempts).toEqual([]);
    expect(out.ignored).toHaveLength(2);
  });

  it('архив, пересобранный без папки, тоже читается', () => {
    const out = unpackArchive(zipOf({ 'manifest.json': manifest(), 'progress.json': JSON.stringify(defaultProgress()) }));
    expect(out.root).toBe('');
    expect(out.attempts).toEqual([]);
  });

  it('недостающие поля попытки заполняются, лишние типы приводятся', () => {
    const raw = { id: 'p1', questionId: 'au55.q09', startedAt: 5, checked: ['a', 7], coverage: 'много', recorded: 'да' };
    const out = unpackArchive(zipOf({ ...good, 'ait-2026-11-29/attempts/p1.json': JSON.stringify(raw) }));
    expect(out.attempts).toEqual([
      {
        v: 1,
        id: 'p1',
        questionId: 'au55.q09',
        startedAt: 5,
        durationMs: 0,
        prepMs: 0,
        plannedMinutes: 0,
        short: false,
        recorded: false,
        mimeType: null,
        checked: ['a'],
        coverage: null,
        contentVersion: 0,
      },
    ]);
  });

  const fails = (bytes: Uint8Array, message: RegExp, limits?: ArchiveLimits) => {
    expect(() => unpackArchive(bytes, limits)).toThrow(ArchiveError);
    expect(() => unpackArchive(bytes, limits)).toThrow(message);
  };

  it('не zip', () => fails(strToU8('просто текст'), /не zip-архив/));
  it('нет манифеста', () => fails(zipOf({ 'ait-1/progress.json': '{}' }), /нет manifest\.json/));
  it('два манифеста', () => fails(zipOf({ 'a/manifest.json': manifest(), 'b/manifest.json': manifest() }), /несколько папок/));
  it('манифест другого приложения', () => fails(zipOf({ 'x/manifest.json': manifest({ app: 'karta-english' }) }), /другого приложения/));
  it('манифест не JSON', () => fails(zipOf({ 'x/manifest.json': 'oops' }), /испорчен manifest\.json/));
  it('схема новее приложения', () => fails(zipOf({ 'x/manifest.json': manifest({ schemaVersion: SCHEMA_VERSION + 1 }) }), /более новой версией/));
  it('нет прогресса', () => fails(zipOf({ 'x/manifest.json': manifest() }), /нет progress\.json/));
  it('прогресс не похож на прогресс', () =>
    fails(zipOf({ 'x/manifest.json': manifest(), 'x/progress.json': JSON.stringify({ schemaVersion: 1, concepts: [] }) }), /нет раздела concepts/));

  it('слишком большой архив не распаковывается', () => {
    const zip = zipOf({ ...good, 'ait-2026-11-29/attempts/a1.json': JSON.stringify(attempt('a1')), 'ait-2026-11-29/attempts/a1.webm': new Uint8Array(5000) });
    fails(zip, /Архив слишком большой/, { ...LIMITS, archiveBytes: 100 });
    fails(zip, /распаковывается в/, { ...LIMITS, unpackedBytes: 1000 });
    fails(zip, /слишком большой для JSON/, { ...LIMITS, jsonBytes: 10 });
  });
});
