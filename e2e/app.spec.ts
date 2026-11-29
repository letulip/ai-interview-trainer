import { expect, test } from '@playwright/test';
import type { ConsoleMessage, Page } from '@playwright/test';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { unpackArchive } from '../src/lib/archive';
import {
  answerQuestion,
  catalogModuleCount,
  expectPlays,
  learnFirstConcept,
  NO_RECORDING,
  open,
  ORIGIN,
  questionOfDayId,
  writingModuleCount,
} from './helpers';

// Сквозные сценарии APP-STAGE2, раздел 10. Каждый тест – в чистом браузере (свой контекст Playwright).
// Во всех тестах следим, чтобы политика CSP ничего не заблокировала: иначе на сайте что-то молча не работает.

const cspErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const errors: string[] = [];
  cspErrors.set(page, errors);
  page.on('console', (m: ConsoleMessage) => {
    if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) errors.push(m.text());
  });
});
test.afterEach(({ page }) => {
  expect(cspErrors.get(page) ?? []).toEqual([]);
});

test('1. первый запуск: «Сегодня» и «Карта» со всеми модулями', async ({ page }) => {
  await open(page, '#/');
  await expect(page.getByTestId('today')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Сегодня' })).toBeVisible();
  // Повторять пока нечего, но порция новых и вопрос дня уже есть.
  await expect(page.getByTestId('warmup-empty')).toBeVisible();
  await expect(page.getByTestId('start-warmup')).toHaveCount(0);
  await expect(page.getByTestId('start-learn')).toBeVisible();
  await expect(page.getByTestId('qod-text')).not.toBeEmpty();

  await page.getByTestId('tab-map').click();
  await expect(page.getByTestId('map')).toBeVisible();
  const modules = catalogModuleCount();
  expect(modules).toBe(12);
  await expect(page.getByTestId('module-row')).toHaveCount(modules);
  // Модули без понятий помечены «пишется» – ровно столько, сколько их сейчас в контенте (может быть и ноль).
  await expect(page.getByTestId('badge-writing')).toHaveCount(writingModuleCount());
});

test('2. новые понятия: знакомство, оценка, прогресс на месте после перезагрузки', async ({ page }) => {
  const term = await learnFirstConcept(page, 'yes');
  // Следующее понятие порции – уже другое.
  const next = page.getByTestId('learn-intro').getByTestId('concept-term');
  if (await next.count()) await expect(next).not.toHaveText(term);

  await page.reload();
  await open(page, '#/');
  // Начатое понятие ждёт в разминке обеими сторонами.
  await expect(page.getByTestId('warmup-count')).toHaveText('2');
  // В порции новых его больше нет.
  await open(page, '#/learn');
  const first = page.getByTestId('learn-intro').getByTestId('concept-term');
  if (await first.count()) await expect(first).not.toHaveText(term);
  // На «Карте» начатое понятие – уже «учу», хотя сторона «ситуация» ещё не оценена.
  await open(page, '#/map');
  await expect(page.getByTestId('map')).toContainText('учу 1');
});

test('3. разминка с клавиатуры: пробел, затем 3', async ({ page }) => {
  await learnFirstConcept(page, 'yes');
  await open(page, '#/');
  await page.getByTestId('start-warmup').click();
  await expect(page.getByTestId('warmup-card')).toBeVisible();
  const label = page.getByTestId('session-label');
  await expect(label).toHaveText(/Разминка · 1 из 2/);
  await expect(page.getByTestId('card-back')).toHaveCount(0);

  await page.keyboard.press('Space');
  await expect(page.getByTestId('card-back')).toBeVisible();
  await page.keyboard.press('3');
  // Следующая карточка – сразу, лицом вверх.
  await expect(label).toHaveText(/Разминка · 2 из 2/);
  await expect(page.getByTestId('card-back')).toHaveCount(0);

  await page.keyboard.press('Enter');
  await expect(page.getByTestId('card-back')).toBeVisible();
  await page.keyboard.press('1');
  // «Не знал» возвращает карточку в конец этого же захода.
  await expect(label).toHaveText(/Разминка · 3 из 3/);
  await page.keyboard.press('Space');
  await page.keyboard.press('2');
  await expect(page.getByTestId('warmup-done')).toBeVisible();
  await expect(page.getByTestId('warmup-done')).toContainText('знал – 1, забыл – 1, не знал – 1');
});

test('4. вопрос вслух: запись, стоп, чек-лист, сохранение; попытка в истории и прослушивается', async ({ page }) => {
  const id = await questionOfDayId(page);
  const { hasSheet } = await answerQuestion(page, id, { record: true, recordMs: 3000 });
  if (hasSheet) await expect(page.getByTestId('saved')).toContainText('Следующий показ');
  else await expect(page.getByTestId('saved')).toContainText('без покрытия');

  await page.getByTestId('saved-home').click();
  await page.getByTestId('tab-data').click();
  const row = page.getByTestId('attempt-row');
  await expect(row).toHaveCount(1);
  if (hasSheet) await expect(row).toContainText('%');
  await row.getByTestId('attempt-play').click();
  await expectPlays(page, 'attempt-audio');
});

test('5. архив: скачать, открыть чистый браузер, загрузить – прогресс и попытка на месте', async ({ page, browser }, info) => {
  await learnFirstConcept(page, 'yes');
  const id = await questionOfDayId(page);
  await answerQuestion(page, id, { record: true, recordMs: 2000 });
  await open(page, '#/');
  const due = await page.getByTestId('warmup-count').innerText();

  await open(page, '#/data');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download-archive').click()]);
  expect(download.suggestedFilename()).toMatch(/^ait-\d{4}-\d{2}-\d{2}\.zip$/);
  const zipPath = await download.path();

  // Содержимое архива – по разделу 6: манифест, прогресс, попытка и её запись.
  const archive = unpackArchive(new Uint8Array(readFileSync(zipPath)));
  expect(archive.root).toMatch(/^ait-\d{4}-\d{2}-\d{2}$/);
  expect(archive.manifest.app).toBe('ai-interview-trainer');
  expect(archive.attempts).toHaveLength(1);
  expect(archive.attempts[0]?.questionId).toBe(id);
  expect(archive.audio.size).toBe(1);
  expect(archive.ignored).toEqual([]);
  // Отметка «архив скачан» уже в нём: напоминание после восстановления не всплывает сразу.
  expect((archive.progress as { archive: { attemptsSinceExport: number } }).archive.attemptsSinceExport).toBe(0);

  // Чистый браузер: прогресса нет, загружаем архив.
  const fresh = await browser.newContext({ baseURL: info.project.use.baseURL, permissions: ['microphone'] });
  const other = await fresh.newPage();
  await open(other, '#/');
  await expect(other.getByTestId('warmup-empty')).toBeVisible();
  await open(other, '#/data');
  await expect(other.getByTestId('history')).toContainText('Попыток пока нет');
  await other.getByTestId('upload-archive').setInputFiles(zipPath);
  const dialog = other.getByTestId('dialog');
  await expect(dialog).toContainText('Заменить прогресс архивом?');
  await expect(dialog).toContainText('файлов попыток: 1, записей: 1');
  await other.getByTestId('dialog-ok').click();
  await expect(other.getByTestId('archive-msg')).toContainText('восстановлен');

  await expect(other.getByTestId('attempt-row')).toHaveCount(1);
  await other.getByTestId('attempt-play').click();
  await expectPlays(other, 'attempt-audio');
  await open(other, '#/');
  await expect(other.getByTestId('warmup-count')).toHaveText(due);
  await fresh.close();
});

test('6. личный слой из фикстуры виден после ответа; без него всё работает', async ({ page }, info) => {
  const id = await questionOfDayId(page);

  // Без слоя: ответ, лист и сохранение работают, личного блока нет.
  await answerQuestion(page, id, { record: false, recordMs: 500 });
  await expect(page.getByTestId('personal')).toHaveCount(0);
  await open(page, '#/data');
  await expect(page.getByTestId('personal-status')).toContainText('Не загружен');

  // Слой из выдуманной фикстуры – на вопрос, который приложение показывает первым.
  const template = readFileSync(fileURLToPath(new URL('./fixtures/layer-template.json', import.meta.url)), 'utf8');
  const layer = JSON.parse(template) as { questions: Record<string, unknown> };
  layer.questions = { [id]: layer.questions.__QUESTION_ID__ };
  const file = info.outputPath('layer-for-test.json');
  writeFileSync(file, JSON.stringify(layer));
  await page.getByTestId('personal-input').setInputFiles(file);
  await expect(page.getByTestId('personal-msg')).toContainText('загружен');
  await expect(page.getByTestId('personal-status')).toContainText('Загружен: 1 вопрос');

  // До ответа слоя нет даже в свёрнутом листе, после ответа – виден.
  await open(page, `#/q/${encodeURIComponent(id)}`);
  await expect(page.getByTestId('personal')).toHaveCount(0);
  await page.getByRole('checkbox', { name: NO_RECORDING }).check();
  await page.getByTestId('answer-start').click();
  await page.getByTestId('rec-stop').click();
  if (await page.getByTestId('reveal').count()) {
    await expect(page.getByTestId('personal')).toHaveCount(0);
    await page.getByTestId('reveal').click();
  }
  const block = page.getByTestId('personal');
  await expect(block).toBeVisible();
  await expect(block).toContainText('Made-up honest phrase');
  await expect(block).toContainText('Made-up demo story for tests');
  await page.getByTestId('save-attempt').click();
  await expect(page.getByTestId('saved')).toBeVisible();

  // «Убрать личный слой» – и снова без него.
  await open(page, '#/data');
  await page.getByTestId('personal-remove').click();
  await page.getByTestId('dialog-ok').click();
  await expect(page.getByTestId('personal-status')).toContainText('Не загружен');
  await open(page, `#/q/${encodeURIComponent(id)}`);
  await page.getByRole('checkbox', { name: NO_RECORDING }).check();
  await page.getByTestId('answer-start').click();
  await page.getByTestId('rec-stop').click();
  if (await page.getByTestId('reveal').count()) await page.getByTestId('reveal').click();
  await expect(page.getByTestId('personal')).toHaveCount(0);
});

test('7. без сети после первой загрузки приложение открывается', async ({ page, context }) => {
  await open(page, '#/');
  await expect(page.getByTestId('today')).toBeVisible();
  // Service worker поставился и закэшировал сборку.
  expect(await page.evaluate(async () => !!(await navigator.serviceWorker.ready).active)).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('today')).toBeVisible();
  await page.getByTestId('tab-map').click();
  await expect(page.getByTestId('module-row')).toHaveCount(catalogModuleCount());
  // Работа без сети тоже сохраняется: оценка понятия.
  await learnFirstConcept(page, 'yes');
  await page.reload();
  await open(page, '#/');
  await expect(page.getByTestId('warmup-count')).toHaveText('2');
  await context.setOffline(false);
});

