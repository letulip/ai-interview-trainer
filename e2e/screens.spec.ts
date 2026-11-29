import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { learnFirstConcept, open, questionOfDayId } from './helpers';

// Снимки всех экранов для проверки глазами: 375 пикселей и широкий экран, светлая и тёмная тема.
// Не тест, а инструмент: идёт только с SCREENS_DIR (npm run screens), в обычный прогон e2e не входит.
const DIR = process.env.SCREENS_DIR;
test.skip(!DIR, 'снимки экранов – только через npm run screens');

const SIZES = [
  { name: '375', width: 375, height: 812 },
  { name: 'desktop', width: 1280, height: 860 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

// Снимок всей страницы: окно на время снимка вытягивается до высоты страницы, чтобы нижние панели
// (меню, кнопки под пальцем) стояли внизу, как на телефоне, а не посреди длинного снимка.
async function shot(page: Page, dir: string, name: string) {
  await page.waitForTimeout(150);
  const size = page.viewportSize();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const tall = !!size && height > size.height;
  if (tall && size) await page.setViewportSize({ width: size.width, height });
  await page.screenshot({ path: join(dir, `${name}.png`), animations: 'disabled' });
  if (tall && size) await page.setViewportSize(size);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test(`экраны: ${size.name}, ${scheme}`, async ({ browser }, info) => {
      test.setTimeout(180_000);
      const dir = join(DIR ?? '', `${size.name}-${scheme}`);
      mkdirSync(dir, { recursive: true });
      const context = await browser.newContext({
        baseURL: info.project.use.baseURL,
        viewport: { width: size.width, height: size.height },
        colorScheme: scheme,
        permissions: ['microphone'],
        ...(size.name === '375' ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
      });
      const page = await context.newPage();

      // Первый запуск.
      await open(page, '#/');
      await shot(page, dir, '01-today-first-run');

      // Новые понятия: знакомство, проверка, оборот.
      await open(page, '#/learn');
      await shot(page, dir, '02-learn-intro');
      await page.getByTestId('learn-next').click();
      await shot(page, dir, '03-learn-check');
      await page.getByTestId('flip').click();
      await page.waitForTimeout(300);
      await shot(page, dir, '04-learn-back');
      await page.getByTestId('grade-yes').click();
      await learnFirstConcept(page, 'no');
      await learnFirstConcept(page, 'forgot');

      // Личный слой на вопрос дня – из выдуманной фикстуры.
      const id = await questionOfDayId(page);
      const template = readFileSync(fileURLToPath(new URL('./fixtures/layer-template.json', import.meta.url)), 'utf8');
      const layer = JSON.parse(template) as { questions: Record<string, unknown> };
      layer.questions = { [id]: layer.questions.__QUESTION_ID__ };
      const layerFile = info.outputPath('layer.json');
      writeFileSync(layerFile, JSON.stringify(layer));
      await open(page, '#/data');
      await page.getByTestId('personal-input').setInputFiles(layerFile);
      await expect(page.getByTestId('personal-msg')).toBeVisible();

      // Вопрос вслух: до ответа, запись, чек-лист с листом, сохранено.
      await open(page, `#/q/${encodeURIComponent(id)}`);
      await shot(page, dir, '05-question-idle');
      await page.getByTestId('answer-start').click();
      await expect(page.getByTestId('level')).toBeVisible();
      await page.waitForTimeout(2500);
      await shot(page, dir, '06-question-recording');
      await page.getByTestId('rec-stop').click();
      await expect(page.getByTestId('question')).toHaveAttribute('data-phase', 'review');
      const items = page.getByTestId('check-item');
      const n = await items.count();
      for (let i = 0; i < n; i += 2) await items.nth(i).check();
      await shot(page, dir, '07-question-checklist');
      if (await page.getByTestId('reveal').count()) await page.getByTestId('reveal').click();
      await shot(page, dir, '08-question-sheet');
      await page.getByTestId('save-attempt').click();
      await expect(page.getByTestId('saved')).toBeVisible();
      await shot(page, dir, '09-question-saved');

      // Длинный вопрос (короткий вариант на 5 минут) и заготовка без листа ответа.
      await open(page, '#/sets/base10');
      const longHref = await page.getByTestId('question-row').first().getAttribute('href');
      if (longHref) {
        await open(page, longHref);
        await shot(page, dir, '09b-question-long-idle');
      }
      await open(page, '#/map');
      const writingHref = await page.getByTestId('module-row').filter({ has: page.getByTestId('badge-writing') }).first().locator('a').getAttribute('href');
      await open(page, writingHref ?? '#/map/llm');
      const stubHref = await page.getByTestId('question-row').first().getAttribute('href');
      if (stubHref) {
        await open(page, stubHref);
        await page.getByTestId('toggle-norec').check();
        await page.getByTestId('answer-start').click();
        await page.getByTestId('rec-stop').click();
        await expect(page.getByTestId('stub-after')).toBeVisible();
        await shot(page, dir, '09c-question-stub-after');
        await page.getByTestId('save-attempt').click();
        await expect(page.getByTestId('saved')).toBeVisible();
      }

      // Разминка: лицо и оборот; затем – карточка пропуска из ответа вслух.
      await open(page, '#/warmup');
      await shot(page, dir, '10-warmup-front');
      await page.getByTestId('flip').click();
      await page.waitForTimeout(300);
      await shot(page, dir, '11-warmup-back');
      for (let i = 0; i < 40; i += 1) {
        const card = page.getByTestId('warmup-card');
        if (!(await card.count()) || (await card.getAttribute('data-kind')) === 'miss') break;
        if (!(await page.getByTestId('card-back').count())) await page.keyboard.press('Space');
        await page.keyboard.press('3');
      }
      if ((await page.getByTestId('warmup-card').getAttribute('data-kind').catch(() => null)) === 'miss') {
        await page.keyboard.press('Space');
        await page.waitForTimeout(100);
        await shot(page, dir, '11b-warmup-miss-back');
      }

      // Сегодня с прогрессом, карта, модуль, подборки.
      await open(page, '#/');
      await shot(page, dir, '12-today');
      await open(page, '#/map');
      await shot(page, dir, '13-map');
      const moduleHref = await page.getByTestId('module-row').filter({ hasNot: page.getByTestId('badge-writing') }).first().locator('a').getAttribute('href');
      await open(page, moduleHref ?? '#/map/rag');
      await shot(page, dir, '14-module');
      await open(page, '#/sets/au55');
      await shot(page, dir, '15-set-au55');
      await open(page, '#/sets/employer');
      await shot(page, dir, '16-set-employer');

      // Справочник и карточка понятия.
      await open(page, '#/ref');
      await shot(page, dir, '17-reference');
      await page.getByTestId('concept-row').first().click();
      await expect(page.getByTestId('concept')).toBeVisible();
      await shot(page, dir, '18-concept');

      // Данные и диалог подтверждения.
      await open(page, '#/data');
      await shot(page, dir, '19-data');
      await page.getByTestId('personal-remove').click();
      await expect(page.getByTestId('dialog')).toBeVisible();
      await shot(page, dir, '20-dialog');
      await page.getByTestId('dialog-cancel').click();

      await context.close();
    });
  }
}
