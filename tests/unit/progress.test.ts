import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  ProgressSchemaError,
  SCHEMA_VERSION,
  bumpActivity,
  cardOf,
  decayProgress,
  defaultProgress,
  gradeConcept,
  inspectProgress,
  isStarted,
  looksLikeProgress,
  markExported,
  migrate,
  needsMigration,
  schemaOf,
  summarizeProgress,
  updateSettings,
} from '../../src/core/progress';
import { DAY, newForm } from '../../src/core/srs';
import { at } from './helpers';

const NOW = at('2026-11-29', 10);

describe('документ прогресса', () => {
  it('прогресс по умолчанию – текущая схема, пустые разделы, настройки по умолчанию', () => {
    expect(SCHEMA_VERSION).toBe(1);
    expect(defaultProgress()).toEqual({
      schemaVersion: 1,
      concepts: {},
      questions: {},
      misses: {},
      activity: {},
      settings: { newBatch: 7, warmupLimit: 20, theme: 'system' },
      archive: { lastExportAt: null, attemptsSinceExport: 0 },
    });
    expect(defaultProgress()).not.toBe(defaultProgress());
    expect(defaultProgress().settings).not.toBe(DEFAULT_SETTINGS);
  });
});

describe('миграция', () => {
  // Схема 0 – документ без schemaVersion: те же поля, без версии и с дырами.
  const v0 = {
    concepts: {
      'alpha.one': { fwd: { lvl: 4, due: NOW + DAY, peak: 5, correct: 6, wrong: 1 }, lastSeen: NOW - DAY },
    },
    questions: { 'au55.q46': { attempts: 2, lastAt: NOW - DAY, lastScoredAt: NOW - DAY, lastChecked: ['a', 'b'], step: 1, due: '2026-12-05' } },
    misses: { 'au55.q46': { c: { addedAt: NOW - DAY, known: 1, knownDate: '2026-11-28', lastSeen: NOW - DAY } } },
    activity: { '2026-11-28': 5 },
    settings: { newBatch: 5 },
  };

  it('из схемы 0 (нет schemaVersion) в текущую: данные на месте, дыры заполнены', () => {
    expect(schemaOf(v0)).toBe(0);
    expect(needsMigration(v0)).toBe(true);
    const m = migrate(v0);
    expect(m.schemaVersion).toBe(SCHEMA_VERSION);
    expect(m.concepts['alpha.one']).toEqual({
      fwd: { lvl: 4, due: NOW + DAY, peak: 5, correct: 6, wrong: 1 },
      rev: newForm(),
      lastSeen: NOW - DAY,
    });
    expect(m.questions['au55.q46']).toEqual(v0.questions['au55.q46']);
    expect(m.misses).toEqual(v0.misses);
    expect(m.activity).toEqual({ '2026-11-28': 5 });
    expect(m.settings).toEqual({ newBatch: 5, warmupLimit: 20, theme: 'system' });
    expect(m.archive).toEqual({ lastExportAt: null, attemptsSinceExport: 0 });
    expect(needsMigration(m)).toBe(false);
  });

  it('schemaVersion: 0 – то же, что без версии', () => {
    expect(migrate({ ...v0, schemaVersion: 0 })).toEqual(migrate(v0));
  });

  it('пустой объект и мусор дают прогресс по умолчанию', () => {
    expect(migrate({})).toEqual(defaultProgress());
    for (const junk of [null, undefined, [], 'строка', 42, true]) {
      expect(migrate(junk)).toEqual(defaultProgress());
    }
  });

  it('более новая схема – ошибка, а не тихая перезапись', () => {
    expect(() => migrate({ schemaVersion: SCHEMA_VERSION + 1, concepts: {} })).toThrow(ProgressSchemaError);
    expect(() => migrate({ schemaVersion: SCHEMA_VERSION + 1 })).toThrow(/более новой версией/);
  });

  it('вход не меняется, повторная миграция ничего не меняет', () => {
    const input = JSON.parse(JSON.stringify(v0));
    const once = migrate(input);
    expect(input).toEqual(v0);
    expect(migrate(once)).toEqual(once);
  });

  it('прогресс по пропавшим id и лишние поля сохраняются', () => {
    const m = migrate({
      schemaVersion: 1,
      concepts: { 'gone.concept': { fwd: { lvl: 3, due: 1, peak: 3, correct: 3, wrong: 0 }, rev: newForm(), lastSeen: 1, note: 'x' } },
      questions: { 'gone.q': { attempts: 1, lastAt: 1, lastScoredAt: 1, lastChecked: ['zz'], step: 0, due: '2026-11-30' } },
      misses: { 'gone.q': { zz: { addedAt: 1, known: 0, knownDate: null, lastSeen: 0 } } },
      extra: { kept: true },
    });
    expect(Object.keys(m.concepts)).toEqual(['gone.concept']);
    expect((m.concepts['gone.concept'] as unknown as { note: string }).note).toBe('x');
    expect(m.questions['gone.q']?.lastChecked).toEqual(['zz']);
    expect(m.misses['gone.q']?.zz?.addedAt).toBe(1);
    expect((m as unknown as { extra: unknown }).extra).toEqual({ kept: true });
  });

  it('испорченные значения заменяются по умолчанию, записи-не-объекты отбрасываются', () => {
    const m = migrate({
      schemaVersion: 1,
      concepts: { 'alpha.one': { fwd: { lvl: 99, due: 'завтра', peak: -3 }, rev: 'мусор' }, 'alpha.two': 'мусор' },
      questions: { 'au55.q46': { attempts: -1, step: 7, due: '2026-02-30', lastChecked: ['a', 3] } },
      misses: { 'au55.q46': { a: { known: 2, knownDate: '2026-11-28' }, b: null }, 'au55.q03': {} },
      activity: { '2026-11-28': 2, 'вчера': 3, '2026-11-27': -1 },
      settings: { newBatch: 1000, warmupLimit: 'много', theme: 'neon' },
      archive: { lastExportAt: 'давно', attemptsSinceExport: 3.7 },
    });
    expect(m.concepts['alpha.one']).toEqual({ fwd: { lvl: 10, due: 0, peak: 0, correct: 0, wrong: 0 }, rev: newForm(), lastSeen: 0 });
    expect(m.concepts['alpha.two']).toBeUndefined();
    expect(m.questions['au55.q46']).toEqual({ attempts: 0, lastAt: 0, lastScoredAt: null, lastChecked: ['a'], step: 3, due: null });
    expect(m.misses).toEqual({ 'au55.q46': { a: { addedAt: 0, known: 1, knownDate: '2026-11-28', lastSeen: 0 } } });
    expect(m.activity).toEqual({ '2026-11-28': 2 });
    expect(m.settings).toEqual({ newBatch: 30, warmupLimit: 20, theme: 'system' });
    expect(m.archive).toEqual({ lastExportAt: null, attemptsSinceExport: 3 });
  });
});