test.describe('8. ширина 375 пикселей', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('на главных экранах нет горизонтальной прокрутки, кнопки не ниже 44 пикселей', async ({ page }) => {
    await learnFirstConcept(page, 'no');
    const id = await questionOfDayId(page);
    await answerQuestion(page, id, { record: false, recordMs: 300 });

    const screens = ['#/', '#/map', '#/sets/au55', '#/sets/employer', '#/learn', '#/warmup', `#/q/${encodeURIComponent(id)}`, '#/ref', '#/data'];
    const moduleHref = await (async () => {
      await open(page, '#/map');
      return page.getByTestId('module-row').nth(1).locator('a').getAttribute('href');
    })();
    if (moduleHref) screens.push(moduleHref);
    await open(page, '#/ref');
    const conceptHref = await page.getByTestId('concept-row').first().getAttribute('href');
    if (conceptHref) screens.push(conceptHref);

    for (const hash of screens) {
      await open(page, hash);
      await page.waitForTimeout(100);
      const { scroll, client } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(scroll, `горизонтальная прокрутка на ${hash}`).toBeLessThanOrEqual(client);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, .btn, .tab, select, input[type="search"]')]
          .filter((el) => el.offsetParent !== null && !el.closest('.visually-hidden'))
          .map((el) => ({ text: (el.textContent ?? el.getAttribute('aria-label') ?? '').trim().slice(0, 40), h: el.getBoundingClientRect().height }))
          .filter((b) => b.h < 43.5),
      );
      expect(small, `низкие кнопки на ${hash}`).toEqual([]);
    }
  });
});

