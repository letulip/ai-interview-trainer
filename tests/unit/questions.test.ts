import { describe, expect, it } from 'vitest';
import { defaultProgress } from '../../src/core/progress';
import type { ProgressDoc } from '../../src/core/progress';
import { QUESTION_LADDER, coverageOf, questionState, recordAttempt, scheduleQuestion } from '../../src/core/questions';
import type { SheetQuestion } from '../../src/core/types';
import { at, fixtureIndex, question, sheetQuestion } from './helpers';

const index = fixtureIndex();
const q46 = sheetQuestion(index, 'au55.q46'); // пункты a–e
const q10 = sheetQuestion(index, 'own.alpha-sheet'); // пункты a–j
const stub = question(index, 'au55.q03');
const DAY1 = '2026-11-29';

describe('покрытие чек-листа', () => {
  it('доля отмеченных пунктов текущего листа, процент с округлением вниз', () => {
    expect(coverageOf(q46, ['a', 'b', 'c', 'd'])).toEqual({
      checked: 4,
      total: 5,
      percent: 80,
      checkedIds: ['a', 'b', 'c', 'd'],
      missedIds: ['e'],
    });
    expect(coverageOf(q10, ['a', 'b', 'c', 'd', 'e', 'f', 'g'])?.percent).toBe(70);
    const three = { ...q10, mustInclude: q10.mustInclude.slice(0, 3) };
    expect(coverageOf(three, ['a', 'b'])?.percent).toBe(66);
  });

  it('пункты, которых в листе больше нет, не учитываются; новые пункты листа – несказанные', () => {
    expect(coverageOf(q46, ['a', 'b', 'zz', 'old'])).toMatchObject({ checked: 2, total: 5, percent: 40, checkedIds: ['a', 'b'] });
    const shorter: SheetQuestion = { ...q46, mustInclude: q46.mustInclude.filter((i) => i.id !== 'e') };
    expect(coverageOf(shorter, ['a', 'b', 'c', 'd', 'e'])).toMatchObject({ checked: 4, total: 4, percent: 100, missedIds: [] });
  });

  it('у заготовки покрытия нет', () => {
    expect(coverageOf(stub, ['a'])).toBeNull();
  });
});

