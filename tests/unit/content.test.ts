import { describe, expect, it } from 'vitest';
import { au55Number, buildContentIndex, contentFilesFromGlob, hasSheet, sheetItems } from '../../src/core/content';
import { fixtureFiles, fixtureIndex, question } from './helpers';

const ids = (items: { id: string }[]) => items.map((x) => x.id);

describe('индекс контента на фикстурах', () => {
  const index = fixtureIndex();

  it('пути из import.meta.glob становятся путями относительно content/', () => {
    expect(Object.keys(fixtureFiles).sort()).toEqual([
      'catalog.json',
      'modules/alpha/concepts.json',
      'modules/alpha/questions.json',
      'modules/beta/questions.json',
      'modules/gamma/concepts.json',
      'modules/gamma/questions.json',
      'sources.json',
    ]);
    expect(contentFilesFromGlob({ '../content/catalog.json': 1, '../other/x.json': 2 }, '../content/')).toEqual({ 'catalog.json': 1 });
  });

  it('версия контента из каталога, модули по order, а не по порядку в каталоге', () => {
    expect(index.contentVersion).toBe(3);
    expect(ids(index.modules)).toEqual(['alpha', 'beta', 'gamma']);
    expect(index.problems).toEqual([]);
  });

  it('модуль без concepts.json помечен «пишется», остальные – нет', () => {
    expect(index.moduleById.get('beta')?.writing).toBe(true);
    expect(index.moduleById.get('alpha')?.writing).toBe(false);
    expect(index.moduleById.get('gamma')?.writing).toBe(false);
    expect(index.moduleById.get('beta')?.concepts).toEqual([]);
  });

  it('понятия и вопросы – по id и по модулю, в порядке модулей и файла', () => {
    expect(ids(index.concepts)).toEqual(['alpha.one', 'alpha.two', 'alpha.three', 'alpha.four', 'gamma.first', 'gamma.second']);
    expect(index.conceptById.get('gamma.second')?.module).toBe('gamma');
    expect(ids(index.moduleById.get('alpha')?.concepts ?? [])).toEqual(['alpha.one', 'alpha.two', 'alpha.three', 'alpha.four']);
    expect(ids(index.questions)).toEqual([
      'au55.q46', 'au55.q03', 'own.alpha-sheet',
      'au55.q20', 'own.beta-stub', 'au55.q47',
      'au55.q55', 'au55.q12', 'au55.q09', 'au55.q60',
    ]);
    expect(index.questionById.get('au55.q47')?.module).toBe('beta');
    expect(ids(index.moduleById.get('gamma')?.questions ?? [])).toEqual(['au55.q55', 'au55.q12', 'au55.q09', 'au55.q60']);
    expect(ids(index.sources)).toEqual(['au55', 'own']);
    expect(index.sourceById.get('own')?.author).toBe('tests');
  });

  it('лист ответа есть у draft и verified, у заготовки – нет', () => {
    expect(hasSheet(question(index, 'au55.q46'))).toBe(true);
    expect(hasSheet(question(index, 'au55.q12'))).toBe(true);
    expect(hasSheet(question(index, 'au55.q03'))).toBe(false);
    expect(ids(sheetItems(question(index, 'au55.q46')))).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(sheetItems(question(index, 'au55.q03'))).toEqual([]);
  });

  it('подборка au55: главы в порядке гайда, внутри – по номеру; вопросы без главы – последней группой', () => {
    const chapters = index.collections.au55.map((c) => [c.hub, ids(c.questions)]);
    expect(chapters).toEqual([
      ['sydney', ['au55.q03', 'au55.q09']],
      ['melbourne', ['au55.q12']],
      ['brisbane', ['au55.q20']],
      ['core', ['au55.q46', 'au55.q47', 'au55.q55']],
      [null, ['au55.q60']],
    ]);
  });

  it('«Базовая десятка» – au55.q46–au55.q55 из контента, по номеру', () => {
    expect(ids(index.collections.baseTen)).toEqual(['au55.q46', 'au55.q47', 'au55.q55']);
    expect(au55Number('au55.q09')).toBe(9);
    expect(au55Number('own.alpha-sheet')).toBeNull();
  });

  it('подборка по типу работодателя: порядок типов из формата, пустые пропущены', () => {
    const groups = index.collections.byEmployerType.map((g) => [g.employerType, ids(g.questions)]);
    expect(groups).toEqual([
      ['product', ['au55.q03', 'au55.q12']],
      ['startup', ['au55.q60']],
      ['enterprise', ['own.alpha-sheet', 'au55.q55', 'au55.q09']],
      ['government', ['au55.q20']],
      ['any', ['au55.q46', 'own.beta-stub', 'au55.q47']],
    ]);
  });
});

describe('индекс контента: мусор и повторы', () => {
  const catalog = {
    contentVersion: 1,
    modules: [
      { id: 'one', order: 1, wave: 1 },
      { id: 'one', order: 2, wave: 1 },
      { order: 3 },
    ],
  };

  it('без каталога – понятная ошибка', () => {
    expect(() => buildContentIndex({})).toThrow(/catalog\.json/);
    expect(() => buildContentIndex({ 'catalog.json': { modules: 'нет' } })).toThrow(/catalog\.json/);
  });

  it('повторы id и записи без id пропускаются и попадают в problems', () => {
    const index = buildContentIndex({
      'catalog.json': catalog,
      'modules/one/concepts.json': { module: 'one', concepts: [{ id: 'one.a' }, { id: 'one.a' }, 'мусор'] },
      'modules/one/questions.json': { module: 'one', questions: [{ id: 'own.q' }, { id: 'own.q' }, {}] },
    });
    expect(ids(index.modules)).toEqual(['one']);
    expect(ids(index.concepts)).toEqual(['one.a']);
    expect(ids(index.questions)).toEqual(['own.q']);
    expect(index.problems).toHaveLength(6);
  });

  it('модуль без questions.json – пустой список вопросов, а не ошибка', () => {
    const index = buildContentIndex({ 'catalog.json': { contentVersion: 2, modules: [{ id: 'one', order: 1, wave: 1 }] } });
    expect(index.modules[0]?.questions).toEqual([]);
    expect(index.modules[0]?.writing).toBe(true);
    expect(index.collections).toEqual({ au55: [], baseTen: [], byEmployerType: [] });
  });
});