test('9. запросов на чужие хосты нет', async ({ page, context }) => {
  const foreign: string[] = [];
  context.on('request', (r) => {
    const url = r.url();
    if (!url.startsWith(`${ORIGIN}/`) && !url.startsWith('blob:') && !url.startsWith('data:')) foreign.push(url);
  });

  await learnFirstConcept(page, 'yes');
  await open(page, '#/warmup');
  await page.keyboard.press('Space');
  await page.keyboard.press('3');
  const id = await questionOfDayId(page);
  await answerQuestion(page, id, { record: true, recordMs: 1500 });
  for (const hash of ['#/map', '#/sets/au55', '#/sets/base10', '#/sets/employer', '#/ref', '#/data']) await open(page, hash);
  await open(page, '#/ref');
  await page.getByTestId('concept-row').first().click();
  await expect(page.getByTestId('concept')).toBeVisible();
  await open(page, '#/data');
  await Promise.all([page.waitForEvent('download'), page.getByTestId('download-archive').click()]);

  expect(foreign).toEqual([]);
});

// --- сверх списка раздела 10: запасные пути и обновление ---

test('без IndexedDB приложение работает в памяти и предупреждает', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }));
  await open(page, '#/');
  await expect(page.getByTestId('storage-warning')).toHaveText('Прогресс не сохранится: браузер не даёт хранилище');
  await learnFirstConcept(page, 'yes');
  await open(page, '#/');
  await expect(page.getByTestId('warmup-count')).toHaveText('2');
  await open(page, '#/data');
  await expect(page.getByTestId('data')).toContainText('память вкладки');
});

