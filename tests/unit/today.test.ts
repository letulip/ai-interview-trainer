import { describe, expect, it } from 'vitest';
import { defaultProgress, gradeConcept, markExported, migrate, updateSettings } from '../../src/core/progress';
import type { ProgressDoc } from '../../src/core/progress';
import { recordAttempt } from '../../src/core/questions';
import { DAY } from '../../src/core/srs';
import type { Form } from '../../src/core/srs';
import {
  archiveReminder,
  gradeWarmupItem,
  newConcepts,
  questionOfDay,
  streak,
  todaySummary,
  warmupDue,
  warmupQueue,
} from '../../src/core/today';
import { at, fixtureIndex, question, sheetQuestion } from './helpers';

const index = fixtureIndex();
const NOW = at('2026-11-29', 10);
const form = (lvl: number, due: number): Form => ({ lvl, due, peak: lvl, correct: lvl, wrong: 0 });

/** Документ с понятиями в разных состояниях. */
function sample(): ProgressDoc {
  return migrate({
    schemaVersion: 1,
    concepts: {
      // fwd ждёт: уровень 4, срок вчера; rev не ждёт: уровень 5, срок через неделю.
      'alpha.one': { fwd: form(4, NOW - DAY), rev: form(5, NOW + 7 * DAY), lastSeen: NOW - DAY },
      // Только что начато в «Новых понятиях»: fwd на уровне 1, rev ещё не спрашивали – обе формы в разминке.
      'alpha.two': { fwd: form(1, NOW - 60_000), rev: form(0, 0), lastSeen: NOW - 60_000 },
      // Обе формы далеко впереди – не ждут.
      'gamma.first': { fwd: form(7, NOW + 3 * DAY), rev: form(7, NOW + 3 * DAY), lastSeen: NOW - DAY },
      // Пропавшее понятие: в разминку не попадает, хоть и просрочено.
      'gone.concept': { fwd: form(5, NOW - 9 * DAY), rev: form(5, NOW - 9 * DAY), lastSeen: 1 },
    },
  });
}

const keys = (items: { key: string }[]) => items.map((i) => i.key);

describe('разминка', () => {
  it('ждут формы начатых понятий, которым пора по движку, и пропуски; неначатые и пропавшие – нет', () => {
    let doc = sample();
    doc = recordAttempt(doc, sheetQuestion(index, 'au55.q46'), ['a', 'b', 'c', 'd'], NOW).progress;
    expect(keys(warmupDue(index, doc, NOW))).toEqual(['c:alpha.one:fwd', 'c:alpha.two:fwd', 'c:alpha.two:rev', 'm:au55.q46:e']);
  });

  it('очередь перемешана с зерном: одно зерно – один порядок', () => {
    const doc = sample();
    const a = warmupQueue(index, doc, { now: NOW, seed: 1 });
    expect(warmupQueue(index, doc, { now: NOW, seed: 1 })).toEqual(a);
    expect(keys(a.items).sort()).toEqual(keys(warmupDue(index, doc, NOW)).sort());
    const orders = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => keys(warmupQueue(index, doc, { now: NOW, seed }).items).join()));
    expect(orders.size).toBeGreaterThan(1);
  });

  it('лимит обрезает очередь, но число ждущих – полное; по умолчанию лимит из настроек', () => {
    const doc = sample();
    const q = warmupQueue(index, doc, { now: NOW, seed: 5, limit: 2 });
    expect(q.total).toBe(3);
    expect(q.items).toHaveLength(2);

    // Все шесть понятий начаты: ждут 12 форм, лимит из настроек – 5.
    let many = updateSettings(defaultProgress(), { warmupLimit: 5 });
    for (const c of index.concepts) many = gradeConcept(many, c.id, 'fwd', 'no', NOW).progress;
    const fromSettings = warmupQueue(index, many, { now: NOW, seed: 5 });
    expect(fromSettings.total).toBe(12);
    expect(fromSettings.items).toHaveLength(5);
  });

  it('оценка карточки разминки идёт в понятие или в пропуск', () => {
    let doc = recordAttempt(sample(), sheetQuestion(index, 'au55.q46'), ['a', 'b', 'c', 'd'], NOW).progress;
    const items = warmupDue(index, doc, NOW);
    const conceptItem = items.find((i) => i.key === 'c:alpha.one:fwd');
    const missItem = items.find((i) => i.kind === 'miss');
    if (!conceptItem || !missItem) throw new Error('нет карточек');

    const r = gradeWarmupItem(doc, conceptItem, 'yes', NOW);
    expect(r.progress.concepts['alpha.one']?.fwd.lvl).toBe(5);
    doc = r.progress;
    doc = gradeWarmupItem(doc, missItem, 'yes', NOW).progress;
    expect(doc.misses['au55.q46']?.e?.known).toBe(1);
    expect(keys(warmupDue(index, doc, NOW))).toEqual(['c:alpha.two:fwd', 'c:alpha.two:rev']);
  });
});

