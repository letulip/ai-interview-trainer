#!/usr/bin/env node
// Проверка общей базы в content/. Без зависимостей.
// Запуск: npm run validate            – проверить content/ этого репозитория
//         node scripts/validate-content.mjs --module agents  – только ошибки одного модуля; понятия других
//                                       модулей, которых ещё нет, – предупреждения (пока соседние модули пишутся)
//         node scripts/validate-content.mjs <папка>  – проверить другую папку (так делают тесты)
// Формат данных описан в docs/CONTENT-FORMAT.md. Меняешь формат – меняй и документ, и эту проверку.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EVIDENCE = ['reported', 'vendor', 'posting', 'practice', 'own'];
export const KINDS = ['concept', 'design', 'coding', 'case', 'behavioural'];
export const EMPLOYER_TYPES = ['product', 'startup', 'enterprise', 'government', 'any'];
export const HUBS = ['sydney', 'melbourne', 'brisbane', 'perth', 'adelaide', 'canberra', 'core'];
export const MINUTES = [5, 10, 20, 35];
export const CODE_LANGS = ['python', 'typescript', 'javascript', 'bash', 'json', 'yaml', 'sql'];
export const QUESTION_STATUS = ['stub', 'draft', 'verified'];
export const CONCEPT_STATUS = ['draft', 'verified'];

// Поля личного слоя. В общей базе их быть не может: она публичная.
const PERSONAL_FIELDS = ['have', 'gaps', 'gapPhrase', 'stories'];

const MODULE_ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const SOURCE_ID = /^[a-z][a-z0-9]*$/;
const DOTTED_ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*\.[a-z0-9]+(-[a-z0-9]+)*$/;
const ITEM_ID = /^[a-z][a-z0-9]*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CYRILLIC = /[Ѐ-ӿ]/;
const EM_DASH = /\u2014/;

const QUESTION_BASE_KEYS = [
  'id', 'module', 'source', 'evidence', 'kind', 'minutes', 'question', 'questionRu', 'employerType',
  'employer', 'role', 'year', 'hub', 'reconstructed', 'noteRu', 'status',
];
const QUESTION_SHEET_KEYS = ['clarify', 'outline', 'mustInclude', 'commonMisses', 'followUps', 'code', 'ru', 'concepts', 'refs', 'verified'];
const CONCEPT_KEYS = [
  'id', 'module', 'term', 'termRu', 'level', 'what', 'when', 'cost', 'scenario', 'example', 'ru', 'related', 'refs', 'status', 'verified',
];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const moduleOf = (dottedId) => dottedId.slice(0, dottedId.indexOf('.'));