test('микрофон запрещён: остаются таймер и чек-лист, попытка без записи', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('запрещено', 'NotAllowedError'));
  });
  const id = await questionOfDayId(page);
  await open(page, `#/q/${encodeURIComponent(id)}`);
  await page.getByTestId('answer-start').click();
  await expect(page.getByTestId('mic-error')).toContainText('Браузер не дал доступ к микрофону');
  await expect(page.getByTestId('timer')).toBeVisible();
  await expect(page.getByTestId('level')).toHaveCount(0);
  await page.getByTestId('rec-stop').click();
  await expect(page.getByTestId('playback')).toHaveCount(0);
  if (await page.getByTestId('checklist').count()) {
    await page.getByTestId('check-item').first().check();
    await page.getByTestId('reveal').click();
  }
  await page.getByTestId('save-attempt').click();
  await expect(page.getByTestId('saved')).toBeVisible();
  await open(page, '#/data');
  await expect(page.getByTestId('attempt-row')).toContainText('без записи');
  await expect(page.getByTestId('attempt-play')).toHaveCount(0);
});

test('новая версия ждёт: «Есть обновление», по нажатию – перезапуск, прогресс на месте', async ({ page }) => {
  // Новая сборка для service worker – это изменившийся sw.js: меняем версию кэша в отдаваемом файле.
  const swPath = fileURLToPath(new URL('../.e2e-pages/sw.js', import.meta.url));
  const original = readFileSync(swPath, 'utf8');
  const oldVersion = /const VERSION = "([0-9a-f]+)"/.exec(original)?.[1] ?? '';
  expect(oldVersion).not.toBe('');
  const newVersion = `${oldVersion[0] === 'a' ? 'b' : 'a'}${oldVersion.slice(1)}`;
  try {
    await open(page, '#/');
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await learnFirstConcept(page, 'yes');

    writeFileSync(swPath, original.replace(oldVersion, newVersion));
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
    await expect(page.getByTestId('update-banner')).toContainText('Есть обновление');
    // Пока не нажали, работает прежняя версия.
    expect(await page.evaluate(async () => (await caches.keys()).sort())).toEqual([`ait-${newVersion}`, `ait-${oldVersion}`].sort());

    // По нажатию страница перезагружается уже под новой версией.
    const reloaded = page.waitForEvent('load');
    await page.getByTestId('update-apply').click();
    await reloaded;
    const cacheNames = () => page.evaluate(async () => (await caches.keys()).join(',')).catch(() => '');
    await expect.poll(cacheNames, { timeout: 15_000 }).toBe(`ait-${newVersion}`);
    await expect(page.getByTestId('update-banner')).toHaveCount(0);
    await open(page, '#/');
    await expect(page.getByTestId('warmup-count')).toHaveText('2');
  } finally {
    writeFileSync(swPath, original);
  }
});