describe('порция новых понятий', () => {
  it('модули по order, внутри – по уровню, затем по порядку в файле', () => {
    expect(newConcepts(index, defaultProgress(), { limit: 10 }).map((c) => c.id)).toEqual([
      'alpha.two',
      'alpha.four',
      'alpha.one',
      'alpha.three',
      'gamma.first',
      'gamma.second',
    ]);
  });

  it('начатые не предлагаются; лимит по умолчанию – из настроек', () => {
    let doc = updateSettings(defaultProgress(), { newBatch: 3 });
    doc = gradeConcept(doc, 'alpha.two', 'fwd', 'no', NOW).progress;
    expect(newConcepts(index, doc).map((c) => c.id)).toEqual(['alpha.four', 'alpha.one', 'alpha.three']);
    expect(newConcepts(index, defaultProgress()).map((c) => c.id)).toHaveLength(6);
  });

  it('«Учить новые из этого модуля»', () => {
    expect(newConcepts(index, defaultProgress(), { moduleId: 'gamma' }).map((c) => c.id)).toEqual(['gamma.first', 'gamma.second']);
    expect(newConcepts(index, defaultProgress(), { moduleId: 'beta' })).toEqual([]);
  });
});

describe('вопрос дня', () => {
  it('первый неотвеченный с листом из модуля с наименьшей волной', () => {
    expect(questionOfDay(index, defaultProgress(), NOW)?.id).toBe('au55.q46');
  });

  it('при равной волне – по order; модуль второй волны – после всех модулей первой', () => {
    let doc = defaultProgress();
    doc = recordAttempt(doc, sheetQuestion(index, 'au55.q46'), ['a'], NOW).progress;
    doc = recordAttempt(doc, sheetQuestion(index, 'own.alpha-sheet'), ['a'], NOW).progress;
    // alpha (волна 1) закрыта; gamma (волна 1, order 3) идёт раньше beta (волна 2, order 2).
    expect(questionOfDay(index, doc, NOW)?.id).toBe('au55.q12');
    doc = recordAttempt(doc, sheetQuestion(index, 'au55.q12'), ['a'], NOW).progress;
    expect(questionOfDay(index, doc, NOW)?.id).toBe('au55.q47');
  });

  it('самый просроченный вопрос с листом важнее неотвеченных', () => {
    let doc = defaultProgress();
    doc = recordAttempt(doc, sheetQuestion(index, 'au55.q46'), ['a'], at('2026-11-20')).progress; // показ 21.11
    doc = recordAttempt(doc, sheetQuestion(index, 'au55.q12'), ['a'], at('2026-11-18')).progress; // показ 19.11
    expect(questionOfDay(index, doc, NOW)?.id).toBe('au55.q12');
    // До срока вопрос не просрочен: остаётся неотвеченный.
    expect(questionOfDay(index, doc, at('2026-11-18', 12))?.id).toBe('own.alpha-sheet');
  });

  it('срок сегодня – уже «пора»; при равном сроке – первый по контенту', () => {
    let doc = defaultProgress();
    doc = recordAttempt(doc, sheetQuestion(index, 'au55.q12'), ['a'], at('2026-11-28')).progress;
    doc = recordAttempt(doc, sheetQuestion(index, 'au55.q46'), ['a'], at('2026-11-28')).progress;
    expect(questionOfDay(index, doc, at('2026-11-29'))?.id).toBe('au55.q46');
  });

  it('все вопросы с листом отвечены и не просрочены – любой неотвеченный, затем null', () => {
    let doc = defaultProgress();
    for (const id of ['au55.q46', 'own.alpha-sheet', 'au55.q12', 'au55.q47']) {
      doc = recordAttempt(doc, sheetQuestion(index, id), ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], NOW).progress;
    }
    expect(questionOfDay(index, doc, NOW)?.id).toBe('au55.q03');
    for (const q of index.questions) {
      if (q.status === 'stub') doc = recordAttempt(doc, question(index, q.id), [], NOW).progress;
    }
    expect(questionOfDay(index, doc, NOW)).toBeNull();
  });

  it('вопрос, у которого была только попытка заготовки, а потом появился лист, – снова «неотвеченный с листом»', () => {
    const asStub = { ...question(index, 'au55.q46'), status: 'stub' as const };
    const doc = recordAttempt(defaultProgress(), asStub, [], NOW).progress;
    expect(questionOfDay(index, doc, NOW)?.id).toBe('au55.q46');
  });
});

