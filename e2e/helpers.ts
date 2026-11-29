import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Общие шаги сквозных тестов. Тесты не завязаны на конкретные карточки: контент меняется, пока пишутся модули,
// поэтому берётся то, что приложение показывает первым.

export const ORIGIN = 'http://localhost:5192';

function catalogIds(): string[] {
  const path = fileURLToPath(new URL('../content/catalog.json', import.meta.url));
  return (JSON.parse(readFileSync(path, 'utf8')) as { modules: { id: string }[] }).modules.map((m) => m.id);
}

/** Сколько модулей в каталоге – столько строк на «Карте». */
export function catalogModuleCount(): number {
  return catalogIds().length;
}

/** Сколько модулей ещё без concepts.json – столько пометок «пишется» (когда напишут все, будет ноль). */
export function writingModuleCount(): number {
  return catalogIds().filter((id) => !existsSync(fileURLToPath(new URL(`../content/modules/${id}/concepts.json`, import.meta.url)))).length;
}

export const NO_RECORDING = 'Без записи – только таймер';

/** Открыть экран и дождаться, пока приложение прочитает прогресс. */
export async function open(page: Page, hash = '#/'): Promise<void> {
  await page.goto(`./${hash}`);
  await expect(page.locator('main')).not.toContainText('Загрузка…');
}

/** Пройти первое понятие порции новых: знакомство, проверка, оценка. Возвращает термин. */
export async function learnFirstConcept(page: Page, grade: 'no' | 'forgot' | 'yes' = 'yes'): Promise<string> {
  await open(page, '#/learn');
  const intro = page.getByTestId('learn-intro');
  await expect(intro).toBeVisible();
  const term = (await intro.getByTestId('concept-term').innerText()).trim();
  await page.getByTestId('learn-next').click();
  await expect(page.getByTestId('card-front')).toHaveText(term);
  await page.getByTestId('flip').click();
  await expect(page.getByTestId('card-back')).toBeVisible();
  await page.getByTestId(`grade-${grade}`).click();
  await expect(page.getByTestId('learn-check')).toHaveCount(0);
  await waitForSaved(page);
  return term;
}

/**
 * Дождаться, пока изменения прогресса лягут в IndexedDB. Экран меняется сразу, запись идёт следом:
 * перезагрузка в ту же миллисекунду обрывает транзакцию (так падал тест 7 в CI).
 */
export async function waitForSaved(page: Page): Promise<void> {
  await expect(page.locator('.app')).toHaveAttribute('data-unsaved', 'false');
}

/** id вопроса дня с экрана «Сегодня». */
export async function questionOfDayId(page: Page): Promise<string> {
  await open(page, '#/');
  const href = await page.getByTestId('qod-start').getAttribute('href');
  const id = decodeURIComponent((href ?? '').replace(/^#\/q\//, ''));
  expect(id).not.toBe('');
  return id;
}

export interface AnswerResult {
  questionId: string;
  hasSheet: boolean;
}

/**
 * Ответить на вопрос вслух: старт, несколько секунд записи (или только таймер), «Стоп», первый пункт чек-листа,
 * лист ответа, «Сохранить попытку».
 */
export async function answerQuestion(page: Page, questionId: string, { record = true, recordMs = 2500 } = {}): Promise<AnswerResult> {
  await open(page, `#/q/${encodeURIComponent(questionId)}`);
  const screen = page.getByTestId('question');
  await expect(screen).toHaveAttribute('data-phase', 'idle');
  // Флажки ищем по роли и подписи – так их находит и экранный диктор.
  if (!record) await page.getByRole('checkbox', { name: NO_RECORDING }).check();
  await page.getByTestId('answer-start').click();
  await expect(page.getByTestId('recording')).toBeVisible();
  if (record) await expect(page.getByTestId('level')).toBeVisible();
  await page.waitForTimeout(recordMs);
  await page.getByTestId('rec-stop').click();
  await expect(screen).toHaveAttribute('data-phase', 'review');
  if (record) await expect(page.getByTestId('playback')).toBeVisible();

  const hasSheet = (await page.getByTestId('checklist').count()) > 0;
  if (hasSheet) {
    const first = (await page.locator('[data-testid="checklist"] .check .en').first().innerText()).trim();
    const box = page.getByRole('checkbox', { name: first, exact: true });
    await box.check();
    await expect(page.getByTestId('coverage')).not.toHaveText('0 %');
    await page.getByTestId('reveal').click();
    await expect(page.getByTestId('sheet')).toBeVisible();
    // После листа ответа отметки зафиксированы.
    await expect(box).toBeDisabled();
    await expect(page.getByTestId('checklist-locked')).toBeVisible();
  } else {
    await expect(page.getByTestId('stub-after')).toBeVisible();
  }
  await page.getByTestId('save-attempt').click();
  await expect(page.getByTestId('saved')).toBeVisible();
  return { questionId, hasSheet };
}

/** Проиграть <audio> и убедиться, что звук идёт: время воспроизведения растёт. */
export async function expectPlays(page: Page, testId: string): Promise<void> {
  const audio = page.getByTestId(testId);
  await expect(audio).toBeVisible();
  await audio.evaluate(async (el: HTMLAudioElement) => {
    el.muted = true;
    await el.play();
  });
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime), { timeout: 10_000 }).toBeGreaterThan(0.2);
}
