// @vitest-environment node
// Хранилище в памяти (запасной вариант без IndexedDB, те же правила, что у IndexedDB): условная запись прогресса,
// замена архивом, личный слой при запуске.
import { describe, expect, it } from 'vitest';
import { defaultProgress, gradeConcept, SCHEMA_VERSION } from '../../src/core/index';
import type { ProgressDoc } from '../../src/core/index';
import type { AttemptRecord } from '../../src/lib/attempts';
import { MEMORY_WARNING, memoryStore, NewerSchemaError, openStore, storedSchema, UNREADABLE_PROGRESS } from '../../src/lib/db';
import { loadPersonal } from '../../src/lib/persist';
import { at, fixtureIndex } from './helpers';

const NOW = at('2026-11-29', 10);

const attempt = (id: string): AttemptRecord => ({
  v: 1,
  id,
  questionId: 'au55.q46',
  startedAt: NOW,
  durationMs: 1000,
  prepMs: 0,
  plannedMinutes: 5,
  short: false,
  recorded: false,
  mimeType: null,
  checked: [],
  coverage: 0,
  contentVersion: 1,
});

describe('хранилище в памяти', () => {
  it('kv: запись, чтение копии, удаление', async () => {
    const store = memoryStore();
    const doc = defaultProgress();
    await store.putKv('progress', doc);
    const read = (await store.getKv('progress')) as ProgressDoc;
    expect(read).toEqual(doc);
    expect(read).not.toBe(doc);
    await store.deleteKv('progress');
    expect(await store.getKv('progress')).toBeUndefined();
  });

  it('прогресс пишется только поверх той ревизии, от которой работали', async () => {
    const store = memoryStore();
    expect(await store.readProgress()).toEqual({ raw: undefined, rev: 0 });
    expect(await store.writeProgress(defaultProgress(), 0)).toEqual({ ok: true, rev: 1 });
    expect(await store.writeProgress(defaultProgress(), 0)).toEqual({ ok: false, conflict: true, rev: 1 });
    expect(await store.writeProgress(defaultProgress(), 1)).toEqual({ ok: true, rev: 2 });
    expect((await store.readProgress()).rev).toBe(2);
    expect(await store.getKv('progress.meta')).toEqual({ rev: 2, schemaVersion: SCHEMA_VERSION });
  });

  it('прогресс более новой схемы не перезаписывается, даже без записи о ревизии', async () => {
    const store = memoryStore();
    const future = { ...defaultProgress(), schemaVersion: SCHEMA_VERSION + 1 };
    await store.putKv('progress', future);
    expect(await store.writeProgress(defaultProgress(), 0)).toEqual({ ok: false, newer: SCHEMA_VERSION + 1 });
    expect(await store.getKv('progress')).toEqual(future);
    await expect(store.replaceAll(defaultProgress(), [], new Map())).rejects.toThrow(NewerSchemaError);
    expect(await store.getKv('progress')).toEqual(future);
  });

  it('схема новее – по собственному полю документа, даже если progress.meta старая', async () => {
    const store = memoryStore();
    expect(await store.writeProgress(defaultProgress(), 0)).toEqual({ ok: true, rev: 1 });
    // Кто-то, кто meta не ведёт, записал документ новой схемы поверх: meta всё ещё говорит «ревизия 1, схема 1».
    const future = { ...defaultProgress(), schemaVersion: SCHEMA_VERSION + 1, extra: 'из новой версии' };
    await store.putKv('progress', future);
    expect(await store.writeProgress(defaultProgress(), 1)).toEqual({ ok: false, newer: SCHEMA_VERSION + 1 });
    expect(await store.getKv('progress')).toEqual(future);
    await expect(store.replaceAll(defaultProgress(), [], new Map())).rejects.toThrow(/схема 2/);
    expect(await store.getKv('progress')).toEqual(future);
  });

  it('непонятный документ считается более новым; заменить его можно только явно, при запуске', async () => {
    expect(storedSchema(undefined)).toBeUndefined();
    expect(storedSchema({ concepts: {} })).toBe(0);
    expect(storedSchema({ schemaVersion: 1 })).toBe(1);
    for (const bad of ['строка', 42, null, [], { schemaVersion: '2' }, { schemaVersion: 1.5 }, { schemaVersion: -1 }]) {
      expect(storedSchema(bad)).toBe('unreadable');
      const store = memoryStore();
      await store.putKv('progress', bad);
      expect(await store.writeProgress(defaultProgress(), 0)).toEqual({ ok: false, unreadable: true });
      expect(await store.getKv('progress')).toEqual(bad);
      await expect(store.replaceAll(defaultProgress(), [], new Map())).rejects.toThrow(UNREADABLE_PROGRESS);
      expect(await store.writeProgress(defaultProgress(), 0, { replaceUnreadable: true })).toEqual({ ok: true, rev: 1 });
    }
  });

  it('попытка с тем же id не перезаписывает прежнюю', async () => {
    const store = memoryStore();
    await store.addAttempt(attempt('a1'), new Blob(['x']));
    await expect(store.addAttempt({ ...attempt('a1'), durationMs: 5 }, null)).rejects.toThrow();
    expect((await store.listAttempts()).map((a) => a.durationMs)).toEqual([1000]);
    expect(await (await store.getAudio('a1'))?.text()).toBe('x');
    expect(await store.audioBytes()).toBe(1);
  });

  it('загрузка архива заменяет прогресс, попытки и записи, поднимает ревизию, личный слой не трогает', async () => {
    const store = memoryStore();
    await store.putKv('personal', { schemaVersion: 1, questions: {}, stories: {} });
    await store.writeProgress(defaultProgress(), 0);
    await store.addAttempt(attempt('old'), new Blob(['old']));
    const doc = gradeConcept(defaultProgress(), 'alpha.one', 'fwd', 'yes', NOW).progress;
    expect(await store.replaceAll(doc, [attempt('new')], new Map([['new', new Blob(['new'])]]))).toBe(2);
    expect((await store.listAttempts()).map((a) => a.id)).toEqual(['new']);
    expect(await store.getAudio('old')).toBeUndefined();
    expect(await (await store.getAudio('new'))?.text()).toBe('new');
    expect(await store.readProgress()).toEqual({ raw: doc, rev: 2 });
    expect(await store.getKv('personal')).toEqual({ schemaVersion: 1, questions: {}, stories: {} });
  });

  it('архив без записей оставляет записи этого браузера у своих попыток', async () => {
    const store = memoryStore();
    await store.addAttempt(attempt('kept'), new Blob(['kept']));
    await store.addAttempt(attempt('gone'), new Blob(['gone']));
    await store.replaceAll(defaultProgress(), [attempt('kept')], new Map(), new Set(['kept']));
    expect(await (await store.getAudio('kept'))?.text()).toBe('kept');
    expect(await store.getAudio('gone')).toBeUndefined();
  });

  it('без IndexedDB – память и предупреждение', async () => {
    const { store, warning } = await openStore(50);
    expect(store.kind).toBe('memory');
    expect(warning).toBe(MEMORY_WARNING);
    expect(warning).toBe('Прогресс не сохранится: браузер не даёт хранилище');
  });
});

describe('личный слой при запуске', () => {
  const index = fixtureIndex();

  it('нет слоя – null без сообщения', async () => {
    expect(await loadPersonal(memoryStore(), index)).toEqual({ layer: null, note: '' });
  });

  it('сохранённый слой проверяется против контента', async () => {
    const store = memoryStore();
    const layer = { schemaVersion: 1, questions: { 'au55.q46': { level: 'partial', have: ['Made-up fact'] } }, stories: {} };
    await store.putKv('personal', layer);
    expect(await loadPersonal(store, index)).toEqual({ layer, note: '' });
  });

  it('испорченный слой не показывается, владельцу – что делать', async () => {
    const store = memoryStore();
    await store.putKv('personal', { schemaVersion: 7, questions: {} });
    const out = await loadPersonal(store, index);
    expect(out.layer).toBeNull();
    expect(out.note).toMatch(/Загрузите файл заново/);
  });
});
