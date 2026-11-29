import { describe, expect, it } from 'vitest';
import { conceptStage, mastery, moduleMastery } from '../../src/core/mastery';
import { defaultProgress, gradeConcept, migrate } from '../../src/core/progress';
import { recordAttempt } from '../../src/core/questions';
import type { Form } from '../../src/core/srs';
import { at, fixtureIndex, question, sheetQuestion } from './helpers';

const index = fixtureIndex();
const NOW = at('2026-11-29', 10);
const form = (lvl: number): Form => ({ lvl, due: NOW + 1e9, peak: lvl, correct: lvl, wrong: 0 });
const alpha = index.moduleById.get('alpha');
const beta = index.moduleById.get('beta');
if (!alpha || !beta) throw new Error('нет модулей фикстуры');

describe('статистика модуля', () => {
  it('стадии понятий – по слабейшей форме; неначатые – «новое»; пропавшие id не считаются', () => {
    const doc = migrate({
      schemaVersion: 1,
      concepts: {
        'alpha.one': { fwd: form(10), rev: form(10), lastSeen: 1 },
        'alpha.two': { fwd: form(8), rev: form(7), lastSeen: 1 },
        'alpha.three': { fwd: form(3), rev: form(9), lastSeen: 1 },
        'gone.concept': { fwd: form(10), rev: form(10), lastSeen: 1 },
      },
    });
    const m = moduleMastery(alpha, doc, NOW);
    expect(m.stages).toEqual({ new: 1, learning: 0, working: 1, known: 1, gold: 1 });
    expect(m.concepts).toBe(4);
    expect(conceptStage(doc, 'alpha.four')).toBe('new');
    expect(conceptStage(doc, 'alpha.one')).toBe('gold');
  });

  it('начатое понятие – не ниже «учу», даже если слабейшая форма на нуле', () => {
    // После знакомства оценена только сторона fwd; rev на нуле, и движок (stageOf) сказал бы «новое».
    const known = gradeConcept(defaultProgress(), 'alpha.one', 'fwd', 'yes', NOW).progress;
    expect(conceptStage(known, 'alpha.one')).toBe('learning');
    // Оценка «Не знал» тоже начинает понятие: обе формы на нуле, но оно уже в работе разминки.
    const unknown = gradeConcept(defaultProgress(), 'alpha.two', 'fwd', 'no', NOW).progress;
    expect(conceptStage(unknown, 'alpha.two')).toBe('learning');
    expect(moduleMastery(alpha, unknown, NOW).stages).toMatchObject({ new: 3, learning: 1 });
    // Выше «учу» – по-прежнему по слабейшей форме.
    const doc = migrate({ schemaVersion: 1, concepts: { 'alpha.one': { fwd: form(9), rev: form(4), lastSeen: 1 } } });
    expect(conceptStage(doc, 'alpha.one')).toBe('working');
  });

  it('вопросы: с листом и без, отвечено, к показу, покрытие последней попытки и среднее', () => {
    let doc = defaultProgress();
    doc = recordAttempt(doc, sheetQuestion(index, 'au55.q46'), ['a', 'b', 'c', 'd'], at('2026-11-20')).progress; // 80 %, показ 27.11
    doc = recordAttempt(doc, sheetQuestion(index, 'own.alpha-sheet'), ['a', 'b', 'c', 'd', 'e', 'f'], at('2026-11-28')).progress; // 60 %
    doc = recordAttempt(doc, question(index, 'au55.q03'), [], at('2026-11-29')).progress; // заготовка
    const m = moduleMastery(alpha, doc, NOW);
    expect(m.questions).toEqual({ total: 3, withSheet: 2, stubs: 1, answered: 3, due: 1 });
    expect(m.lastCoverage).toMatchObject({ percent: 60, at: at('2026-11-28') });
    expect(m.lastCoverage?.question.id).toBe('own.alpha-sheet');
    expect(m.avgCoverage).toBe(70);
  });

  it('модуль, который пишется, и пустой прогресс', () => {
    const m = moduleMastery(beta, defaultProgress(), NOW);
    expect(m.writing).toBe(true);
    expect(m.concepts).toBe(0);
    expect(m.stages).toEqual({ new: 0, learning: 0, working: 0, known: 0, gold: 0 });
    expect(m.questions).toEqual({ total: 3, withSheet: 1, stubs: 2, answered: 0, due: 0 });
    expect(m.lastCoverage).toBeNull();
    expect(m.avgCoverage).toBeNull();
  });

  it('все модули – в порядке order', () => {
    expect(mastery(index, defaultProgress(), NOW).map((m) => m.module.id)).toEqual(['alpha', 'beta', 'gamma']);
  });
});
