// @vitest-environment node
// Запись прогресса без потерь (sync.ts): две вкладки на одном хранилище, прогресс новой схемы,
// загрузка архива посреди записи, неудачная запись, чтение при запуске.
import { describe, expect, it } from 'vitest';
import { DAY, defaultProgress, gradeConcept, SCHEMA_VERSION, updateSettings } from '../../src/core/index';
import type { ProgressDoc } from '../../src/core/index';
import { memoryStore } from '../../src/lib/db';
import type { Store } from '../../src/lib/db';
import { ProgressSync } from '../../src/lib/sync';
import type { SyncEvents } from '../../src/lib/sync';
import { at } from './helpers';

const NOW = at('2026-11-29', 10);
const clock = () => NOW;
const grade = (id: string) => (d: ProgressDoc) => gradeConcept(d, id, 'fwd', 'yes', NOW).progress;
const theme = (t: 'light' | 'dark') => (d: ProgressDoc) => updateSettings(d, { theme: t });

async function tab(store: Store, events: SyncEvents = {}): Promise<ProgressSync> {
  const sync = new ProgressSync(store, events, clock);
  await sync.load();
  return sync;
}

async function stored(store: Store): Promise<ProgressDoc> {
  return (await store.readProgress()).raw as ProgressDoc;
}

describe('две вкладки на одном хранилище', () => {
  it('устаревшая вкладка не затирает чужие изменения: её правка ложится поверх', async () => {
    const store = memoryStore();
    const a = await tab(store);
    const b = await tab(store);
    // Окно A учит понятие, окно B, открытое раньше и не знающее об этом, меняет тему.
    a.apply(grade('alpha.one'));
    await a.flushAndWait();
    b.apply(theme('dark'));
    await b.flushAndWait();

    const doc = await stored(store);
    expect(Object.keys(doc.concepts)).toEqual(['alpha.one']);
    expect(doc.settings.theme).toBe('dark');
    expect(doc.activity).toEqual({ '2026-11-29': 1 });
    expect(b.doc).toEqual(doc);
    expect(b.dirty).toBe(false);
    // A узнаёт о теме, перечитав прогресс (в приложении – по BroadcastChannel или при возвращении на вкладку).
    expect(await a.reload()).toBe(true);
    expect(a.doc.settings.theme).toBe('dark');
  });

  it('вперемешку и без ожидания: все оценки обеих вкладок на месте', async () => {
    const store = memoryStore();
    const a = await tab(store);
    const b = await tab(store);
    for (let i = 0; i < 6; i += 1) {
      a.apply(grade(`alpha.a${i}`));
      b.apply(grade(`alpha.b${i}`));
    }
    await Promise.all([a.flushAndWait(), b.flushAndWait()]);
    const doc = await stored(store);
    expect(Object.keys(doc.concepts).sort()).toEqual([...[0, 1, 2, 3, 4, 5].map((i) => `alpha.a${i}`), ...[0, 1, 2, 3, 4, 5].map((i) => `alpha.b${i}`)].sort());
    expect(doc.activity['2026-11-29']).toBe(12);
  });

  it('сообщение о записи: соседняя вкладка без своих изменений перечитывает прогресс', async () => {
    const store = memoryStore();
    let b: ProgressSync | null = null;
    let changed: ProgressDoc | null = null;
    const a = await tab(store, { saved: () => void b?.reload() });
    b = await tab(store, { change: (doc) => (changed = doc) });
    a.apply(grade('alpha.one'));
    await a.flushAndWait();
    await new Promise((r) => setTimeout(r, 0));
    expect(Object.keys(b.doc.concepts)).toEqual(['alpha.one']);
    expect(changed).toBe(b.doc);
  });

  it('вкладка со своими незаписанными изменениями не перечитывает прогресс поверх них', async () => {
    const store = memoryStore();
    const failing: Store = { ...store, writeProgress: async () => Promise.reject(new Error('нет места')) };
    const a = new ProgressSync(failing, {}, clock);
    await a.load();
    a.apply(theme('dark'));
    await a.flushAndWait();
    await store.writeProgress(grade('alpha.one')(defaultProgress()), 0);
    expect(await a.reload()).toBe(false);
    expect(a.doc.settings.theme).toBe('dark');
  });
});

