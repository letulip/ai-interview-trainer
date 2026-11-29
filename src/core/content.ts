// Индекс контента: из сырых JSON (catalog.json, sources.json, modules/<модуль>/*.json) – модули по order,
// понятия и вопросы по id и по модулю, подборки. Формат не проверяется: это делает npm run validate.
// Индекс лишь пропускает явный мусор (не объект, нет id, повтор id) и записывает это в problems.

import type {
  CatalogModule,
  ChecklistItem,
  Concept,
  EmployerType,
  Hub,
  Question,
  SheetQuestion,
  Source,
} from './types';
import { EMPLOYER_TYPES, HUBS } from './types';
import { isPlainObject } from './util';

export interface ModuleEntry extends CatalogModule {
  /** Нет concepts.json – модуль ещё пишется: в интерфейсе пометка «пишется». */
  writing: boolean;
  /** Понятия в порядке файла. */
  concepts: Concept[];
  /** Вопросы в порядке файла. */
  questions: Question[];
}

/** Глава гайда au55. hub null – вопросы au55 без главы (по формату hub необязателен); такая группа идёт последней. */
export interface HubChapter {
  hub: Hub | null;
  questions: Question[];
}

export interface EmployerGroup {
  employerType: EmployerType;
  questions: Question[];
}

export interface Collections {
  /** «55 вопросов по Австралии»: вопросы источника au55 по главам в порядке HUBS, внутри – по номеру. */
  au55: HubChapter[];
  /** «Базовая десятка»: au55.q46–au55.q55, которые есть в контенте, по номеру. */
  baseTen: Question[];
  /** По типу работодателя в порядке EMPLOYER_TYPES; пустые группы пропущены. Внутри – общий порядок вопросов. */
  byEmployerType: EmployerGroup[];
}

export interface ContentIndex {
  contentVersion: number;
  /** По order. */
  modules: ModuleEntry[];
  moduleById: ReadonlyMap<string, ModuleEntry>;
  /** Все понятия: модули по order, внутри – порядок файла. */
  concepts: Concept[];
  conceptById: ReadonlyMap<string, Concept>;
  /** Все вопросы: модули по order, внутри – порядок файла. */
  questions: Question[];
  questionById: ReadonlyMap<string, Question>;
  sources: Source[];
  sourceById: ReadonlyMap<string, Source>;
  collections: Collections;
  /** Что индекс пропустил при сборке. Пусто, если контент прошёл валидатор. */
  problems: string[];
}

/** У вопроса есть лист ответа (статус draft или verified). Заготовка (stub) листа не имеет, даже если поля там лежат. */
export function hasSheet(q: Question): q is SheetQuestion {
  return q.status !== 'stub' && Array.isArray((q as SheetQuestion).mustInclude);
}

/** Пункты чек-листа текущего листа; у заготовки – пусто. */
export function sheetItems(q: Question): ChecklistItem[] {
  return hasSheet(q) ? q.mustInclude : [];
}

/** Номер вопроса гайда au55 по его id (au55.q09 -> 9) или null. */
export function au55Number(questionId: string): number | null {
  const m = /^au55\.q(\d+)$/.exec(questionId);
  return m ? Number(m[1]) : null;
}

export const BASE_TEN_FROM = 46;
export const BASE_TEN_TO = 55;

/**
 * Ключи результата import.meta.glob -> пути относительно папки контента.
 * contentFilesFromGlob({ '../content/catalog.json': x }, '../content/') -> { 'catalog.json': x }.
 */
export function contentFilesFromGlob(glob: Record<string, unknown>, prefix: string): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(glob)
      .filter(([path]) => path.startsWith(prefix))
      .map(([path, data]) => [path.slice(prefix.length), data]),
  );
}

/**
 * Строит индекс. files – пути относительно content/: 'catalog.json', 'sources.json',
 * 'modules/<модуль>/concepts.json', 'modules/<модуль>/questions.json'. Без каталога – ошибка.
 */
