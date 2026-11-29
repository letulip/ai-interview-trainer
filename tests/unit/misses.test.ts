import { describe, expect, it } from 'vitest';
import { addMisses, dueMisses, gradeMiss, isMissDue, visibleMisses } from '../../src/core/misses';
import { defaultProgress, migrate } from '../../src/core/progress';
import type { ProgressDoc } from '../../src/core/progress';
import { recordAttempt } from '../../src/core/questions';
import { at, fixtureIndex, sheetQuestion } from './helpers';

const index = fixtureIndex();
const q46 = sheetQuestion(index, 'au55.q46');

/** Прогресс после попытки по au55.q46, где пропущены пункты d и e. */
function withMisses(now = at('2026-11-29', 21)): ProgressDoc {
  return recordAttempt(defaultProgress(), q46, ['a', 'b', 'c'], now).progress;
}

const missOf = (doc: ProgressDoc, item: string) => doc.misses['au55.q46']?.[item];

describe('пропуски', () => {
  it('пункт – пара «вопрос, пункт чек-листа»; неотмеченные пункты попадают в очередь', () => {
    const doc = withMisses();
    expect(visibleMisses(index, doc).map((c) => [c.question.id, c.item.id])).toEqual([
      ['au55.q46', 'd'],
      ['au55.q46', 'e'],
    ]);
    expect(visibleMisses(index, doc)[0]?.item.text).toBe('A checkable point d');
  });

  it('уходит после двух «знал» в разные дни', () => {
    let doc = withMisses();
    doc = gradeMiss(doc, 'au55.q46', 'd', 'yes', at('2026-11-29', 22));
    expect(missOf(doc, 'd')).toMatchObject({ known: 1, knownDate: '2026-11-29' });
    doc = gradeMiss(doc, 'au55.q46', 'd', 'yes', at('2026-11-30', 8));
    expect(missOf(doc, 'd')).toBeUndefined();
    expect(missOf(doc, 'e')).toBeDefined();
  });

  it('второй «знал» в тот же день не считается', () => {
    let doc = withMisses();
    doc = gradeMiss(doc, 'au55.q46', 'd', 'yes', at('2026-11-29', 22));
    doc = gradeMiss(doc, 'au55.q46', 'd', 'yes', at('2026-11-29', 23, 30));
    expect(missOf(doc, 'd')).toMatchObject({ known: 1, knownDate: '2026-11-29' });
  });

  it('«забыл» и «не знал» обнуляют счёт', () => {
    for (const grade of ['forgot', 'no'] as const) {
      let doc = withMisses();
      doc = gradeMiss(doc, 'au55.q46', 'd', 'yes', at('2026-11-29', 22));
      doc = gradeMiss(doc, 'au55.q46', 'd', grade, at('2026-11-30', 8));
      expect(missOf(doc, 'd')).toMatchObject({ known: 0, knownDate: null });
      doc = gradeMiss(doc, 'au55.q46', 'd', 'yes', at('2026-11-30', 9));
      expect(missOf(doc, 'd')).toMatchObject({ known: 1, knownDate: '2026-11-30' });
      doc = gradeMiss(doc, 'au55.q46', 'd', 'yes', at('2026-12-01', 9));
      expect(missOf(doc, 'd')).toBeUndefined();
    }
  });

  it('пункт, снова пропущенный в новой попытке, начинает счёт заново', () => {
    let doc = withMisses();
    doc = gradeMiss(doc, 'au55.q46', 'd', 'yes', at('2026-11-29', 22));
    doc = recordAttempt(doc, q46, ['a', 'b', 'c', 'e'], at('2026-11-30', 10)).progress;
    expect(missOf(doc, 'd')).toMatchObject({ known: 0, knownDate: null, addedAt: at('2026-11-30', 10) });
    // Пункт e в новой попытке назван, но пропуском остаётся: уходит только после двух «знал».
    expect(missOf(doc, 'e')).toBeDefined();
  });

  it('последний ушедший пункт убирает и вопрос из пропусков', () => {
    let doc = recordAttempt(defaultProgress(), q46, ['a', 'b', 'c', 'd'], at('2026-11-29')).progress;
    doc = gradeMiss(doc, 'au55.q46', 'e', 'yes', at('2026-11-29'));
    doc = gradeMiss(doc, 'au55.q46', 'e', 'yes', at('2026-11-30'));
    expect(doc.misses).toEqual({});
  });

  it('пропуск ждёт показа, пока сегодня по нему нет засчитанного «знал»', () => {
    let doc = withMisses();
    expect(dueMisses(index, doc, at('2026-11-29', 22)).map((c) => c.item.id)).toEqual(['d', 'e']);
    doc = gradeMiss(doc, 'au55.q46', 'd', 'yes', at('2026-11-29', 22));
    expect(dueMisses(index, doc, at('2026-11-29', 23)).map((c) => c.item.id)).toEqual(['e']);
    expect(dueMisses(index, doc, at('2026-11-30', 8)).map((c) => c.item.id)).toEqual(['d', 'e']);
    const miss = missOf(doc, 'd');
    expect(miss && isMissDue(miss, '2026-11-29')).toBe(false);
  });

  it('оценка уже ушедшего пропуска ничего не меняет', () => {
    const doc = withMisses();
    expect(gradeMiss(doc, 'au55.q46', 'zz', 'yes', at('2026-11-30'))).toBe(doc);
    expect(gradeMiss(doc, 'gone.q', 'a', 'no', at('2026-11-30'))).toBe(doc);
  });

  it('пропуски по пропавшим вопросам и пунктам сохраняются, но не показываются', () => {
    const doc = migrate({
      schemaVersion: 1,
      concepts: {},
      questions: {},
      misses: {
        'gone.q': { a: { addedAt: 1, known: 0, knownDate: null, lastSeen: 0 } },
        'au55.q46': { zz: { addedAt: 1, known: 0, knownDate: null, lastSeen: 0 }, e: { addedAt: 1, known: 0, knownDate: null, lastSeen: 0 } },
        'au55.q03': { a: { addedAt: 1, known: 0, knownDate: null, lastSeen: 0 } },
      },
    });
    expect(visibleMisses(index, doc).map((c) => `${c.question.id}:${c.item.id}`)).toEqual(['au55.q46:e']);
    const after = gradeMiss(doc, 'au55.q46', 'e', 'no', at('2026-11-30'));
    expect(after.misses['gone.q']).toEqual(doc.misses['gone.q']);
    expect(after.misses['au55.q46']?.zz).toEqual(doc.misses['au55.q46']?.zz);
    expect(after.misses['au55.q03']).toEqual(doc.misses['au55.q03']);
  });

  it('addMisses без пунктов возвращает те же пропуски', () => {
    const misses = withMisses().misses;
    expect(addMisses(misses, 'au55.q46', [], 1)).toBe(misses);
  });
});
