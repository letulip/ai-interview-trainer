#!/usr/bin/env node
// Печатает модуль в Markdown: чтобы читать карточки глазами и отдавать их на проверку.
// Запуск: npm run render -- rag                                   весь модуль
//         npm run render -- rag --ids rag.hybrid-search,au55.q46  только названные карточки
// Вывод идёт в stdout: npm run --silent render -- rag > rag.md

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CONTENT = join(dirname(fileURLToPath(import.meta.url)), '..', 'content');

const EVIDENCE_RU = {
  reported: 'со слов кандидата',
  vendor: 'со слов рекрутёра или сервиса подготовки',
  posting: 'выведен из вакансии или политики',
  practice: 'практика от автора источника',
  own: 'наш вопрос',
};
const KIND_RU = { concept: 'объяснить', design: 'дизайн', coding: 'кодинг', case: 'разбор ситуации', behavioural: 'свой опыт' };
const EMPLOYER_RU = {
  product: 'продуктовая компания',
  startup: 'ИИ-стартап',
  enterprise: 'банк или крупная компания',
  government: 'государство и оборона',
  any: 'любой работодатель',
};

const readJson = (rel) => (existsSync(join(CONTENT, rel)) ? JSON.parse(readFileSync(join(CONTENT, rel), 'utf8')) : null);
const refsLine = (refs) => (refs ?? []).map((r) => `[${r.title}](${r.url}) (${r.accessed})`).join('; ');

export function renderConcept(c) {
  const out = [`### ${c.term} · уровень ${c.level} · ${c.status}`, '', `\`${c.id}\`${c.termRu ? ` · ${c.termRu}` : ''}`, ''];
  out.push(`**Что это.** ${c.what}`, '', `**Когда.** ${c.when}`, '', `**Цена.** ${c.cost}`, '');
  if (c.example) out.push(`**Пример.** ${c.example}`, '');
  out.push(`**Ситуация (обратная сторона).** ${c.scenario}`, '', `**Пояснение.** ${c.ru}`, '');
  if (c.related?.length) out.push(`**Связано:** ${c.related.map((r) => `\`${r}\``).join(', ')}`, '');
  out.push(`**Источники:** ${refsLine(c.refs)}`, '');
  return out.join('\n');
}

export function renderQuestion(q) {
  const meta = [KIND_RU[q.kind], `${q.minutes} минут`, EVIDENCE_RU[q.evidence], EMPLOYER_RU[q.employerType], q.status];
  const origin = [q.source.id, q.source.ref, q.employer, q.role, q.year].filter(Boolean).join(' · ');
  const out = [`### ${q.id} · ${meta.join(' · ')}`, '', `**Вопрос.** ${q.question}`, '', `*По-русски:* ${q.questionRu}`, '', `Откуда: ${origin}`, ''];
  if (q.noteRu) out.push(`> ${q.noteRu}`, '');
  if (q.status === 'stub') return out.join('\n');
  out.push('**Что уточнить**', '', ...q.clarify.map((s) => `- ${s}`), '');
  out.push('**Скелет ответа**', '', ...q.outline.map((b, i) => `${i + 1}. **${b.beat}.** ${b.say}`), '');
  out.push('**Чек-лист сильного ответа**', '', ...q.mustInclude.map((m) => `- [ ] (${m.id}) ${m.text}`), '');
  out.push('**Типичные промахи**', '', ...q.commonMisses.map((s) => `- ${s}`), '');
  out.push('**Встречные вопросы**', '', ...q.followUps.map((s) => `- ${s}`), '');
  for (const s of q.code ?? []) out.push(`**Код: ${s.title}**`, '', '```' + s.lang, s.code, '```', '');
  out.push(`**Пояснение.** ${q.ru}`, '', `**Понятия:** ${q.concepts.map((c) => `\`${c}\``).join(', ')}`, '', `**Источники:** ${refsLine(q.refs)}`, '');
  return out.join('\n');
}

function main() {
  const [mod, ...rest] = process.argv.slice(2);
  const catalog = readJson('catalog.json');
  const entry = catalog?.modules.find((m) => m.id === mod);
  if (!entry) {
    console.error(`Нет модуля ${JSON.stringify(mod)}. Есть: ${catalog?.modules.map((m) => m.id).join(', ')}`);
    process.exit(1);
  }
  const idsArg = rest[rest.indexOf('--ids') + 1];
  const only = rest.includes('--ids') && idsArg ? new Set(idsArg.split(',')) : null;
  const keep = (item) => !only || only.has(item.id);

  const concepts = (readJson(`modules/${mod}/concepts.json`)?.concepts ?? []).filter(keep);
  const questions = (readJson(`modules/${mod}/questions.json`)?.questions ?? []).filter(keep);
  const written = questions.filter((q) => q.status !== 'stub');
  const stubs = questions.filter((q) => q.status === 'stub');

  const out = [`# Модуль ${entry.id} – ${entry.titleRu}`, '', entry.summaryRu, ''];
  if (concepts.length) out.push('## Понятия', '', ...concepts.map(renderConcept));
  if (written.length) out.push('## Вопросы', '', ...written.map(renderQuestion));
  if (stubs.length) out.push('## Заготовки вопросов', '', ...stubs.map((q) => `- \`${q.id}\` (${KIND_RU[q.kind]}, ${q.minutes} мин) – ${q.question}`), '');
  process.stdout.write(out.join('\n'));
}

if (process.argv[1] && process.argv[1].endsWith('render-md.mjs')) main();
