// Тесты валидатора: настоящий контент проходит, а типовые поломки ловятся.
// Запуск: npm test

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { validateContent } from './validate-content.mjs';

const REAL = join(dirname(fileURLToPath(import.meta.url)), '..', 'content');

const ref = { title: 'A primary source', url: 'https://example.org/paper', accessed: '2026-11-29' };

const concept = () => ({
  id: 'rag.hybrid-search',
  module: 'rag',
  term: 'Hybrid search',
  level: 2,
  what: 'Run a keyword search and a vector search for the same query, then merge the two ranked lists.',
  when: 'Use it when queries mix meaning with exact tokens such as product codes or error strings.',
  cost: 'Two indexes to keep in sync, a fusion step to tune, and more latency than one search.',
  scenario: 'Semantic retrieval finds the right topic but misses the passage with the exact part number.',
  ru: 'Два поиска по одному запросу: по словам и по смыслу, а потом слияние списков. Векторы размывают точные токены, поиск по словам ловит именно их.',
  refs: [ref],
  status: 'draft',
});

const stub = () => ({
  id: 'au55.q46',
  module: 'rag',
  source: { id: 'au55', ref: 'Q46' },
  evidence: 'posting',
  kind: 'design',
  minutes: 35,
  question: 'Design a production RAG system from end to end and say what you measure at each stage.',
  questionRu: 'Спроектируй промышленную RAG-систему целиком и скажи, что измеряешь на каждом этапе.',
  employerType: 'any',
  status: 'stub',
});

const sheet = () => ({
  ...stub(),
  status: 'draft',
  clarify: ['What kind of documents are in the corpus?', 'What does a wrong answer cost?'],
  outline: [1, 2, 3, 4].map((n) => ({ beat: `Step ${n}`, say: 'Say one or two plain sentences about this step.' })),
  mustInclude: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, text: `A checkable point number ${id}` })),
  commonMisses: ['Jumping to a vector database before asking about the documents.'],
  followUps: ['How does it change at ten million documents?', 'What do you cache?'],
  ru: 'Проверяют, умеешь ли ты вести дизайн от требований к метрикам, а не перечислять модные слова. Сыплются на том, что не называют метрику для каждого этапа.',
  concepts: ['rag.hybrid-search'],
  refs: [ref],
});

