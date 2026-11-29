// Разбор файла личного слоя (CONTENT-FORMAT, раздел 9). Файл приходит только загрузкой на устройстве владельца.
//   мусор (не JSON, не объект, чужая схема, поле не того типа) – понятная ошибка, файл не принимается;
//   неизвестные id вопросов – предупреждение: записи сохраняются, но не показываются;
//   ссылка на историю, которой нет в stories, – предупреждение;
//   неизвестные поля – предупреждение, в разобранный слой они не попадают.

import type { ContentIndex } from './content';
import type { PersonalLayer, PersonalLevel, PersonalQuestion, Story } from './types';
import { PERSONAL_LEVELS, PERSONAL_SCHEMA_VERSION } from './types';
import { isPlainObject, own } from './util';

export type PersonalParseResult =
  | { ok: true; layer: PersonalLayer; warnings: string[] }
  | { ok: false; error: string; problems: string[] };

const QUESTION_STRINGS = ['gapPhrase', 'sourceRu'] as const;
const QUESTION_LISTS = ['have', 'gaps', 'stories', 'askRu'] as const;
const STORY_STRINGS = ['situation', 'task', 'action', 'result'] as const;
const MAX_LISTED = 10;

/** Разбор текста файла. */
export function parsePersonal(text: string, index: Pick<ContentIndex, 'questionById'>): PersonalParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return fail('Файл не разбирается как JSON', [e instanceof Error ? e.message : String(e)]);
  }
  return validatePersonal(data, index);
}

/** Проверка уже разобранного значения, например слоя, сохранённого в хранилище. */
export function validatePersonal(data: unknown, index: Pick<ContentIndex, 'questionById'>): PersonalParseResult {
  if (!isPlainObject(data)) {
    return fail('Это не личный слой: ожидался объект с полями schemaVersion и questions', []);
  }
  if (data.schemaVersion === undefined) return fail('Это не личный слой: нет поля schemaVersion', []);
  if (data.schemaVersion !== PERSONAL_SCHEMA_VERSION) {
    return fail(
      `Личный слой схемы ${JSON.stringify(data.schemaVersion)}, а приложение понимает схему ${PERSONAL_SCHEMA_VERSION}`,
      [],
    );
  }
  if (!isPlainObject(data.questions)) {
    return fail('Это не личный слой: поле questions должно быть объектом { id вопроса: запись }', []);
  }
  if (data.stories !== undefined && !isPlainObject(data.stories)) {
    return fail('Поле stories должно быть объектом { id истории: история }', []);
  }

  const problems: string[] = [];
  const warnings: string[] = [];

  for (const key of Object.keys(data)) {
    if (!['schemaVersion', 'questions', 'stories'].includes(key)) warnings.push(`Неизвестное поле ${key} пропущено.`);
  }

  const stories: [string, Story][] = [];
  for (const [id, raw] of Object.entries(isPlainObject(data.stories) ? data.stories : {})) {
    const at = `stories[${JSON.stringify(id)}]`;
    if (!isPlainObject(raw)) {
      problems.push(`${at}: история должна быть объектом`);
      continue;
    }
    if (typeof raw.title !== 'string' || !raw.title.trim()) problems.push(`${at}.title: нужна непустая строка`);
    const story: Story = { title: typeof raw.title === 'string' ? raw.title : '' };
    for (const f of STORY_STRINGS) {
      if (raw[f] === undefined) continue;
      if (typeof raw[f] === 'string') story[f] = raw[f] as string;
      else problems.push(`${at}.${f}: нужна строка`);
    }
    for (const key of Object.keys(raw)) {
      if (key !== 'title' && !(STORY_STRINGS as readonly string[]).includes(key)) warnings.push(`${at}: неизвестное поле ${key} пропущено.`);
    }
    stories.push([id, story]);
  }
  const storyIds = new Set(stories.map(([id]) => id));

  const questions: [string, PersonalQuestion][] = [];
  const unknownIds: string[] = [];
  for (const [id, raw] of Object.entries(data.questions)) {
    const at = `questions[${JSON.stringify(id)}]`;
    if (!isPlainObject(raw)) {
      problems.push(`${at}: запись должна быть объектом`);
      continue;
    }
    const entry: PersonalQuestion = {};
    if (raw.level !== undefined) {
      if (PERSONAL_LEVELS.includes(raw.level as PersonalLevel)) entry.level = raw.level as PersonalLevel;
      else problems.push(`${at}.level: нужно одно из ${PERSONAL_LEVELS.join(', ')}`);
    }
    for (const f of QUESTION_STRINGS) {
      if (raw[f] === undefined) continue;
      if (typeof raw[f] === 'string') entry[f] = raw[f] as string;
      else problems.push(`${at}.${f}: нужна строка`);
    }
    for (const f of QUESTION_LISTS) {
      if (raw[f] === undefined) continue;
      const list = raw[f];
      if (Array.isArray(list) && list.every((x) => typeof x === 'string')) entry[f] = list as string[];
      else problems.push(`${at}.${f}: нужен массив строк`);
    }
    for (const key of Object.keys(raw)) {
      if (key !== 'level' && !(QUESTION_STRINGS as readonly string[]).includes(key) && !(QUESTION_LISTS as readonly string[]).includes(key)) {
        warnings.push(`${at}: неизвестное поле ${key} пропущено.`);
      }
    }
    for (const sid of entry.stories ?? []) {
      if (!storyIds.has(sid)) warnings.push(`${at}.stories: истории ${JSON.stringify(sid)} нет в stories.`);
    }
    if (!index.questionById.has(id)) unknownIds.push(id);
    questions.push([id, entry]);
  }

  if (problems.length) return fail('Файл личного слоя испорчен', problems);

  if (unknownIds.length) {
    const shown = unknownIds.slice(0, MAX_LISTED).join(', ') + (unknownIds.length > MAX_LISTED ? ` и ещё ${unknownIds.length - MAX_LISTED}` : '');
    warnings.unshift(`Вопросов нет в текущем контенте (${unknownIds.length}): ${shown}. Эти записи сохранены, но не показываются.`);
  }

  return {
    ok: true,
    layer: { schemaVersion: PERSONAL_SCHEMA_VERSION, questions: Object.fromEntries(questions), stories: Object.fromEntries(stories) },
    warnings,
  };
}

export interface PersonalView {
  entry: PersonalQuestion;
  /** Истории записи, которые есть в stories, в порядке записи. */
  stories: (Story & { id: string })[];
}

/** Личный слой одного вопроса для показа после ответа; нет слоя или записи – null. */
export function personalFor(layer: PersonalLayer | null, questionId: string): PersonalView | null {
  if (!layer) return null;
  const entry = own(layer.questions, questionId);
  if (!entry) return null;
  const stories = (entry.stories ?? []).flatMap((id) => {
    const s = own(layer.stories, id);
    return s ? [{ ...s, id }] : [];
  });
  return { entry, stories };
}

function fail(headline: string, problems: string[]): { ok: false; error: string; problems: string[] } {
  const listed = problems.slice(0, MAX_LISTED);
  const more = problems.length > MAX_LISTED ? [`и ещё ${problems.length - MAX_LISTED}`] : [];
  const error = listed.length ? `${headline}:\n${[...listed, ...more].map((p) => `– ${p}`).join('\n')}` : `${headline}.`;
  return { ok: false, error, problems };
}