describe('расписание вопросов', () => {
  it('меньше 50 % – завтра, 50–79 % – через 3 дня', () => {
    expect(scheduleQuestion(0, 0, DAY1)).toEqual({ step: 0, days: 1, due: '2026-11-30' });
    expect(scheduleQuestion(0, 49, DAY1)).toEqual({ step: 0, days: 1, due: '2026-11-30' });
    expect(scheduleQuestion(0, 50, DAY1)).toEqual({ step: 0, days: 3, due: '2026-12-02' });
    expect(scheduleQuestion(0, 79, DAY1)).toEqual({ step: 0, days: 3, due: '2026-12-02' });
  });

  it('80 % и выше – 7 дней, при следующем таком же результате – 14, затем 30 и дальше 30', () => {
    expect(QUESTION_LADDER).toEqual([7, 14, 30]);
    expect(scheduleQuestion(0, 80, DAY1)).toEqual({ step: 1, days: 7, due: '2026-12-06' });
    expect(scheduleQuestion(1, 90, DAY1)).toEqual({ step: 2, days: 14, due: '2026-12-13' });
    expect(scheduleQuestion(2, 100, DAY1)).toEqual({ step: 3, days: 30, due: '2026-12-29' });
    expect(scheduleQuestion(3, 100, DAY1)).toEqual({ step: 3, days: 30, due: '2026-12-29' });
  });

  it('результат ниже 80 % сбрасывает ступень', () => {
    expect(scheduleQuestion(3, 79, DAY1)).toEqual({ step: 0, days: 3, due: '2026-12-02' });
    expect(scheduleQuestion(2, 10, DAY1)).toEqual({ step: 0, days: 1, due: '2026-11-30' });
    expect(scheduleQuestion(0, 85, DAY1).step).toBe(1);
  });

  it('цепочка попыток: 7, 14, сброс, снова 7', () => {
    const all = ['a', 'b', 'c', 'd', 'e'];
    let doc: ProgressDoc = defaultProgress();
    const steps: [string, string[], string][] = [
      ['2026-11-29', all, '2026-12-06'],
      ['2026-12-06', all, '2026-12-20'],
      ['2026-12-20', ['a', 'b', 'c'], '2026-12-23'],
      ['2026-12-23', ['a', 'b', 'c', 'd'], '2026-12-30'],
    ];
    for (const [day, checked, due] of steps) {
      const out = recordAttempt(doc, q46, checked, at(day, 20));
      expect(out.schedule?.due).toBe(due);
      doc = out.progress;
    }
    expect(doc.questions['au55.q46']).toMatchObject({ attempts: 4, step: 1, due: '2026-12-30', lastChecked: ['a', 'b', 'c', 'd'] });
  });

  it('повтор до даты показа с 80 % и выше: ступень и дата не меняются', () => {
    expect(scheduleQuestion(1, 90, '2026-11-30', '2026-12-06')).toEqual({ step: 1, days: 6, due: '2026-12-06', kept: true });
    expect(scheduleQuestion(0, 100, '2026-11-30', '2026-12-02')).toEqual({ step: 0, days: 2, due: '2026-12-02', kept: true });
    expect(scheduleQuestion(3, 80, '2026-12-01', '2026-12-29')).toEqual({ step: 3, days: 28, due: '2026-12-29', kept: true });
  });

  it('повтор до даты показа ниже 80 % – по общему правилу: ступень сбрасывается, дата ближе', () => {
    expect(scheduleQuestion(1, 79, '2026-11-30', '2026-12-06')).toEqual({ step: 0, days: 3, due: '2026-12-03' });
    expect(scheduleQuestion(2, 10, '2026-11-30', '2026-12-13')).toEqual({ step: 0, days: 1, due: '2026-12-01' });
  });

  it('в день показа и позже лестница растёт как обычно', () => {
    expect(scheduleQuestion(1, 90, '2026-12-06', '2026-12-06')).toEqual({ step: 2, days: 14, due: '2026-12-20' });
    expect(scheduleQuestion(1, 90, '2026-12-09', '2026-12-06')).toEqual({ step: 2, days: 14, due: '2026-12-23' });
    expect(scheduleQuestion(0, 80, DAY1, null)).toEqual({ step: 1, days: 7, due: '2026-12-06' });
  });

  it('два ответа за день на 80 % и выше поднимают лестницу один раз', () => {
    const all = ['a', 'b', 'c', 'd', 'e'];
    const first = recordAttempt(defaultProgress(), q46, all, at(DAY1, 9));
    const second = recordAttempt(first.progress, q46, all, at(DAY1, 21));
    expect(first.schedule).toEqual({ step: 1, days: 7, due: '2026-12-06' });
    expect(second.schedule).toEqual({ step: 1, days: 7, due: '2026-12-06', kept: true });
    // Попытка всё равно засчитана: счётчик, время, отметки последней попытки.
    expect(second.progress.questions['au55.q46']).toMatchObject({ attempts: 2, lastAt: at(DAY1, 21), lastScoredAt: at(DAY1, 21), step: 1, due: '2026-12-06' });
    // В день показа – следующая ступень.
    const onDue = recordAttempt(second.progress, q46, all, at('2026-12-06', 10));
    expect(onDue.schedule).toEqual({ step: 2, days: 14, due: '2026-12-20' });
  });

  it('повтор до срока с 80 % и выше: неназванные пункты всё равно уходят в пропуски', () => {
    const first = recordAttempt(defaultProgress(), q46, ['a', 'b', 'c', 'd', 'e'], at(DAY1, 9));
    const early = recordAttempt(first.progress, q46, ['a', 'b', 'c', 'd'], at('2026-11-30', 9));
    expect(early.schedule?.kept).toBe(true);
    expect(early.progress.questions['au55.q46']).toMatchObject({ step: 1, due: '2026-12-06', lastChecked: ['a', 'b', 'c', 'd'] });
    expect(Object.keys(early.progress.misses['au55.q46'] ?? {})).toEqual(['e']);
  });

  it('повтор до срока ниже 80 % возвращает вопрос раньше', () => {
    const first = recordAttempt(defaultProgress(), q46, ['a', 'b', 'c', 'd', 'e'], at(DAY1, 9));
    const early = recordAttempt(first.progress, q46, ['a', 'b'], at('2026-11-30', 9));
    expect(early.schedule).toEqual({ step: 0, days: 1, due: '2026-12-01' });
    expect(early.progress.questions['au55.q46']).toMatchObject({ attempts: 2, step: 0, due: '2026-12-01' });
  });

  it('дата показа – по местной дате попытки, а не по UTC', () => {
    // 07:30 по местному времени 29 ноября – это ещё 28 ноября по UTC; «завтра» – 30 ноября.
    const out = recordAttempt(defaultProgress(), q46, [], at(DAY1, 7, 30));
    expect(out.schedule?.due).toBe('2026-11-30');
  });
});

