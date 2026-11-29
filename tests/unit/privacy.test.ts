// @vitest-environment node
// Инварианты репозитория: в собранном контенте нет полей личного слоя, в коде нет длинного тире,
// ядро не читает часы, не берёт случайность и не трогает DOM и хранилища браузера.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { contentFiles, content } from '../../src/content';
import { PERSONAL_FIELDS } from '../../src/core/types';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Пути вида file.json:a.b[2].have для всех ключей личного слоя на любой глубине. */
function personalFieldPaths(value: unknown, where: string): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => personalFieldPaths(v, `${where}[${i}]`));
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([k, v]) => [
    ...((PERSONAL_FIELDS as readonly string[]).includes(k) ? [`${where}.${k}`] : []),
    ...personalFieldPaths(v, `${where}.${k}`),
  ]);
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

/** Код без комментариев: правила ядра касаются кода, а не пояснений к нему. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

describe('личный слой не попадает в сборку', () => {
  it('в контенте, который собирает src/content.ts, нет полей have, gaps, gapPhrase, stories', () => {
    expect(Object.keys(contentFiles)).toContain('catalog.json');
    expect(content.modules.length).toBeGreaterThan(0);
    const found = Object.entries(contentFiles).flatMap(([path, data]) => personalFieldPaths(data, path));
    expect(found).toEqual([]);
  });

  it('проверка сама ловит такие поля на любой глубине', () => {
    const fake = { questions: [{ id: 'x', have: ['a'] }], nested: { deep: { gapPhrase: 'y', stories: [] } } };
    expect(personalFieldPaths(fake, 'fake.json')).toEqual(['fake.json.questions[0].have', 'fake.json.nested.deep.gapPhrase', 'fake.json.nested.deep.stories']);
  });
});

describe('длинное тире', () => {
  const EM_DASH = '\u2014';
  const roots = ['src', 'tests'];

  it('в src/ и tests/ нет длинного тире (U+2014), только короткое «–»', () => {
    const offenders: string[] = [];
    for (const root of roots) {
      for (const file of filesUnder(join(ROOT, root))) {
        const lines = readFileSync(file, 'utf8').split('\n');
        lines.forEach((line, i) => {
          if (line.includes(EM_DASH)) offenders.push(`${relative(ROOT, file)}:${i + 1}`);
        });
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('ядро – чистые функции', () => {
  const forbidden: [RegExp, string][] = [
    [/Date\.now\s*\(/, 'Date.now()'],
    [/new Date\(\s*\)/, 'new Date() без аргумента'],
    [/Math\.random\s*\(/, 'Math.random()'],
    [/\bwindow\./, 'window'],
    [/\bdocument\./, 'document'],
    [/\bindexedDB\b/, 'indexedDB'],
    [/\blocalStorage\b|\bsessionStorage\b/, 'localStorage/sessionStorage'],
    [/\bnavigator\./, 'navigator'],
  ];

  it('src/core/*.ts не читает часы, не берёт случайность и не трогает DOM и хранилища', () => {
    const problems: string[] = [];
    for (const file of filesUnder(join(ROOT, 'src', 'core')).filter((f) => f.endsWith('.ts'))) {
      const code = stripComments(readFileSync(file, 'utf8'));
      for (const [re, what] of forbidden) if (re.test(code)) problems.push(`${relative(ROOT, file)}: ${what}`);
    }
    expect(problems).toEqual([]);
  });
});