describe('проверка «похоже на прогресс» перед импортом', () => {
  it('принимает документ текущей схемы и результат миграции', () => {
    expect(inspectProgress(defaultProgress())).toEqual({ ok: true, schemaVersion: 1 });
    expect(looksLikeProgress(migrate({}))).toBe(true);
  });

  it('отклоняет мусор с понятной причиной', () => {
    const cases: [unknown, RegExp][] = [
      [null, /ожидался объект/],
      [[], /ожидался объект/],
      ['{}', /ожидался объект/],
      [{ concepts: {}, questions: {}, misses: {} }, /нет версии схемы/],
      [{ schemaVersion: '1', concepts: {}, questions: {}, misses: {} }, /нет версии схемы/],
      [{ schemaVersion: 1, questions: {}, misses: {} }, /нет раздела concepts/],
      [{ schemaVersion: 1, concepts: {}, misses: {} }, /нет раздела questions/],
      [{ schemaVersion: 1, concepts: {}, questions: {}, misses: [] }, /нет раздела misses/],
      [{ schemaVersion: 2, concepts: {}, questions: {}, misses: {} }, /более новой версией/],
    ];
    for (const [raw, reason] of cases) {
      const r = inspectProgress(raw);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toMatch(reason);
      expect(looksLikeProgress(raw)).toBe(false);
    }
  });
});