describe('сохранение попытки', () => {
  it('вопрос с листом: дата показа, неотмеченные пункты – в пропуски, счётчики растут', () => {
    const now = at(DAY1, 21);
    const doc = defaultProgress();
    const out = recordAttempt(doc, q46, ['a', 'c', 'e'], now);
    expect(out.coverage?.percent).toBe(60);
    expect(out.schedule).toEqual({ step: 0, days: 3, due: '2026-12-02' });
    expect(out.progress.questions['au55.q46']).toEqual({
      attempts: 1,
      lastAt: now,
      lastScoredAt: now,
      lastChecked: ['a', 'c', 'e'],
      step: 0,
      due: '2026-12-02',
    });
    expect(Object.keys(out.progress.misses['au55.q46'] ?? {})).toEqual(['b', 'd']);
    expect(out.progress.misses['au55.q46']?.b).toEqual({ addedAt: now, known: 0, knownDate: null, lastSeen: 0 });
    expect(out.progress.archive.attemptsSinceExport).toBe(1);
    expect(out.progress.activity).toEqual({ [DAY1]: 1 });
    expect(doc).toEqual(defaultProgress());
  });

  it('заготовка: попытка без покрытия и без даты показа, но засчитана', () => {
    const now = at(DAY1, 21);
    const out = recordAttempt(defaultProgress(), stub, [], now);
    expect(out.coverage).toBeNull();
    expect(out.schedule).toBeNull();
    expect(out.progress.questions['au55.q03']).toEqual({ attempts: 1, lastAt: now, lastScoredAt: null, lastChecked: [], step: 0, due: null });
    expect(out.progress.misses).toEqual({});
    expect(out.progress.archive.attemptsSinceExport).toBe(1);
  });

  it('полное покрытие пропусков не добавляет', () => {
    const out = recordAttempt(defaultProgress(), q46, ['a', 'b', 'c', 'd', 'e'], at(DAY1));
    expect(out.progress.misses).toEqual({});
  });
});

describe('состояние вопроса', () => {
  it('нет попыток – пустое состояние', () => {
    expect(questionState(q46, defaultProgress(), DAY1)).toEqual({
      attempts: 0,
      lastAt: null,
      coverage: null,
      due: null,
      dueIn: null,
      isDue: false,
      step: 0,
    });
  });

  it('срок, просрочка и покрытие последней попытки по текущему листу', () => {
    const now = at(DAY1, 9);
    const { progress } = recordAttempt(defaultProgress(), q46, ['a', 'b', 'c', 'd', 'e'], now);
    expect(questionState(q46, progress, DAY1)).toMatchObject({ attempts: 1, lastAt: now, due: '2026-12-06', dueIn: 7, isDue: false, step: 1 });
    expect(questionState(q46, progress, '2026-12-06')).toMatchObject({ dueIn: 0, isDue: true });
    expect(questionState(q46, progress, '2026-12-08')).toMatchObject({ dueIn: -2, isDue: true });
    expect(questionState(q46, progress, DAY1).coverage?.percent).toBe(100);

    // В листе появились два новых пункта: прошлая попытка покрывает 5 из 7.
    const grown: SheetQuestion = { ...q46, mustInclude: [...q46.mustInclude, { id: 'f', text: 'New point f' }, { id: 'g', text: 'New point g' }] };
    expect(questionState(grown, progress, DAY1).coverage).toMatchObject({ checked: 5, total: 7, percent: 71 });
  });

  it('у заготовки после попытки нет ни покрытия, ни срока', () => {
    const { progress } = recordAttempt(defaultProgress(), stub, [], at(DAY1));
    expect(questionState(stub, progress, DAY1)).toMatchObject({ attempts: 1, coverage: null, due: null, isDue: false });
  });
});