test('подготовка 30 секунд и перерасход: ответ начинается сам, после нуля таймер красный', async ({ page }) => {
  await page.clock.install();
  const id = await questionOfDayId(page);
  await open(page, `#/q/${encodeURIComponent(id)}`);
  await page.getByRole('checkbox', { name: NO_RECORDING }).check();
  await page.getByTestId('prep-start').click();
  await expect(page.getByTestId('prep')).toBeVisible();
  await expect(page.getByTestId('timer')).toHaveText('0:30');
  await page.clock.fastForward('00:31');
  await expect(page.getByTestId('recording')).toBeVisible();
  const minutes = await page.getByTestId('question').evaluate((el) => el.querySelector('[data-testid="recording"] .field-label')?.textContent ?? '');
  expect(minutes).toMatch(/план \d+ минут/);
  // Перерасход: дальше плана таймер идёт со знаком «+» и красным.
  await page.clock.fastForward('36:00');
  await expect(page.getByTestId('timer')).toHaveText(/^\+\d+:\d\d/);
  await expect(page.getByTestId('timer')).toHaveClass(/over/);
  await page.getByTestId('rec-stop').click();
  await expect(page.getByTestId('question')).toHaveAttribute('data-phase', 'review');
});

// --- правки после ревью ---

test('«назад» с несохранённой попыткой и «Остаться»: история не теряется', async ({ page }) => {
  await open(page, '#/map');
  await page.getByTestId('tab-today').click();
  await expect(page.getByTestId('today')).toBeVisible();
  await page.getByTestId('qod-start').click();
  await expect(page.getByTestId('question')).toBeVisible();
  const questionUrl = page.url();
  await page.getByRole('checkbox', { name: NO_RECORDING }).check();
  await page.getByTestId('answer-start').click();
  await expect(page.getByTestId('recording')).toBeVisible();

  await page.evaluate(() => history.back());
  await expect(page.getByTestId('dialog')).toContainText('Попытка не сохранена');
  await page.getByTestId('dialog-cancel').click();
  await expect(page.getByTestId('recording')).toBeVisible();
  await expect.poll(() => page.url()).toBe(questionUrl);

  await page.getByTestId('rec-stop').click();
  if (await page.getByTestId('reveal').count()) await page.getByTestId('reveal').click();
  await page.getByTestId('save-attempt').click();
  await expect(page.getByTestId('saved')).toBeVisible();
  // Назад – «Сегодня», ещё назад – «Карта»: запись «Сегодня» не переписана в вопрос.
  await page.evaluate(() => history.back());
  await expect(page.getByTestId('today')).toBeVisible();
  await page.evaluate(() => history.back());
  await expect(page.getByTestId('map')).toBeVisible();
});