describe('сводка перед импортом', () => {
  it('считает понятия, вопросы, попытки, пропуски и дни', () => {
    const doc = migrate({
      schemaVersion: 1,
      concepts: { 'alpha.one': {}, 'gone.concept': {} },
      questions: { 'au55.q46': { attempts: 3 }, 'au55.q12': { attempts: 1 }, 'au55.q03': { attempts: 0 } },
      misses: { 'au55.q46': { a: {}, b: {} }, 'au55.q12': { c: {} } },
      activity: { '2026-11-27': 2, '2026-11-29': 4 },
    });
    expect(summarizeProgress(doc)).toEqual({ concepts: 2, questions: 2, attempts: 4, misses: 3, days: 2, lastDay: '2026-11-29' });
    expect(summarizeProgress(defaultProgress())).toEqual({ concepts: 0, questions: 0, attempts: 0, misses: 0, days: 0, lastDay: null });
  });
});

describe('оценка понятия', () => {
  it('первая самооценка создаёт запись: понятие начато; документ не мутирован', () => {
    const doc = defaultProgress();
    expect(isStarted(doc, 'alpha.one')).toBe(false);
    const { progress, hint } = gradeConcept(doc, 'alpha.one', 'fwd', 'yes', NOW);
    expect(hint).toBe('');
    expect(isStarted(progress, 'alpha.one')).toBe(true);
    expect(progress.concepts['alpha.one']).toEqual({ fwd: { lvl: 1, due: NOW, peak: 1, correct: 1, wrong: 0 }, rev: newForm(), lastSeen: NOW });
    expect(doc).toEqual(defaultProgress());
    expect(progress.activity).toEqual({ '2026-11-29': 1 });
  });

  it('«забыл» на новом понятии тоже начинает его', () => {
    const { progress } = gradeConcept(defaultProgress(), 'alpha.one', 'fwd', 'forgot', NOW);
    expect(isStarted(progress, 'alpha.one')).toBe(true);
    expect(cardOf(progress, 'alpha.one').fwd.lvl).toBe(0);
  });

  it('id вроде constructor не находит свойство прототипа', () => {
    expect(isStarted(defaultProgress(), 'constructor')).toBe(false);
    expect(cardOf(defaultProgress(), 'toString')).toEqual({ fwd: newForm(), rev: newForm(), lastSeen: 0 });
  });
});

describe('распад уровней', () => {
  it('работает на копиях; без изменений возвращает тот же объект', () => {
    const doc = migrate({
      schemaVersion: 1,
      concepts: { 'alpha.one': { fwd: { lvl: 5, due: NOW, peak: 5, correct: 5, wrong: 0 }, rev: { lvl: 3, due: NOW, peak: 3, correct: 3, wrong: 0 }, lastSeen: NOW } },
    });
    expect(decayProgress(doc, NOW + DAY)).toBe(doc);

    const later = decayProgress(doc, NOW + 7 * DAY); // окно прощения уровня 5 – 6 дней, уровня 3 – 2 дня
    expect(later).not.toBe(doc);
    expect(later.concepts['alpha.one']?.fwd.lvl).toBe(4);
    expect(later.concepts['alpha.one']?.fwd.peak).toBe(5);
    expect(later.concepts['alpha.one']?.rev.lvl).toBeLessThan(3);
    expect(doc.concepts['alpha.one']?.fwd.lvl).toBe(5);
    expect(decayProgress(later, NOW + 7 * DAY)).toBe(later);
  });
});

describe('настройки, архив, активность', () => {
  it('updateSettings зажимает числа и не принимает неизвестную тему', () => {
    const doc = updateSettings(defaultProgress(), { newBatch: 0, warmupLimit: 50, theme: 'dark' });
    expect(doc.settings).toEqual({ newBatch: 1, warmupLimit: 50, theme: 'dark' });
    expect(updateSettings(doc, { theme: 'neon' as never }).settings.theme).toBe('system');
  });

  it('markExported обнуляет счётчик попыток и запоминает время', () => {
    const doc = { ...defaultProgress(), archive: { lastExportAt: null, attemptsSinceExport: 12 } };
    expect(markExported(doc, NOW).archive).toEqual({ lastExportAt: NOW, attemptsSinceExport: 0 });
  });

  it('bumpActivity считает действия по местной дате', () => {
    let doc = bumpActivity(defaultProgress(), at('2026-11-29', 0, 10));
    doc = bumpActivity(doc, at('2026-11-29', 23, 50));
    doc = bumpActivity(doc, at('2026-11-30', 0, 10));
    expect(doc.activity).toEqual({ '2026-11-29': 2, '2026-11-30': 1 });
  });
});
