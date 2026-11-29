// Адреса экранов на location.hash. Чистые функции: разбор и сборка адреса, без DOM.

export type SetId = 'au55' | 'base10' | 'employer';
export const SET_IDS: readonly SetId[] = ['au55', 'base10', 'employer'];

export type Route =
  | { name: 'today' }
  | { name: 'map' }
  | { name: 'module'; id: string }
  | { name: 'set'; id: SetId }
  | { name: 'learn'; moduleId?: string }
  | { name: 'warmup' }
  | { name: 'question'; id: string }
  | { name: 'ref' }
  | { name: 'concept'; id: string }
  | { name: 'data' };

export type Tab = 'today' | 'map' | 'ref' | 'data';

function decode(part: string): string | null {
  try {
    const v = decodeURIComponent(part);
    return v ? v : null;
  } catch {
    return null;
  }
}

/** '#/map/rag' -> { name: 'module', id: 'rag' }. Непонятный адрес – «Сегодня». */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/^\/+/, '').replace(/\/+$/, '');
  const [head = '', rawArg, ...rest] = path.split('/');
  const arg = rawArg === undefined ? null : decode(rawArg);
  if (rest.length) return { name: 'today' };
  switch (head) {
    case '':
    case 'today':
      return { name: 'today' };
    case 'map':
      return arg ? { name: 'module', id: arg } : { name: 'map' };
    case 'sets':
      return arg && (SET_IDS as readonly string[]).includes(arg) ? { name: 'set', id: arg as SetId } : { name: 'map' };
    case 'learn':
      return arg ? { name: 'learn', moduleId: arg } : { name: 'learn' };
    case 'warmup':
      return { name: 'warmup' };
    case 'q':
      return arg ? { name: 'question', id: arg } : { name: 'today' };
    case 'ref':
      return { name: 'ref' };
    case 'c':
      return arg ? { name: 'concept', id: arg } : { name: 'ref' };
    case 'data':
      return { name: 'data' };
    default:
      return { name: 'today' };
  }
}

/** Адрес экрана: { name: 'question', id: 'au55.q09' } -> '#/q/au55.q09'. */
export function routeHash(r: Route): string {
  const enc = encodeURIComponent;
  switch (r.name) {
    case 'today':
      return '#/';
    case 'map':
      return '#/map';
    case 'module':
      return `#/map/${enc(r.id)}`;
    case 'set':
      return `#/sets/${r.id}`;
    case 'learn':
      return r.moduleId ? `#/learn/${enc(r.moduleId)}` : '#/learn';
    case 'warmup':
      return '#/warmup';
    case 'question':
      return `#/q/${enc(r.id)}`;
    case 'ref':
      return '#/ref';
    case 'concept':
      return `#/c/${enc(r.id)}`;
    case 'data':
      return '#/data';
  }
}

/** Экраны-сессии: без нижнего меню, с кнопкой «Выйти». */
export function isSessionRoute(r: Route): boolean {
  return r.name === 'learn' || r.name === 'warmup' || r.name === 'question';
}

/** Какая вкладка меню подсвечена. */
export function tabOf(r: Route): Tab {
  switch (r.name) {
    case 'map':
    case 'module':
    case 'set':
      return 'map';
    case 'ref':
    case 'concept':
      return 'ref';
    case 'data':
      return 'data';
    default:
      return 'today';
  }
}