test('два окна: изменения одного не затирают другое, соседнее окно видит их сразу', async ({ page, context }) => {
  const other = await context.newPage();
  await open(page, '#/');
  await open(other, '#/data');
  await learnFirstConcept(page, 'yes');
  // Второе окно не перезагружали: прогресс пришёл по BroadcastChannel.
  await open(other, '#/');
  await expect(other.getByTestId('warmup-count')).toHaveText('2');
});

test('два окна, настоящий конфликт записи: оба пишут от устаревшей ревизии, ничего не теряется', async ({ page, context }) => {
  // Окно B «глухое»: без BroadcastChannel оно не узнаёт о чужих записях и не сообщает о своих,
  // поэтому каждое окно пишет от ревизии, которую уже сменило другое, – запись упирается в проверку ревизии.
  const stale = await context.newPage();
  await stale.addInitScript(() => {
    delete (window as { BroadcastChannel?: unknown }).BroadcastChannel;
  });
  await open(page, '#/');
  await open(stale, '#/');
  await expect(stale.getByTestId('warmup-empty')).toBeVisible();

  // 1. Окно A учит понятие.
  await learnFirstConcept(page, 'yes');
  // B об этом не знает: у него по-прежнему повторять нечего.
  await open(stale, '#/');
  await expect(stale.getByTestId('warmup-empty')).toBeVisible();

  // 2. B меняет тему от устаревшей ревизии: конфликт, B перечитывает прогресс и кладёт тему поверх.
  await open(stale, '#/data');
  await stale.getByTestId('theme-dark').click();
  // Понятие из A у B появилось без перезагрузки – только через перечитывание при конфликте.
  await open(stale, '#/');
  await expect(stale.getByTestId('warmup-count')).toHaveText('2');

  // 3. A не знает о теме и меняет порцию новых от своей, тоже устаревшей ревизии: второй конфликт.
  expect(await page.evaluate(() => document.documentElement.dataset.theme ?? 'system')).not.toBe('dark');
  await open(page, '#/data');
  await page.getByRole('button', { name: 'Больше – порция новых понятий' }).click();
  await expect(page.getByTestId('set-batch')).toHaveValue('8');
  // A подтянуло тему из B тем же путём.
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');

  // 4. Свежая вкладка видит все три изменения.
  const fresh = await context.newPage();
  await open(fresh, '#/');
  await expect(fresh.getByTestId('warmup-count')).toHaveText('2');
  await expect.poll(() => fresh.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  await open(fresh, '#/data');
  await expect(fresh.getByTestId('data')).toContainText('Понятий начато: 1');
  await expect(fresh.getByTestId('set-batch')).toHaveValue('8');
});

test('чужой service worker стёр кэш: после захода с сетью приложение снова открывается без сети', async ({ page, context }) => {
  await open(page, '#/');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  // Так делает service worker соседнего приложения на том же адресе: удаляет все кэши, кроме своего.
  await page.evaluate(async () => {
    for (const key of await caches.keys()) await caches.delete(key);
  });
  await page.reload();
  await expect(page.getByTestId('today')).toBeVisible();
  const cached = () =>
    page.evaluate(async () => {
      const key = (await caches.keys()).find((k) => k.startsWith('ait-'));
      return key ? (await (await caches.open(key)).keys()).length : 0;
    });
  await expect.poll(cached, { timeout: 10_000 }).toBeGreaterThanOrEqual(8);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('today')).toBeVisible();
  await page.getByTestId('tab-map').click();
  await expect(page.getByTestId('module-row')).toHaveCount(catalogModuleCount());
  await context.setOffline(false);
});