describe('серия дней', () => {
  const withDays = (days: string[]) => migrate({ schemaVersion: 1, activity: Object.fromEntries(days.map((d) => [d, 1])) });

  it('считает дни подряд, включая сегодня', () => {
    expect(streak(withDays(['2026-11-27', '2026-11-28', '2026-11-29']), NOW)).toEqual({ days: 3, today: true });
  });

  it('сегодня ещё не занимались – серия до вчера жива', () => {
    expect(streak(withDays(['2026-11-26', '2026-11-27', '2026-11-28']), NOW)).toEqual({ days: 3, today: false });
  });

  it('пропущенный день обрывает серию', () => {
    expect(streak(withDays(['2026-11-25', '2026-11-26', '2026-11-28', '2026-11-29']), NOW)).toEqual({ days: 2, today: true });
    expect(streak(withDays(['2026-11-26', '2026-11-27']), NOW)).toEqual({ days: 0, today: false });
    expect(streak(defaultProgress(), NOW)).toEqual({ days: 0, today: false });
  });

  it('день – по местной дате: 23:50 и 00:10 – два дня подряд', () => {
    let doc = gradeConcept(defaultProgress(), 'alpha.one', 'fwd', 'yes', at('2026-11-28', 23, 50)).progress;
    doc = gradeConcept(doc, 'alpha.one', 'rev', 'yes', at('2026-11-29', 0, 10)).progress;
    expect(streak(doc, at('2026-11-29', 0, 20))).toEqual({ days: 2, today: true });
  });
});

describe('напоминание об архиве', () => {
  it('больше 7 дней с прошлого архива', () => {
    const doc = markExported(defaultProgress(), at('2026-11-21'));
    expect(archiveReminder(doc, at('2026-11-28'))).toBe(false);
    expect(archiveReminder(doc, at('2026-11-29'))).toBe(true);
  });

  it('или 10 попыток с прошлого архива', () => {
    let doc = markExported(defaultProgress(), NOW);
    for (let i = 0; i < 9; i += 1) doc = recordAttempt(doc, sheetQuestion(index, 'au55.q46'), ['a'], NOW).progress;
    expect(archiveReminder(doc, NOW)).toBe(false);
    doc = recordAttempt(doc, sheetQuestion(index, 'au55.q46'), ['a'], NOW).progress;
    expect(archiveReminder(doc, NOW)).toBe(true);
    expect(archiveReminder(markExported(doc, NOW), NOW)).toBe(false);
  });

  it('архива не было: дни – от первого дня с занятиями; без занятий не напоминает', () => {
    expect(archiveReminder(defaultProgress(), NOW)).toBe(false);
    const doc = gradeConcept(defaultProgress(), 'alpha.one', 'fwd', 'yes', at('2026-11-20')).progress;
    expect(archiveReminder(doc, at('2026-11-27'))).toBe(false);
    expect(archiveReminder(doc, at('2026-11-28'))).toBe(true);
  });
});

describe('сводка «Сегодня»', () => {
  it('собирает всё одним вызовом', () => {
    const doc = sample();
    const s = todaySummary(index, doc, { now: NOW, seed: 9 });
    expect(s.warmup).toEqual(warmupQueue(index, doc, { now: NOW, seed: 9 }));
    expect(s.newBatch.map((c) => c.id)).toEqual(['alpha.four', 'alpha.three', 'gamma.second']);
    expect(s.questionOfDay?.id).toBe('au55.q46');
    expect(s.streak).toEqual({ days: 0, today: false });
    expect(s.archiveReminder).toBe(false);
  });
});