describe('прогресс более новой схемы', () => {
  it('вкладка старой версии перестаёт писать и не трогает записанное', async () => {
    const store = memoryStore();
    let locked = '';
    const old = await tab(store, { locked: (m) => (locked = m) });
    // Другое окно обновилось и записало прогресс схемы новее.
    const future = { ...defaultProgress(), schemaVersion: SCHEMA_VERSION + 1, extra: 'из новой версии' };
    await store.putKv('progress', future);
    await store.putKv('progress.meta', { rev: 7, schemaVersion: SCHEMA_VERSION + 1 });

    old.apply(grade('alpha.one'));
    await old.flushAndWait();
    expect(await store.getKv('progress')).toEqual(future);
    expect(old.locked).toMatch(/более новой версией/);
    expect(locked).toBe(old.locked);
    // Дальше изменения живут только в памяти.
    old.apply(theme('dark'));
    await old.flushAndWait();
    expect(await store.getKv('progress')).toEqual(future);
  });

  it('документ новой схемы записан без progress.meta – вкладка не пишет поверх (R1)', async () => {
    const store = memoryStore();
    const open = await tab(store);
    open.apply(grade('alpha.one'));
    await open.flushAndWait();
    expect(await store.getKv('progress.meta')).toEqual({ rev: 1, schemaVersion: SCHEMA_VERSION });
    // Писатель, который не ведёт meta, кладёт документ новой схемы; открытое окно его не перечитывало.
    const future = { ...defaultProgress(), schemaVersion: SCHEMA_VERSION + 1, extra: 'из новой версии' };
    await store.putKv('progress', future);
    open.apply(grade('alpha.two'));
    await open.flushAndWait();
    expect(await store.getKv('progress')).toEqual(future);
    expect(open.locked).toMatch(/более новой версией/);
  });

  it('непонятный документ в хранилище: открытая вкладка блокируется и не пишет', async () => {
    const store = memoryStore();
    const open = await tab(store);
    await store.putKv('progress', { schemaVersion: 'два', concepts: 'что-то другое' });
    open.apply(theme('dark'));
    await open.flushAndWait();
    expect(await store.getKv('progress')).toEqual({ schemaVersion: 'два', concepts: 'что-то другое' });
    expect(open.locked).toMatch(/не понимает/);
  });

  it('непонятный документ при перечитывании из другой вкладки – тоже блокировка, документ в памяти прежний', async () => {
    const store = memoryStore();
    await store.writeProgress(grade('alpha.one')(defaultProgress()), 0);
    const reader = await tab(store);
    await store.putKv('progress', { schemaVersion: 'два' });
    await store.putKv('progress.meta', { rev: 5, schemaVersion: SCHEMA_VERSION });
    expect(await reader.reload()).toBe(false);
    expect(reader.locked).toMatch(/не понимает/);
    expect(Object.keys(reader.doc.concepts)).toEqual(['alpha.one']);
  });

  it('при чтении из другой вкладки – тоже блокировка, а не тихий пропуск', async () => {
    const store = memoryStore();
    const old = await tab(store);
    await store.putKv('progress', { ...defaultProgress(), schemaVersion: SCHEMA_VERSION + 1 });
    await store.putKv('progress.meta', { rev: 3, schemaVersion: SCHEMA_VERSION + 1 });
    expect(await old.reload()).toBe(false);
    expect(old.locked).toMatch(/более новой версией/);
  });
});

describe('загрузка архива посреди записи', () => {
  it('изменение во время загрузки не ложится поверх архива', async () => {
    const store = memoryStore();
    const a = await tab(store);
    a.apply(theme('light'));
    await a.flushAndWait();

    const imported = grade('alpha.one')(defaultProgress());
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const replacing = a.replace(imported, async () => {
      await gate;
      return store.replaceAll(imported, [], new Map());
    });
    a.apply(theme('dark')); // нажали тему, пока идёт «Восстанавливаю…»
    release();
    await replacing;
    await a.flushAndWait();

    expect(await stored(store)).toEqual(imported);
    expect(a.doc).toEqual(imported);
    expect(a.dirty).toBe(false);
    // Дальше всё пишется поверх архива.
    a.apply(theme('dark'));
    await a.flushAndWait();
    expect((await stored(store)).concepts['alpha.one']).toBeDefined();
    expect((await stored(store)).settings.theme).toBe('dark');
  });

  it('загрузка не удалась – сделанное за это время всё равно записывается', async () => {
    const store = memoryStore();
    const a = await tab(store);
    const failed = a.replace(defaultProgress(), async () => {
      a.apply(theme('dark'));
      throw new Error('архив не лёг');
    });
    await expect(failed).rejects.toThrow('архив не лёг');
    await a.flushAndWait();
    expect((await stored(store)).settings.theme).toBe('dark');
  });
});