// Собирает папку content во временном каталоге и возвращает результат проверки.
// data.extra – дополнительные модули: { <id>: { concepts?, questions? } }; их нужно добавить и в каталог.
function check(mutate = () => {}, options = {}) {
  const data = {
    catalog: { contentVersion: 1, modules: [{ id: 'rag', order: 2, wave: 1, title: 'RAG', titleRu: 'RAG', summaryRu: 'От разбора документов до ответа со ссылками.' }] },
    sources: { sources: [{ id: 'au55', title: 'A guide', url: 'https://example.org/guide', accessed: '2026-11-29' }] },
    concepts: { module: 'rag', concepts: [concept()] },
    questions: { module: 'rag', questions: [sheet()] },
    extra: {},
  };
  mutate(data);
  const dir = mkdtempSync(join(tmpdir(), 'ait-content-'));
  const put = (mod, files) => {
    mkdirSync(join(dir, 'modules', mod), { recursive: true });
    if (files.concepts) writeFileSync(join(dir, 'modules', mod, 'concepts.json'), JSON.stringify(files.concepts));
    if (files.questions) writeFileSync(join(dir, 'modules', mod, 'questions.json'), JSON.stringify(files.questions));
  };
  try {
    writeFileSync(join(dir, 'catalog.json'), JSON.stringify(data.catalog));
    writeFileSync(join(dir, 'sources.json'), JSON.stringify(data.sources));
    put('rag', { concepts: data.concepts, questions: data.questions });
    for (const [mod, files] of Object.entries(data.extra)) put(mod, files);
    return validateContent(dir, options);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const hasError = (result, fragment) => result.errors.some((e) => e.includes(fragment));

test('контент репозитория проходит проверку', () => {
  const { errors } = validateContent(REAL);
  assert.deepEqual(errors, []);
});

test('минимальный корректный контент проходит', () => {
  assert.deepEqual(check().errors, []);
});

test('заготовка вопроса проходит без листа ответа', () => {
  const r = check((d) => { d.questions.questions = [stub()]; });
  assert.deepEqual(r.errors, []);
});

test('длинное тире запрещено', () => {
  const r = check((d) => { d.concepts.concepts[0].ru += ' Это \u2014 запрещено.'; });
  assert.ok(hasError(r, 'длинное тире'));
});

test('кириллица в английском поле – ошибка', () => {
  const r = check((d) => { d.concepts.concepts[0].what += ' Это по-русски.'; });
  assert.ok(hasError(r, 'кириллица'));
});

test('русское поле без кириллицы – ошибка', () => {
  const r = check((d) => { d.concepts.concepts[0].ru = 'This explanation is written in English only, which is not what the Russian field is for at all.'; });
  assert.ok(hasError(r, 'нет кириллицы'));
});

test('понятие без ссылок на источники – ошибка', () => {
  const r = check((d) => { d.concepts.concepts[0].refs = []; });
  assert.ok(hasError(r, 'refs'));
});

test('ссылка без https и без даты – ошибки', () => {
  const r = check((d) => { d.concepts.concepts[0].refs = [{ title: 'Source', url: 'http://example.org' }]; });
  assert.ok(hasError(r, 'https://'));
  assert.ok(hasError(r, 'дата обращения'));
});

test('поле личного слоя в общей базе – ошибка', () => {
  const r = check((d) => { d.questions.questions[0].gapPhrase = 'I have not done this in production.'; });
  assert.ok(hasError(r, 'личного слоя'));
});

test('повтор id – ошибка', () => {
  const r = check((d) => { d.concepts.concepts.push(concept()); });
  assert.ok(hasError(r, 'повтор id'));
});

test('id понятия не из своего модуля – ошибка', () => {
  const r = check((d) => { d.concepts.concepts[0].id = 'agents.hybrid-search'; d.questions.questions = [stub()]; });
  assert.ok(hasError(r, 'должен начинаться с rag.'));
});

test('вопрос ссылается на понятие, которого нет в написанном модуле – ошибка', () => {
  const r = check((d) => { d.questions.questions[0].concepts = ['rag.no-such-concept']; });
  assert.ok(hasError(r, 'rag.no-such-concept'));
});

test('ссылка на понятие ещё не написанного модуля – только предупреждение', () => {
  const r = check((d) => { d.concepts = null; });
  assert.deepEqual(r.errors, []);
  assert.ok(r.warnings.some((w) => w.includes('ещё не написано')));
});

test('неизвестный источник вопроса – ошибка', () => {
  const r = check((d) => { d.questions.questions[0].source = { id: 'nope' }; });
  assert.ok(hasError(r, 'нет источника'));
});

test('повтор id пункта чек-листа – ошибка', () => {
  const r = check((d) => { d.questions.questions[0].mustInclude[1].id = 'a'; });
  assert.ok(hasError(r, 'повтор id пункта'));
});

test('неизвестное поле – ошибка', () => {
  const r = check((d) => { d.concepts.concepts[0].sayIt = 'A typo in a field name.'; });
  assert.ok(hasError(r, 'неизвестное поле'));
});

test('verified без отметки о проверке – ошибка', () => {
  const r = check((d) => { d.concepts.concepts[0].status = 'verified'; });
  assert.ok(hasError(r, 'нужна отметка'));
});

test('восстановленный вопрос без оговорки – ошибка', () => {
  const r = check((d) => { d.questions.questions = [{ ...stub(), reconstructed: true }]; });
  assert.ok(hasError(r, 'оговорка'));
});

test('термин в ситуации – предупреждение', () => {
  const r = check((d) => { d.concepts.concepts[0].scenario = 'You are asked whether hybrid search would help find exact part numbers here.'; });
  assert.ok(r.warnings.some((w) => w.includes('назван сам термин')));
});

test('фрагмент кода в листе проходит, кириллица в коде – ошибка', () => {
  const ok = check((d) => { d.questions.questions[0].code = [{ title: 'A short sketch', lang: 'python', code: 'def handler(x):\n    return x' }]; });
  assert.deepEqual(ok.errors, []);
  const bad = check((d) => { d.questions.questions[0].code = [{ title: 'A short sketch', lang: 'python', code: '# комментарий' }]; });
  assert.ok(hasError(bad, 'кириллица в коде'));
});

test('код длиннее 60 строк и неизвестный язык – ошибки', () => {
  const r = check((d) => { d.questions.questions[0].code = [{ title: 'Too long', lang: 'cobol', code: Array(61).fill('x = 1').join('\n') }]; });
  assert.ok(hasError(r, 'больше 60 строк'));
  assert.ok(hasError(r, 'не из списка'));
});

test('в режиме одного модуля недописанное понятие чужого модуля – предупреждение, без режима – ошибка', () => {
  const setup = (d) => {
    d.catalog.modules.push({ id: 'evals', order: 4, wave: 1, title: 'Evaluation', titleRu: 'Оценка качества', summaryRu: 'Наборы, метрики, судьи, гейт в CI.' });
    d.extra.evals = { concepts: { module: 'evals', concepts: [] }, questions: { module: 'evals', questions: [] } };
    d.questions.questions[0].concepts = ['rag.hybrid-search', 'evals.recall-at-k'];
  };
  assert.ok(hasError(check(setup), 'evals.recall-at-k'));
  const focused = check(setup, { focus: 'rag' });
  assert.ok(!hasError(focused, 'evals.recall-at-k'));
  assert.ok(focused.warnings.some((w) => w.includes('evals.recall-at-k')));
});

test('в режиме одного модуля своё отсутствующее понятие – всё равно ошибка', () => {
  const r = check((d) => { d.questions.questions[0].concepts = ['rag.no-such-concept']; }, { focus: 'rag' });
  assert.ok(hasError(r, 'rag.no-such-concept'));
});
