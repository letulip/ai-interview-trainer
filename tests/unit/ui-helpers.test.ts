// Помощники интерфейса: адреса экранов, подписи и даты, имя попытки, клавиши кликера.
import { describe, expect, it } from 'vitest';
import { attemptId, parseAttempt, SAFE_ID, sortAttempts } from '../../src/lib/attempts';
import type { AttemptRecord } from '../../src/lib/attempts';
import { clock, count, dayMonth, fileSize, plural, relativeDay } from '../../src/lib/format';
import { sevenDayCapRisk } from '../../src/lib/platform';
import { clickerKey } from '../../src/lib/keys';
import { isSessionRoute, parseRoute, routeHash, tabOf } from '../../src/lib/routes';
import type { Route } from '../../src/lib/routes';
import { at } from './helpers';

describe('адреса экранов', () => {
  const routes: Route[] = [
    { name: 'today' },
    { name: 'map' },
    { name: 'module', id: 'au-rules' },
    { name: 'set', id: 'au55' },
    { name: 'set', id: 'base10' },
    { name: 'set', id: 'employer' },
    { name: 'learn' },
    { name: 'learn', moduleId: 'rag' },
    { name: 'warmup' },
    { name: 'question', id: 'au55.q09' },
    { name: 'question', id: 'own.structured-output' },
    { name: 'ref' },
    { name: 'concept', id: 'rag.reciprocal-rank-fusion' },
    { name: 'data' },
  ];

  it('туда и обратно', () => {
    for (const r of routes) expect(parseRoute(routeHash(r))).toEqual(r);
  });

  it('пустой и непонятный адрес – «Сегодня»', () => {
    expect(parseRoute('')).toEqual({ name: 'today' });
    expect(parseRoute('#')).toEqual({ name: 'today' });
    expect(parseRoute('#/nope')).toEqual({ name: 'today' });
    expect(parseRoute('#/q/a/b')).toEqual({ name: 'today' });
    expect(parseRoute('#/q/%E0%A4%A')).toEqual({ name: 'today' });
    expect(parseRoute('#/sets/unknown')).toEqual({ name: 'map' });
    expect(parseRoute('#/map/')).toEqual({ name: 'map' });
  });

  it('сессии без меню и подсветка вкладки', () => {
    expect(routes.filter(isSessionRoute).map((r) => r.name)).toEqual(['learn', 'learn', 'warmup', 'question', 'question']);
    expect(tabOf({ name: 'module', id: 'rag' })).toBe('map');
    expect(tabOf({ name: 'concept', id: 'x' })).toBe('ref');
    expect(tabOf({ name: 'data' })).toBe('data');
    expect(tabOf({ name: 'warmup' })).toBe('today');
  });
});

describe('подписи', () => {
  it('множественное число', () => {
    const forms = ['карточка', 'карточки', 'карточек'] as const;
    expect([0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111].map((n) => plural(n, forms))).toEqual([
      'карточек',
      'карточка',
      'карточки',
      'карточки',
      'карточек',
      'карточек',
      'карточек',
      'карточек',
      'карточка',
      'карточки',
      'карточек',
      'карточка',
      'карточек',
    ]);
    expect(count(3, forms)).toBe('3 карточки');
  });

  it('секундомер', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(4_999)).toBe('0:04');
    expect(clock(65_000)).toBe('1:05');
    expect(clock(35 * 60_000)).toBe('35:00');
    expect(clock(3_723_000)).toBe('1:02:03');
    expect(clock(-5)).toBe('0:00');
  });

  it('даты – по-русски и относительно сегодня', () => {
    expect(dayMonth('2026-12-02')).toBe('2 декабря');
    expect(relativeDay('2026-11-29', '2026-11-29')).toBe('сегодня');
    expect(relativeDay('2026-11-29', '2026-11-30')).toBe('завтра');
    expect(relativeDay('2026-11-29', '2026-12-02')).toBe('через 3 дня');
    expect(relativeDay('2026-11-29', '2026-12-29')).toBe('через 30 дней');
    expect(relativeDay('2026-11-29', '2026-11-28')).toBe('вчера');
    expect(relativeDay('2026-11-29', '2026-11-24')).toBe('5 дней назад');
  });
});