export function buildContentIndex(files: Record<string, unknown>): ContentIndex {
  const catalog = files['catalog.json'];
  if (!isPlainObject(catalog) || !Array.isArray(catalog.modules)) {
    throw new Error('Контент: нет catalog.json или в нём нет списка modules.');
  }
  const problems: string[] = [];

  const catalogModules: CatalogModule[] = [];
  for (const m of catalog.modules as unknown[]) {
    if (!isPlainObject(m) || typeof m.id !== 'string' || typeof m.order !== 'number') {
      problems.push(`catalog.json: модуль без id или order пропущен: ${JSON.stringify(m)}`);
      continue;
    }
    if (catalogModules.some((x) => x.id === m.id)) {
      problems.push(`catalog.json: повтор модуля ${m.id}`);
      continue;
    }
    catalogModules.push(m as unknown as CatalogModule);
  }
  // Сортировка устойчивая: при равном order остаётся порядок каталога.
  catalogModules.sort((a, b) => a.order - b.order);

  const conceptById = new Map<string, Concept>();
  const questionById = new Map<string, Question>();
  const modules: ModuleEntry[] = [];

  for (const m of catalogModules) {
    const conceptsPath = `modules/${m.id}/concepts.json`;
    const questionsPath = `modules/${m.id}/questions.json`;
    const conceptsFile = files[conceptsPath];
    const concepts: Concept[] = [];
    for (const c of itemsOf(conceptsFile, 'concepts', conceptsPath, problems)) {
      if (!isPlainObject(c) || typeof c.id !== 'string') {
        problems.push(`${conceptsPath}: понятие без id пропущено`);
      } else if (conceptById.has(c.id)) {
        problems.push(`${conceptsPath}: повтор id понятия ${c.id}`);
      } else {
        const concept = c as unknown as Concept;
        conceptById.set(c.id, concept);
        concepts.push(concept);
      }
    }
    const questions: Question[] = [];
    for (const q of itemsOf(files[questionsPath], 'questions', questionsPath, problems)) {
      if (!isPlainObject(q) || typeof q.id !== 'string') {
        problems.push(`${questionsPath}: вопрос без id пропущен`);
      } else if (questionById.has(q.id)) {
        problems.push(`${questionsPath}: повтор id вопроса ${q.id}`);
      } else {
        const question = q as unknown as Question;
        questionById.set(q.id, question);
        questions.push(question);
      }
    }
    modules.push({ ...m, writing: conceptsFile === undefined, concepts, questions });
  }

  const sources: Source[] = [];
  const sourceById = new Map<string, Source>();
  const sourcesFile = files['sources.json'];
  for (const s of itemsOf(sourcesFile, 'sources', 'sources.json', problems)) {
    if (isPlainObject(s) && typeof s.id === 'string' && !sourceById.has(s.id)) {
      sources.push(s as unknown as Source);
      sourceById.set(s.id, s as unknown as Source);
    }
  }

  const allQuestions = modules.flatMap((m) => m.questions);
  return {
    contentVersion: typeof catalog.contentVersion === 'number' ? catalog.contentVersion : 0,
    modules,
    moduleById: new Map(modules.map((m) => [m.id, m])),
    concepts: modules.flatMap((m) => m.concepts),
    conceptById,
    questions: allQuestions,
    questionById,
    sources,
    sourceById,
    collections: buildCollections(allQuestions),
    problems,
  };
}

function itemsOf(file: unknown, key: string, path: string, problems: string[]): unknown[] {
  if (file === undefined) return [];
  if (!isPlainObject(file) || !Array.isArray(file[key])) {
    problems.push(`${path}: нет списка ${key}`);
    return [];
  }
  return file[key] as unknown[];
}

function buildCollections(questions: Question[]): Collections {
  const au55 = questions
    .map((q, i) => ({ q, i, n: au55Number(q.id) }))
    .filter(({ q }) => q.source?.id === 'au55')
    .sort((a, b) => (a.n ?? Infinity) - (b.n ?? Infinity) || a.i - b.i)
    .map(({ q }) => q);

  const chapters: HubChapter[] = [];
  for (const hub of HUBS) {
    const inHub = au55.filter((q) => q.hub === hub);
    if (inHub.length) chapters.push({ hub, questions: inHub });
  }
  const noHub = au55.filter((q) => !q.hub || !(HUBS as readonly string[]).includes(q.hub));
  if (noHub.length) chapters.push({ hub: null, questions: noHub });

  const baseTen = au55.filter((q) => {
    const n = au55Number(q.id);
    return n !== null && n >= BASE_TEN_FROM && n <= BASE_TEN_TO;
  });

  const byEmployerType: EmployerGroup[] = [];
  for (const employerType of EMPLOYER_TYPES) {
    const group = questions.filter((q) => q.employerType === employerType);
    if (group.length) byEmployerType.push({ employerType, questions: group });
  }

  return { au55: chapters, baseTen, byEmployerType };
}
