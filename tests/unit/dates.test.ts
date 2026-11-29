import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isLocalDate, localDate } from '../../src/core/dates';
import { seedFrom, seededRandom, shuffle } from '../../src/core/random';
import { at } from './helpers';

describe('даты по часам устройства', () => {
  it('тесты идут в поясе UTC+8: иначе проверка «не UTC» ничего не проверяет', () => {
    expect(new Date(at('2026-11-29', 10)).getTimezoneOffset()).toBe(-480);
  });

  it('localDate берёт местную дату, а не дату UTC', () => {
    // 23:30 UTC 28 ноября – это 07:30 29 ноября в UTC+8.
    const t = Date.UTC(2026, 10, 28, 23, 30);
    expect(new Date(t).toISOString().slice(0, 10)).toBe('2026-11-28');
    expect(localDate(t)).toBe('2026-11-29');
    expect(localDate(new Date(t))).toBe('2026-11-29');
    expect(localDate(at('2026-11-29', 0, 5))).toBe('2026-11-29');
    expect(localDate(at('2026-11-29', 23, 55))).toBe('2026-11-29');
  });

  it('addDays и daysBetween считают календарные дни', () => {
    expect(addDays('2026-11-29', 1)).toBe('2026-11-30');
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-11-29', 30)).toBe('2026-12-29');
    expect(daysBetween('2026-11-29', '2026-12-29')).toBe(30);
    expect(daysBetween('2026-12-29', '2026-11-29')).toBe(-30);
    expect(daysBetween('2026-11-29', '2026-11-29')).toBe(0);
  });

  it('addDays не зависит от перехода на летнее время', () => {
    // В Сиднее 4 октября 2026 года часы переводят вперёд: сутки короче 24 часов. Дата всё равно сдвигается на один день.
    expect(addDays('2026-10-03', 1)).toBe('2026-10-04');
    expect(addDays('2026-10-04', 1)).toBe('2026-10-05');
  });

  it('isLocalDate принимает только настоящие даты ГГГГ-ММ-ДД', () => {
    expect(isLocalDate('2026-11-29')).toBe(true);
    expect(isLocalDate('2026-02-30')).toBe(false);
    expect(isLocalDate('2026-1-5')).toBe(false);
    expect(isLocalDate(20261129)).toBe(false);
    expect(() => addDays('завтра', 1)).toThrow();
  });
});

describe('случайность с зерном', () => {
  const items = Array.from({ length: 20 }, (_, i) => i);

  it('одно зерно – один порядок; это перестановка, исходный массив не тронут', () => {
    const a = shuffle(items, 42);
    expect(shuffle(items, 42)).toEqual(a);
    expect([...a].sort((x, y) => x - y)).toEqual(items);
    expect(items).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });

  it('разные зёрна дают разный порядок', () => {
    expect(shuffle(items, 1)).not.toEqual(shuffle(items, 2));
    expect(shuffle(items, 1)).not.toEqual(items);
  });

  it('генератор выдаёт числа в [0, 1), зерно из строки стабильно', () => {
    const next = seededRandom(7);
    for (let i = 0; i < 1000; i += 1) {
      const x = next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
    expect(seedFrom('2026-11-29')).toBe(seedFrom('2026-11-29'));
    expect(seedFrom('2026-11-29')).not.toBe(seedFrom('2026-11-30'));
    expect(shuffle([], 3)).toEqual([]);
  });
});
