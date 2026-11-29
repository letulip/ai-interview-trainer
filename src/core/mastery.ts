// Статистика модуля для «Карты» и «Данных»: стадии понятий и состояние вопросов.
// Считается только по текущему контенту модуля.

import { hasSheet } from './content';
import type { ContentIndex, ModuleEntry } from './content';
import { localDate } from './dates';
import { cardOf, isStarted } from './progress';
import type { ProgressDoc } from './progress';
import { questionState } from './questions';
import type { QuestionState } from './questions';
import { STAGES, stageOf } from './srs';
import type { Stage } from './srs';
import type { Question } from './types';

/**
 * Стадия понятия для экранов: по слабейшей форме (srs.stageOf), неначатое – new.
 * Начатое понятие – не ниже learning («учу»): после знакомства оценена только сторона fwd, а rev впервые
 * появляется в разминке, и по слабейшей форме только что выученное понятие выглядело бы «новым».
 * Правило движка stageOf не меняется – поправка только здесь.
 */
export function conceptStage(doc: ProgressDoc, conceptId: string): Stage {
  if (!isStarted(doc, conceptId)) return 'new';
  const stage = stageOf(cardOf(doc, conceptId));
  return stage === 'new' ? 'learning' : stage;
}

export interface ModuleMastery {
  module: ModuleEntry;
  /** Модуль ещё пишется (нет concepts.json). */
  writing: boolean;
  /** Полоса стадий: сколько понятий на каждой стадии. */
  stages: Record<Stage, number>;
  concepts: number;
  questions: {
    total: number;
    withSheet: number;
    stubs: number;
    /** Хотя бы одна попытка, включая попытки заготовки. */
    answered: number;
    /** Вопросы с листом, которым пора на показ. */
    due: number;
  };
  /** Покрытие последней оценённой попытки в модуле (по текущему листу) или null. */
  lastCoverage: { question: Question; percent: number; at: number } | null;
  /** Среднее покрытие последних попыток по оценённым вопросам модуля, %, или null. */
  avgCoverage: number | null;
}

export function moduleMastery(mod: ModuleEntry, doc: ProgressDoc, now: number): ModuleMastery {
  const today = localDate(now);
  const stages = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>;
  for (const c of mod.concepts) stages[conceptStage(doc, c.id)] += 1;

  let withSheet = 0;
  let answered = 0;
  let due = 0;
  let last: ModuleMastery['lastCoverage'] = null;
  const percents: number[] = [];
  for (const q of mod.questions) {
    const s: QuestionState = questionState(q, doc, today);
    if (hasSheet(q)) withSheet += 1;
    if (s.attempts > 0) answered += 1;
    if (s.isDue) due += 1;
    if (s.coverage && s.lastAt !== null) {
      percents.push(s.coverage.percent);
      if (!last || s.lastAt > last.at) last = { question: q, percent: s.coverage.percent, at: s.lastAt };
    }
  }

  return {
    module: mod,
    writing: mod.writing,
    stages,
    concepts: mod.concepts.length,
    questions: { total: mod.questions.length, withSheet, stubs: mod.questions.length - withSheet, answered, due },
    lastCoverage: last,
    avgCoverage: percents.length ? Math.round(percents.reduce((a, b) => a + b, 0) / percents.length) : null,
  };
}

/** Статистика всех модулей в порядке order. */
export function mastery(index: ContentIndex, doc: ProgressDoc, now: number): ModuleMastery[] {
  return index.modules.map((m) => moduleMastery(m, doc, now));
}