describe('размер файла и предупреждение для Safari', () => {
  it('КБ, МБ, ГБ по-русски', () => {
    expect(fileSize(10)).toBe('1 КБ');
    expect(fileSize(40 * 1024)).toBe('40 КБ');
    expect(fileSize(3.45 * 1024 * 1024)).toBe('3,5 МБ');
    expect(fileSize(120 * 1024 * 1024)).toBe('120 МБ');
    expect(fileSize(1.25 * 1024 * 1024 * 1024)).toBe('1,3 ГБ');
  });

  it('семидневное удаление данных: Safari и iPhone, но не установленное приложение и не Chrome', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    const macSafari = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
    const macChrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
    const android = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
    expect(sevenDayCapRisk(iphone, false)).toBe(true);
    expect(sevenDayCapRisk(iphone, true)).toBe(false);
    expect(sevenDayCapRisk(macSafari, false)).toBe(true);
    expect(sevenDayCapRisk(macChrome, false)).toBe(false);
    expect(sevenDayCapRisk(android, false)).toBe(false);
  });
});

describe('попытка', () => {
  it('id – по местному времени начала, повтор – с суффиксом, имя файла безопасно', () => {
    const t = at('2026-11-29', 7, 5) + 9_000; // 07:05:09 по местному времени, по UTC ещё 28 ноября
    const id = attemptId('au55.q09', t);
    expect(id).toBe('20261129-070509-au55.q09');
    expect(SAFE_ID.test(id)).toBe(true);
    expect(attemptId('au55.q09', t, new Set([id]))).toBe(`${id}-2`);
    expect(attemptId('au55.q09', t, new Set([id, `${id}-2`]))).toBe(`${id}-3`);
  });

  it('небезопасные имена не проходят', () => {
    for (const bad of ['', '.', '..', '../x', 'a/b', 'a..b', 'a b', '.hidden', 'x/']) expect(SAFE_ID.test(bad)).toBe(false);
  });

  it('разбор записи из архива и порядок истории', () => {
    expect(parseAttempt({ id: 'x', questionId: 'q', startedAt: 1 }, 'y')).toBeNull();
    expect(parseAttempt([], 'x')).toBeNull();
    const a = parseAttempt({ id: 'a', questionId: 'q', startedAt: 1 }, 'a') as AttemptRecord;
    const b = { ...a, id: 'b', startedAt: 2 };
    expect(sortAttempts([a, b]).map((x) => x.id)).toEqual(['b', 'a']);
  });
});

describe('клавиши кликера', () => {
  const press = (key: string, target: EventTarget = document.body, init: KeyboardEventInit = {}) => {
    let result: ReturnType<typeof clickerKey> = null;
    const listener = (e: Event) => (result = clickerKey(e as KeyboardEvent));
    document.addEventListener('keydown', listener);
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
    document.removeEventListener('keydown', listener);
    return result;
  };

  it('пробел и Enter – перевернуть, 1, 2, 3 – оценка, Esc – выйти', () => {
    expect(press(' ')).toEqual({ kind: 'flip' });
    expect(press('Enter')).toEqual({ kind: 'flip' });
    expect(press('1')).toEqual({ kind: 'grade', grade: 'no' });
    expect(press('2')).toEqual({ kind: 'grade', grade: 'forgot' });
    expect(press('3')).toEqual({ kind: 'grade', grade: 'yes' });
    expect(press('Escape')).toEqual({ kind: 'exit' });
    expect(press('4')).toBeNull();
  });

  it('пробел на кнопке в фокусе – нажатие кнопки, а цифры работают', () => {
    const button = document.createElement('button');
    document.body.append(button);
    expect(press(' ', button)).toBeNull();
    expect(press('3', button)).toEqual({ kind: 'grade', grade: 'yes' });
    button.remove();
  });

  it('ввод текста и сочетания клавиш не перехватываются', () => {
    const input = document.createElement('input');
    document.body.append(input);
    expect(press('3', input)).toBeNull();
    expect(press(' ', input)).toBeNull();
    input.remove();
    expect(press('3', document.body, { ctrlKey: true })).toBeNull();
    expect(press(' ', document.body, { repeat: true })).toBeNull();
  });
});
