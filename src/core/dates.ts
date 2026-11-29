// Даты – по часам устройства, а не по UTC: полночь UTC где-то в Азии – это уже утро.
// Время всегда приходит параметром; ядро само часы не читает.

/** Дата ГГГГ-ММ-ДД по местному времени устройства (как localDate в english-karta, но без чтения часов). */
export function localDate(now: number | Date): string {
  const d = typeof now === 'number' ? new Date(now) : now;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Строка – настоящая календарная дата ГГГГ-ММ-ДД. */
export function isLocalDate(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const m = DATE.exec(v);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/** Дата через `days` календарных дней. Считается по датам, а не по 24 часам, поэтому переход на летнее время не мешает. */
export function addDays(date: string, days: number): string {
  const t = new Date(utcMidnight(date) + days * 86_400_000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Сколько календарных дней от `from` до `to`: положительное, если `to` позже. */
export function daysBetween(from: string, to: string): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / 86_400_000);
}

function utcMidnight(date: string): number {
  const m = DATE.exec(date);
  if (!m) throw new Error(`Не дата ГГГГ-ММ-ДД: ${JSON.stringify(date)}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
