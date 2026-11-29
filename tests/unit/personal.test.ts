// Разбор личного слоя на выдуманных данных. Настоящий слой живёт вне репозитория и сюда не попадает.
import { describe, expect, it } from 'vitest';
import { parsePersonal, personalFor, validatePersonal } from '../../src/core/personal';
import { fixtureIndex } from './helpers';

const index = fixtureIndex();

const valid = {
  schemaVersion: 1,
  questions: {
    'au55.q46': {
      level: 'partial',
      have: ['Built a small retrieval demo for a fictional shop, 200 documents'],
      gaps: ['Never ran a reranker in production'],
      gapPhrase: 'I have not run this at scale; here is how I would measure it.',
      stories: ['demo-shop'],
      sourceRu: 'выдуманный пример для теста',
      askRu: ['Какой был объём данных?'],
    },
    'au55.q12': { level: 'none' },
  },
  stories: {
    'demo-shop': { title: 'Demo shop search', situation: 'A fictional shop', task: 'Search', action: 'Built it', result: 'It worked' },
  },
};

describe('личный слой: правильный файл', () => {
  it('разбирается без предупреждений, все поля на месте', () => {
    const r = parsePersonal(JSON.stringify(valid), index);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.warnings).toEqual([]);
    expect(r.layer).toEqual(valid);
  });

  it('stories необязательно; validatePersonal принимает уже разобранный объект', () => {
    const r = validatePersonal({ schemaVersion: 1, questions: { 'au55.q12': { level: 'done' } } }, index);
    expect(r).toEqual({ ok: true, layer: { schemaVersion: 1, questions: { 'au55.q12': { level: 'done' } }, stories: {} }, warnings: [] });
  });

  it('personalFor отдаёт запись вопроса с её историями', () => {
    const r = validatePersonal(valid, index);
    if (!r.ok) throw new Error(r.error);
    const view = personalFor(r.layer, 'au55.q46');
    expect(view?.entry.level).toBe('partial');
    expect(view?.stories).toEqual([{ id: 'demo-shop', ...valid.stories['demo-shop'] }]);
    expect(personalFor(r.layer, 'au55.q03')).toBeNull();
    expect(personalFor(null, 'au55.q46')).toBeNull();
  });
});

describe('личный слой: мусор – понятная ошибка', () => {
  const bad: [string, string | RegExp][] = [
    ['не json', /не разбирается как JSON/],
    ['[]', /ожидался объект/],
    ['"строка"', /ожидался объект/],
    ['null', /ожидался объект/],
    ['{"questions": {}}', /нет поля schemaVersion/],
    ['{"schemaVersion": 2, "questions": {}}', /схемы 2, а приложение понимает схему 1/],
    ['{"schemaVersion": 1}', /questions должно быть объектом/],
    ['{"schemaVersion": 1, "questions": []}', /questions должно быть объектом/],
    ['{"schemaVersion": 1, "questions": {}, "stories": []}', /stories должно быть объектом/],
  ];
  for (const [text, message] of bad) {
    it(`отклоняет ${text}`, () => {
      const r = parsePersonal(text, index);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(message);
    });
  }

  it('поле не того типа – ошибка с указанием места; файл не принимается целиком', () => {
    const r = validatePersonal(
      {
        schemaVersion: 1,
        questions: {
          'au55.q46': { level: 'sometimes', have: 'одна строка', gapPhrase: 42, askRu: ['ok', 1] },
          'au55.q12': 'мусор',
        },
        stories: { s1: { situation: 'без названия' }, s2: 'мусор' },
      },
      index,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.problems).toEqual([
      'stories["s1"].title: нужна непустая строка',
      'stories["s2"]: история должна быть объектом',
      'questions["au55.q46"].level: нужно одно из done, partial, none',
      'questions["au55.q46"].gapPhrase: нужна строка',
      'questions["au55.q46"].have: нужен массив строк',
      'questions["au55.q46"].askRu: нужен массив строк',
      'questions["au55.q12"]: запись должна быть объектом',
    ]);
    expect(r.error.split('\n')[0]).toBe('Файл личного слоя испорчен:');
    expect(r.error).toContain('– questions["au55.q12"]: запись должна быть объектом');
  });
});

describe('личный слой: предупреждения', () => {
  it('неизвестные id вопросов – предупреждение, записи сохраняются', () => {
    const r = validatePersonal({ schemaVersion: 1, questions: { 'au55.q99': { level: 'done' }, 'au55.q12': { level: 'none' } } }, index);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.warnings).toEqual(['Вопросов нет в текущем контенте (1): au55.q99. Эти записи сохранены, но не показываются.']);
    expect(Object.keys(r.layer.questions)).toEqual(['au55.q99', 'au55.q12']);
  });

  it('длинный список неизвестных id сокращается', () => {
    const questions = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`own.unknown-${i}`, { level: 'none' }]));
    const r = validatePersonal({ schemaVersion: 1, questions }, index);
    expect(r.ok && r.warnings[0]).toMatch(/\(12\): .* и ещё 2\./);
  });

  it('ссылка на несуществующую историю и неизвестные поля – предупреждения, лишние поля отброшены', () => {
    const r = validatePersonal(
      {
        schemaVersion: 1,
        questions: { 'au55.q46': { level: 'done', stories: ['nope'], notes: 'x' } },
        stories: { s1: { title: 'T', mood: 'ok' } },
        extra: true,
      },
      index,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.warnings).toEqual([
      'Неизвестное поле extra пропущено.',
      'stories["s1"]: неизвестное поле mood пропущено.',
      'questions["au55.q46"]: неизвестное поле notes пропущено.',
      'questions["au55.q46"].stories: истории "nope" нет в stories.',
    ]);
    expect(r.layer.questions['au55.q46']).toEqual({ level: 'done', stories: ['nope'] });
    expect(r.layer.stories).toEqual({ s1: { title: 'T' } });
    expect(personalFor(r.layer, 'au55.q46')?.stories).toEqual([]);
  });
});