describe('неудачная запись', () => {
  it('изменения остаются в очереди и записываются при следующей возможности', async () => {
    const store = memoryStore();
    let fail = 1;
    const flaky: Store = {
      ...store,
      writeProgress: (doc, rev) => (fail-- > 0 ? Promise.reject(new Error('квота')) : store.writeProgress(doc, rev)),
    };
    const errors: string[] = [];
    let saved = 0;
    const a = new ProgressSync(flaky, { error: (m) => errors.push(m), saved: () => (saved += 1) }, clock);
    await a.load();
    a.apply(grade('alpha.one'));
    await new Promise((r) => setTimeout(r, 0)); // первая запись уже упала, сама по кругу она не повторяется
    expect(errors).toHaveLength(1);
    expect(a.dirty).toBe(true);
    expect(await store.readProgress()).toEqual({ raw: undefined, rev: 0 });

    a.kick(true); // возвращение на вкладку или следующее действие
    await a.flushAndWait();
    expect(a.dirty).toBe(false);
    expect(saved).toBe(1);
    expect(Object.keys((await stored(store)).concepts)).toEqual(['alpha.one']);
  });
});

describe('чтение при запуске', () => {
  it('пусто – прогресс по умолчанию, без записи', async () => {
    const store = memoryStore();
    const a = new ProgressSync(store, {}, clock);
    expect(await a.load()).toEqual({ backedUp: false });
    expect(a.doc).toEqual(defaultProgress());
    expect(await store.getKv('progress')).toBeUndefined();
  });

  it('схема 0: снимок progress.bak, затем миграция и запись', async () => {
    const store = memoryStore();
    const raw = { concepts: {}, questions: { 'au55.q46': { attempts: 2, step: 1, due: '2026-12-01' } }, misses: {} };
    await store.putKv('progress', raw);
    const a = new ProgressSync(store, {}, clock);
    expect(await a.load()).toEqual({ backedUp: true });
    expect(await store.getKv('progress.bak')).toEqual(raw);
    expect(a.doc.schemaVersion).toBe(SCHEMA_VERSION);
    expect(a.doc.questions['au55.q46']).toMatchObject({ attempts: 2, step: 1, due: '2026-12-01' });
    expect(await stored(store)).toEqual(a.doc);
  });

  it('испорченный документ при запуске: снимок progress.bak, прогресс с нуля, баннер', async () => {
    const store = memoryStore();
    await store.putKv('progress', 'обрывок');
    const a = new ProgressSync(store, {}, clock);
    expect(await a.load()).toEqual({ backedUp: true });
    expect(a.locked).toBe('');
    expect(await store.getKv('progress.bak')).toBe('обрывок');
    expect(await store.readProgress()).toEqual({ raw: defaultProgress(), rev: 1 });
  });

  it('текущая схема: без снимка; распад уровней записывается', async () => {
    const store = memoryStore();
    let doc = gradeConcept(defaultProgress(), 'alpha.one', 'fwd', 'yes', NOW - 40 * DAY).progress;
    const card = doc.concepts['alpha.one']!;
    doc = { ...doc, concepts: { 'alpha.one': { ...card, fwd: { ...card.fwd, lvl: 5, peak: 5, due: NOW - 30 * DAY } } } };
    await store.writeProgress(doc, 0);
    const a = new ProgressSync(store, {}, clock);
    expect(await a.load()).toEqual({ backedUp: false });
    expect(await store.getKv('progress.bak')).toBeUndefined();
    expect(a.doc.concepts['alpha.one']!.fwd.lvl).toBeLessThan(5);
    expect(await store.readProgress()).toEqual({ raw: a.doc, rev: 2 });
  });

  it('прогресс более новой схемы не трогается', async () => {
    const store = memoryStore();
    const future = { ...defaultProgress(), schemaVersion: SCHEMA_VERSION + 1, extra: 'из будущего' };
    await store.putKv('progress', future);
    const a = new ProgressSync(store, {}, clock);
    await a.load();
    expect(a.locked).toMatch(/более новой версией/);
    expect(a.doc).toEqual(defaultProgress());
    expect(await store.getKv('progress')).toEqual(future);
    expect(await store.getKv('progress.bak')).toBeUndefined();
  });
});
