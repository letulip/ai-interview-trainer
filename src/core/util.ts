// Мелкие помощники ядра. Ключи прогресса и личного слоя приходят из файлов, поэтому записи читаются
// только по собственным ключам: id вроде "constructor" не должен находить свойство прототипа.

export type Dict<T> = Record<string, T>;

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Значение записи по собственному ключу или undefined. */
export function own<T>(rec: Readonly<Dict<T>>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(rec, key) ? rec[key] : undefined;
}

/** Копия записи с новым значением по ключу; undefined удаляет ключ. Исходная запись не меняется. */
export function withKey<T>(rec: Readonly<Dict<T>>, key: string, value: T | undefined): Dict<T> {
  const entries = Object.entries(rec).filter(([k]) => k !== key);
  if (value !== undefined) entries.push([key, value]);
  return Object.fromEntries(entries);
}

/** Глубокая копия JSON-данных. */
export function cloneJson<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
