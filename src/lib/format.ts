// Подписи и форматирование для экранов: по-русски, только короткое тире.

import { daysBetween } from '../core';
import type { ConceptLevel, EmployerType, Evidence, Hub, PersonalLevel, QuestionKind, QuestionStatus, Stage } from '../core';

/** Русское множественное число: plural(3, ['карточка', 'карточки', 'карточек']) -> 'карточки'. */
export function plural(n: number, forms: readonly [string, string, string]): string {
  const m10 = Math.abs(n) % 10;
  const m100 = Math.abs(n) % 100;
  if (m10 === 1 && m100 !== 11) return forms[0];
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return forms[1];
  return forms[2];
}

/** «3 карточки». */
export const count = (n: number, forms: readonly [string, string, string]) => `${n} ${plural(n, forms)}`;

/** Секундомер: 4:05, 12:00, 1:02:03. */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

const DAY_MONTH = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
const WEEKDAY_DAY_MONTH = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
const DATE_TIME = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const FULL_DATE = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

/** Местная дата ГГГГ-ММ-ДД -> полдень этого дня: так перевод часов не сдвигает день. */
function noonOf(date: string): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12);
}

/** «2 декабря». */
export const dayMonth = (date: string) => DAY_MONTH.format(noonOf(date));
/** «воскресенье, 29 ноября». */
export const weekdayDayMonth = (now: number) => WEEKDAY_DAY_MONTH.format(new Date(now));
/** «29 ноября, 10:30». */
export const dateTime = (ms: number) => DATE_TIME.format(new Date(ms));
/** «29 ноября 2026 г.». */
export const fullDate = (ms: number) => FULL_DATE.format(new Date(ms));

/** Через сколько дней дата: «сегодня», «завтра», «через 3 дня», «вчера», «2 дня назад». */
export function relativeDay(today: string, date: string): string {
  const n = daysBetween(today, date);
  if (n === 0) return 'сегодня';
  if (n === 1) return 'завтра';
  if (n === -1) return 'вчера';
  if (n > 1) return `через ${count(n, ['день', 'дня', 'дней'])}`;
  return `${count(-n, ['день', 'дня', 'дней'])} назад`;
}

export const KIND_LABEL: Record<QuestionKind, string> = {
  concept: 'объяснить',
  design: 'дизайн системы',
  coding: 'код',
  case: 'разбор',
  behavioural: 'о себе',
};

export const EVIDENCE_LABEL: Record<Evidence, string> = {
  reported: 'со слов кандидата',
  vendor: 'со слов рекрутёра',
  posting: 'из вакансии',
  practice: 'практика автора',
  own: 'наш вопрос',
};

export const HUB_LABEL: Record<Hub, string> = {
  sydney: 'Сидней',
  melbourne: 'Мельбурн',
  brisbane: 'Брисбен',
  perth: 'Перт',
  adelaide: 'Аделаида',
  canberra: 'Канберра',
  core: 'Общие вопросы',
};

export const EMPLOYER_LABEL: Record<EmployerType, string> = {
  product: 'Продуктовые компании',
  startup: 'ИИ-стартапы',
  enterprise: 'Банки и крупные компании',
  government: 'Государство и оборона',
  any: 'Любой работодатель',
};

export const STAGE_LABEL: Record<Stage, string> = {
  new: 'новое',
  learning: 'учу',
  working: 'в работе',
  known: 'знаю',
  gold: 'золото',
};

export const LEVEL_LABEL: Record<ConceptLevel, string> = { 1: 'словарь', 2: 'рабочий уровень', 3: 'уровень senior' };

export const QUESTION_STATUS_LABEL: Record<QuestionStatus, string> = { stub: 'лист пишется', draft: 'черновик', verified: 'проверено' };

export const PERSONAL_LEVEL_LABEL: Record<PersonalLevel, string> = { done: 'делал', partial: 'делал частично', none: 'не делал' };

export const minutesLabel = (m: number) => count(m, ['минута', 'минуты', 'минут']);

/** Текст для поиска: нижний регистр, ё как е. */
export const normalizeSearch = (s: string) => s.toLowerCase().replace(/ё/g, 'е');

/** Размер файла: «12 КБ», «3,4 МБ», «1,2 ГБ». */
export function fileSize(bytes: number): string {
  const KB = 1024;
  const MB = KB * 1024;
  const GB = MB * 1024;
  const one = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: n < 10 ? 1 : 0 });
  if (bytes >= GB) return `${one(bytes / GB)} ГБ`;
  if (bytes >= MB) return `${one(bytes / MB)} МБ`;
  return `${Math.max(1, Math.round(bytes / KB))} КБ`;
}