export function validateContent(dir, { focus } = {}) {
  const errors = [];
  const warnings = [];
  const stats = { modules: {} };
  const err = (where, msg) => errors.push(`${where}: ${msg}`);
  const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

  const readJson = (rel) => {
    const file = join(dir, rel);
    if (!existsSync(file)) return undefined;
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch (e) {
      err(rel, `не разбирается как JSON: ${e.message}`);
      return null;
    }
  };

  // Сквозные проверки по всем строкам и ключам файла: длинное тире и поля личного слоя.
  const scan = (value, where) => {
    if (typeof value === 'string') {
      if (EM_DASH.test(value)) err(where, 'длинное тире запрещено, нужно короткое «–»');
    } else if (Array.isArray(value)) {
      value.forEach((v, i) => scan(v, `${where}[${i}]`));
    } else if (isObject(value)) {
      for (const [k, v] of Object.entries(value)) {
        if (PERSONAL_FIELDS.includes(k)) err(`${where}.${k}`, 'поле личного слоя в общей базе запрещено');
        scan(v, `${where}.${k}`);
      }
    }
  };

  const str = (v, where, { min = 1, max = Infinity } = {}) => {
    if (typeof v !== 'string' || !v.trim()) {
      err(where, 'нужна непустая строка');
      return false;
    }
    if (v !== v.trim()) err(where, 'пробелы по краям');
    if (v.length < min) err(where, `короче ${min} знаков (${v.length})`);
    if (v.length > max) err(where, `длиннее ${max} знаков (${v.length})`);
    return true;
  };
  const en = (v, where, limits) => {
    if (str(v, where, limits) && CYRILLIC.test(v)) err(where, 'в английском поле кириллица');
  };
  const ru = (v, where, limits) => {
    if (str(v, where, limits) && !CYRILLIC.test(v)) err(where, 'в русском поле нет кириллицы');
  };
  const oneOf = (v, list, where) => {
    if (!list.includes(v)) err(where, `значение ${JSON.stringify(v)} не из списка: ${list.join(', ')}`);
  };
  const list = (v, where, { min = 0, max = Infinity } = {}) => {
    if (!Array.isArray(v)) {
      err(where, 'нужен массив');
      return [];
    }
    if (v.length < min) err(where, `элементов меньше ${min} (${v.length})`);
    if (v.length > max) err(where, `элементов больше ${max} (${v.length})`);
    return v;
  };
  const knownKeys = (obj, allowed, where) => {
    for (const k of Object.keys(obj)) if (!allowed.includes(k)) err(`${where}.${k}`, 'неизвестное поле');
  };
  const refs = (v, where) => {
    list(v, where, { min: 1 }).forEach((r, i) => {
      const at = `${where}[${i}]`;
      if (!isObject(r)) return err(at, 'нужен объект { title, url, accessed }');
      knownKeys(r, ['title', 'url', 'accessed', 'note'], at);
      str(r.title, `${at}.title`, { min: 3, max: 300 });
      if (typeof r.url !== 'string' || !/^https:\/\/\S+$/.test(r.url)) err(`${at}.url`, 'нужен адрес, начинающийся с https://');
      if (typeof r.accessed !== 'string' || !DATE.test(r.accessed)) err(`${at}.accessed`, 'нужна дата обращения ГГГГ-ММ-ДД');
      if (r.note !== undefined) str(r.note, `${at}.note`, { min: 3, max: 300 });
    });
  };
  const verifiedMark = (item, where) => {
    if (item.status === 'verified') {
      if (!isObject(item.verified)) return err(`${where}.verified`, 'у статуса verified нужна отметка { date, by }');
      if (typeof item.verified.date !== 'string' || !DATE.test(item.verified.date)) err(`${where}.verified.date`, 'нужна дата ГГГГ-ММ-ДД');
      str(item.verified.by, `${where}.verified.by`);
    } else if (item.verified !== undefined) {
      err(`${where}.verified`, 'отметка о проверке есть, а статус не verified');
    }
  };

  // --- catalog.json ---
  const catalog = readJson('catalog.json');
  if (catalog === undefined) err('catalog.json', 'файла нет');
  const moduleIds = [];
  if (isObject(catalog)) {
    scan(catalog, 'catalog.json');
    if (!Number.isInteger(catalog.contentVersion) || catalog.contentVersion < 1) err('catalog.json.contentVersion', 'нужно целое число от 1');
    const orders = new Set();
    list(catalog.modules, 'catalog.json.modules', { min: 1 }).forEach((m, i) => {
      const at = `catalog.json.modules[${i}]`;
      if (!isObject(m)) return err(at, 'нужен объект');
      knownKeys(m, ['id', 'order', 'wave', 'title', 'titleRu', 'summaryRu'], at);
      if (typeof m.id !== 'string' || !MODULE_ID.test(m.id)) return err(`${at}.id`, 'id модуля: строчные латинские буквы, цифры, дефис');
      if (moduleIds.includes(m.id)) err(`${at}.id`, `повтор id модуля ${m.id}`);
      moduleIds.push(m.id);
      if (!Number.isInteger(m.order) || orders.has(m.order)) err(`${at}.order`, 'нужен уникальный целый порядок');
      orders.add(m.order);
      if (!Number.isInteger(m.wave) || m.wave < 1) err(`${at}.wave`, 'нужен номер волны от 1');
      en(m.title, `${at}.title`, { max: 80 });
      str(m.titleRu, `${at}.titleRu`, { max: 80 }); // название может быть аббревиатурой: «RAG»
      ru(m.summaryRu, `${at}.summaryRu`, { min: 20, max: 300 });
    });
  }

  // --- sources.json ---
  const sources = readJson('sources.json');
  if (sources === undefined) err('sources.json', 'файла нет');
  const sourceIds = [];
  if (isObject(sources)) {
    scan(sources, 'sources.json');
    list(sources.sources, 'sources.json.sources', { min: 1 }).forEach((s, i) => {
      const at = `sources.json.sources[${i}]`;
      if (!isObject(s)) return err(at, 'нужен объект');
      knownKeys(s, ['id', 'title', 'author', 'url', 'accessed', 'noteRu'], at);
      if (typeof s.id !== 'string' || !SOURCE_ID.test(s.id)) return err(`${at}.id`, 'id источника: строчные латинские буквы и цифры');
      if (sourceIds.includes(s.id)) err(`${at}.id`, `повтор id источника ${s.id}`);
      sourceIds.push(s.id);
      str(s.title, `${at}.title`, { max: 200 });
      if (s.url !== undefined && (typeof s.url !== 'string' || !/^https:\/\/\S+$/.test(s.url))) err(`${at}.url`, 'нужен адрес, начинающийся с https://');
      if (s.url !== undefined && (typeof s.accessed !== 'string' || !DATE.test(s.accessed))) err(`${at}.accessed`, 'нужна дата обращения ГГГГ-ММ-ДД');
      if (s.noteRu !== undefined) ru(s.noteRu, `${at}.noteRu`, { max: 500 });
    });
  }

  // --- модули: сначала читаем всё, потом проверяем перекрёстные ссылки ---
  const modulesDir = join(dir, 'modules');
  if (existsSync(modulesDir)) {
    for (const name of readdirSync(modulesDir)) {
      if (name.startsWith('.')) continue;
      if (statSync(join(modulesDir, name)).isDirectory() && !moduleIds.includes(name)) err(`modules/${name}`, 'папка модуля, которого нет в catalog.json');
    }
  }

  const conceptFiles = {}; // модуль -> массив понятий или undefined, если файла нет
  const questionFiles = {};
  for (const id of moduleIds) {
    const c = readJson(`modules/${id}/concepts.json`);
    if (isObject(c)) {
      scan(c, `modules/${id}/concepts.json`);
      if (c.module !== id) err(`modules/${id}/concepts.json.module`, `должно быть ${JSON.stringify(id)}`);
      conceptFiles[id] = list(c.concepts, `modules/${id}/concepts.json.concepts`);
    } else if (c !== undefined && c !== null) {
      err(`modules/${id}/concepts.json`, 'нужен объект { module, concepts }');
    }
    const q = readJson(`modules/${id}/questions.json`);
    if (q === undefined) err(`modules/${id}/questions.json`, 'файла нет');
    if (isObject(q)) {
      scan(q, `modules/${id}/questions.json`);
      if (q.module !== id) err(`modules/${id}/questions.json.module`, `должно быть ${JSON.stringify(id)}`);
      questionFiles[id] = list(q.questions, `modules/${id}/questions.json.questions`);
    } else if (q !== undefined && q !== null) {
      err(`modules/${id}/questions.json`, 'нужен объект { module, questions }');
    }
  }

  const conceptIds = new Set();
  for (const [mod, items] of Object.entries(conceptFiles)) {
    for (const c of items) if (isObject(c) && typeof c.id === 'string') conceptIds.add(c.id);
    void mod;
  }

  // Ссылка на понятие: ошибка, если модуль неизвестен или его файл понятий есть, а понятия в нём нет.
  // Если модуль ещё не написан (файла понятий нет) – только предупреждение.
  // В режиме одного модуля (focus) чужие модули могут быть недописаны: их понятия – тоже предупреждение.
  const conceptLink = (id, where) => {
    if (typeof id !== 'string' || !DOTTED_ID.test(id)) return err(where, `не похоже на id понятия: ${JSON.stringify(id)}`);
    const mod = moduleOf(id);
    if (!moduleIds.includes(mod)) return err(where, `понятие ${id}: нет модуля ${mod}`);
    if (conceptIds.has(id)) return;
    if (!conceptFiles[mod]) return warn(where, `понятие ${id} ещё не написано (модуль ${mod} без concepts.json)`);
    if (focus && mod !== focus) return warn(where, `понятия ${id} пока нет в modules/${mod}/concepts.json`);
    err(where, `понятия ${id} нет в modules/${mod}/concepts.json`);
  };

  // --- понятия ---
  const seenConcepts = new Set();
  for (const [mod, items] of Object.entries(conceptFiles)) {
    stats.modules[mod] = { concepts: 0, conceptsVerified: 0, questions: {} };
    items.forEach((c, i) => {
      const at = `modules/${mod}/concepts.json[${i}]${isObject(c) && c.id ? ` (${c.id})` : ''}`;
      if (!isObject(c)) return err(at, 'нужен объект');
      knownKeys(c, CONCEPT_KEYS, at);
      if (typeof c.id !== 'string' || !DOTTED_ID.test(c.id)) err(`${at}.id`, 'id понятия: <модуль>.<слаг>');
      else {
        if (moduleOf(c.id) !== mod) err(`${at}.id`, `id должен начинаться с ${mod}.`);
        if (seenConcepts.has(c.id)) err(`${at}.id`, `повтор id ${c.id}`);
        seenConcepts.add(c.id);
      }
      if (c.module !== mod) err(`${at}.module`, `должно быть ${JSON.stringify(mod)}`);
      en(c.term, `${at}.term`, { min: 2, max: 80 });
      if (c.termRu !== undefined) ru(c.termRu, `${at}.termRu`, { max: 80 });
      oneOf(c.level, [1, 2, 3], `${at}.level`);
      for (const f of ['what', 'when', 'cost', 'scenario']) en(c[f], `${at}.${f}`, { min: 40, max: 320 });
      if (c.example !== undefined) en(c.example, `${at}.example`, { max: 320 });
      ru(c.ru, `${at}.ru`, { min: 80, max: 700 });
      if (c.related !== undefined) list(c.related, `${at}.related`).forEach((r, j) => conceptLink(r, `${at}.related[${j}]`));
      refs(c.refs, `${at}.refs`);
      oneOf(c.status, CONCEPT_STATUS, `${at}.status`);
      verifiedMark(c, at);
      // Ситуация не должна подсказывать название: иначе обратная сторона проверки ничего не проверяет.
      if (typeof c.term === 'string' && typeof c.scenario === 'string') {
        const bare = c.term.replace(/\s*\(.*?\)\s*/g, ' ').trim().toLowerCase();
        if (bare.length >= 4 && c.scenario.toLowerCase().includes(bare)) warn(`${at}.scenario`, `в ситуации назван сам термин «${bare}»`);
      }
      stats.modules[mod].concepts += 1;
      if (c.status === 'verified') stats.modules[mod].conceptsVerified += 1;
    });
  }

  // --- вопросы ---
  const seenQuestions = new Set();
  for (const [mod, items] of Object.entries(questionFiles)) {
    stats.modules[mod] ??= { concepts: 0, conceptsVerified: 0, questions: {} };
    if (!items.length) warn(`modules/${mod}/questions.json`, 'в модуле нет вопросов');
    items.forEach((q, i) => {
      const at = `modules/${mod}/questions.json[${i}]${isObject(q) && q.id ? ` (${q.id})` : ''}`;
      if (!isObject(q)) return err(at, 'нужен объект');
      knownKeys(q, [...QUESTION_BASE_KEYS, ...QUESTION_SHEET_KEYS], at);
      if (q.module !== mod) err(`${at}.module`, `должно быть ${JSON.stringify(mod)}`);
      const sourceId = isObject(q.source) ? q.source.id : undefined;
      if (!isObject(q.source)) err(`${at}.source`, 'нужен объект { id, ref }');
      else {
        knownKeys(q.source, ['id', 'ref'], `${at}.source`);
        if (!sourceIds.includes(sourceId)) err(`${at}.source.id`, `нет источника ${JSON.stringify(sourceId)} в sources.json`);
        if (q.source.ref !== undefined) str(q.source.ref, `${at}.source.ref`, { max: 40 });
      }
      if (typeof q.id !== 'string' || !DOTTED_ID.test(q.id)) err(`${at}.id`, 'id вопроса: <источник>.<слаг>');
      else {
        if (sourceId && moduleOf(q.id) !== sourceId) err(`${at}.id`, `id должен начинаться с ${sourceId}.`);
        if (seenQuestions.has(q.id)) err(`${at}.id`, `повтор id ${q.id}`);
        seenQuestions.add(q.id);
      }
      oneOf(q.evidence, EVIDENCE, `${at}.evidence`);
      oneOf(q.kind, KINDS, `${at}.kind`);
      oneOf(q.minutes, MINUTES, `${at}.minutes`);
      oneOf(q.employerType, EMPLOYER_TYPES, `${at}.employerType`);
      oneOf(q.status, QUESTION_STATUS, `${at}.status`);
      if (q.hub !== undefined) oneOf(q.hub, HUBS, `${at}.hub`);
      en(q.question, `${at}.question`, { min: 20, max: 600 });
      ru(q.questionRu, `${at}.questionRu`, { min: 10, max: 700 });
      if (q.employer !== undefined) en(q.employer, `${at}.employer`, { max: 120 });
      if (q.role !== undefined) en(q.role, `${at}.role`, { max: 120 });
      if (q.year !== undefined && (!Number.isInteger(q.year) || q.year < 2015 || q.year > 2100)) err(`${at}.year`, 'нужен год числом');
      if (q.reconstructed !== undefined && typeof q.reconstructed !== 'boolean') err(`${at}.reconstructed`, 'нужно true или false');
      if (q.noteRu !== undefined) ru(q.noteRu, `${at}.noteRu`, { max: 600 });
      if (q.reconstructed === true && q.noteRu === undefined) err(`${at}.noteRu`, 'у восстановленного вопроса нужна оговорка о происхождении');

      if (q.status === 'stub') {
        for (const k of QUESTION_SHEET_KEYS) if (q[k] !== undefined) warn(`${at}.${k}`, 'поле листа ответа у заготовки: забыли сменить статус?');
      } else {
        list(q.clarify, `${at}.clarify`, { min: 2, max: 5 }).forEach((s, j) => en(s, `${at}.clarify[${j}]`, { min: 10, max: 300 }));
        list(q.outline, `${at}.outline`, { min: 4, max: 10 }).forEach((b, j) => {
          const bt = `${at}.outline[${j}]`;
          if (!isObject(b)) return err(bt, 'нужен объект { beat, say }');
          knownKeys(b, ['beat', 'say'], bt);
          en(b.beat, `${bt}.beat`, { min: 2, max: 80 });
          en(b.say, `${bt}.say`, { min: 20, max: 700 });
        });
        const itemIds = new Set();
        list(q.mustInclude, `${at}.mustInclude`, { min: 5, max: 10 }).forEach((m, j) => {
          const mt = `${at}.mustInclude[${j}]`;
          if (!isObject(m)) return err(mt, 'нужен объект { id, text }');
          knownKeys(m, ['id', 'text'], mt);
          if (typeof m.id !== 'string' || !ITEM_ID.test(m.id)) err(`${mt}.id`, 'id пункта: строчные латинские буквы и цифры');
          else if (itemIds.has(m.id)) err(`${mt}.id`, `повтор id пункта ${m.id}`);
          itemIds.add(m.id);
          en(m.text, `${mt}.text`, { min: 10, max: 240 });
        });
        list(q.commonMisses, `${at}.commonMisses`, { min: 1, max: 4 }).forEach((s, j) => en(s, `${at}.commonMisses[${j}]`, { min: 10, max: 300 }));
        list(q.followUps, `${at}.followUps`, { min: 2, max: 5 }).forEach((s, j) => en(s, `${at}.followUps[${j}]`, { min: 10, max: 300 }));
        if (q.code !== undefined) {
          list(q.code, `${at}.code`, { min: 1, max: 2 }).forEach((s, j) => {
            const ct = `${at}.code[${j}]`;
            if (!isObject(s)) return err(ct, 'нужен объект { title, lang, code }');
            knownKeys(s, ['title', 'lang', 'code'], ct);
            en(s.title, `${ct}.title`, { min: 3, max: 80 });
            oneOf(s.lang, CODE_LANGS, `${ct}.lang`);
            if (typeof s.code !== 'string' || !s.code.trim()) return err(`${ct}.code`, 'нужен непустой код');
            if (s.code.length > 3000) err(`${ct}.code`, `длиннее 3000 знаков (${s.code.length})`);
            const lines = s.code.split('\n').length;
            if (lines > 60) err(`${ct}.code`, `больше 60 строк (${lines})`);
            if (CYRILLIC.test(s.code)) err(`${ct}.code`, 'кириллица в коде');
          });
        }
        ru(q.ru, `${at}.ru`, { min: 80, max: 1500 });
        list(q.concepts, `${at}.concepts`, { min: 1 }).forEach((c, j) => conceptLink(c, `${at}.concepts[${j}]`));
        refs(q.refs, `${at}.refs`);
      }
      verifiedMark(q, at);
      const byStatus = stats.modules[mod].questions;
      byStatus[q.status] = (byStatus[q.status] ?? 0) + 1;
    });
  }

  return { errors, warnings, stats };
}