test('архив без записей: размер заранее, лёгкий файл, записи этого браузера при загрузке остаются', async ({ page }) => {
  const id = await questionOfDayId(page);
  await answerQuestion(page, id, { record: true, recordMs: 1500 });
  await open(page, '#/data');
  await expect(page.getByTestId('archive-sizes')).toContainText('Полный архив – около');
  await expect(page.getByTestId('archive-sizes')).toContainText('без записей – до');

  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download-archive-light').click()]);
  expect(download.suggestedFilename()).toMatch(/^ait-\d{4}-\d{2}-\d{2}-no-audio\.zip$/);
  const zipPath = await download.path();
  const archive = unpackArchive(new Uint8Array(readFileSync(zipPath)));
  expect(archive.manifest.withAudio).toBe(false);
  expect(archive.attempts).toHaveLength(1);
  expect(archive.audio.size).toBe(0);

  await page.getByTestId('upload-archive').setInputFiles(zipPath);
  await expect(page.getByTestId('dialog')).toContainText('без записей');
  await page.getByTestId('dialog-ok').click();
  await expect(page.getByTestId('archive-msg')).toContainText('восстановлен');
  await page.getByTestId('attempt-play').click();
  await expectPlays(page, 'attempt-audio');
});

test('Данные: предупреждение об общем адресе и состояние хранилища', async ({ page }) => {
  await open(page, '#/data');
  await expect(page.getByTestId('shared-origin')).toContainText('letulip.github.io');
  await expect(page.getByTestId('storage-kind')).toContainText('IndexedDB');
});

test('починка кэша не кладёт HTML-заглушку сервера под адрес файла сборки', async ({ page }) => {
  // vite preview, как и хостинги с SPA-заглушкой, отвечает на отсутствующий файл страницей index.html (200, text/html).
  const iconPath = fileURLToPath(new URL('../.e2e-pages/icons/icon-512.png', import.meta.url));
  const bytes = readFileSync(iconPath);
  await open(page, '#/');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const iconUrl = new URL('icons/icon-512.png', page.url()).href;
  const cachedType = () =>
    page.evaluate(async (url) => {
      const key = (await caches.keys()).find((k) => k.startsWith('ait-'));
      const hit = key ? await (await caches.open(key)).match(url, { ignoreVary: true }) : undefined;
      return hit ? (hit.headers.get('content-type') ?? '') : null;
    }, iconUrl);
  await expect.poll(cachedType).toContain('image/png');

  await page.evaluate(async (url) => {
    const key = (await caches.keys()).find((k) => k.startsWith('ait-'));
    if (key) await (await caches.open(key)).delete(url);
  }, iconUrl);
  rmSync(iconPath);
  try {
    expect((await page.request.get(iconUrl)).headers()['content-type']).toContain('text/html');
    await page.reload(); // переход по странице запускает починку кэша
    await expect(page.getByTestId('today')).toBeVisible();
    await page.waitForTimeout(500);
    expect(await cachedType()).toBeNull();
  } finally {
    writeFileSync(iconPath, bytes);
  }
  // Файл вернулся на сервер – следующая починка кладёт настоящую картинку.
  await page.reload();
  await expect.poll(cachedType).toContain('image/png');
});

test('документ новой схемы записан без progress.meta: открытое окно не пишет поверх и блокируется', async ({ page }) => {
  await learnFirstConcept(page, 'yes');
  // Писатель, который не ведёт progress.meta, кладёт в IndexedDB прогресс схемы 2 (CSP страницы не даёт eval –
  // поэтому два отдельных вызова, а не общий помощник со строкой кода).
  const future = { schemaVersion: 2, extra: 'из новой версии', concepts: {}, questions: {}, misses: {} };
  await page.evaluate(async (value) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('ait');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(value, 'progress');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, future);

  await open(page, '#/warmup');
  await page.keyboard.press('Space');
  await page.keyboard.press('3');
  await expect(page.getByRole('alert').filter({ hasText: 'более новой версией' })).toBeVisible();
  const stored = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('ait');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const value = await new Promise<unknown>((resolve, reject) => {
      const req = db.transaction('kv', 'readonly').objectStore('kv').get('progress');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return value;
  });
  expect(stored).toEqual(future);
});