function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const args = process.argv.slice(2);
  let focus;
  let dirArg;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--module') focus = args[++i];
    else dirArg = args[i];
  }
  const dir = resolve(dirArg ?? join(here, '..', 'content'));
  const result = validateContent(dir, { focus });
  const { stats } = result;
  let { errors, warnings } = result;
  if (focus) {
    if (!stats.modules[focus]) {
      console.error(`Нет модуля ${JSON.stringify(focus)} в catalog.json.`);
      process.exit(1);
    }
    const mine = (s) => s.startsWith(`modules/${focus}/`) || s.startsWith('catalog.json') || s.startsWith('sources.json');
    errors = errors.filter(mine);
    warnings = warnings.filter(mine);
  }

  for (const [mod, s] of Object.entries(stats.modules)) {
    if (focus && mod !== focus) continue;
    const q = Object.entries(s.questions).map(([k, v]) => `${k} ${v}`).join(', ') || 'нет';
    console.log(`${mod.padEnd(10)} понятий ${String(s.concepts).padStart(3)} (проверено ${s.conceptsVerified})   вопросы: ${q}`);
  }
  if (warnings.length) console.log(`\nПредупреждения (${warnings.length}):\n` + warnings.map((w) => `  ${w}`).join('\n'));
  if (errors.length) {
    console.error(`\nОшибки (${errors.length}):\n` + errors.map((e) => `  ${e}`).join('\n'));
    process.exit(1);
  }
  console.log('\nОшибок нет.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
