// Маленький роутер на location.hash: текущий экран, переходы, «Выйти» назад по истории,
// защита от ухода с несохранённой попытки и память прокрутки списков.
//
// У каждой записи истории – номер в history.state.idx. По нему видно, есть ли куда вернуться внутри приложения,
// и в какую сторону ушёл владелец: «назад», «вперёд» или по ссылке. Если уход надо подтвердить, роутер сначала
// возвращается на место тем же шагом в обратную сторону (history.go) – записи истории не переписываются, и после
// «Остаться» кнопки «назад» и «вперёд» ведут туда же, куда вели.

import { shallowRef } from 'vue';
import { parseRoute, routeHash } from './routes';
import type { Route } from './routes';

export const route = shallowRef<Route>(parseRoute(location.hash));

type Guard = () => Promise<boolean>;

/** Номер записи, на которой стоит текущий экран: позиция в истории вкладки, считая от входа в приложение. */
let currentIdx = typeof history.state?.idx === 'number' ? (history.state.idx as number) : 1;
if (typeof history.state?.idx !== 'number') history.replaceState({ ...(history.state ?? {}), idx: currentIdx }, '');
let currentHash = location.hash || '#/';

let guard: Guard | null = null;
/** Ждём hashchange от собственного возврата на место: его не обрабатываем. */
let reverting: (() => void) | null = null;
const scrollByHash = new Map<string, number>();

/** Пока стоит защита, уход с экрана спрашивает подтверждение. null – снять. */
export function setLeaveGuard(fn: Guard | null): void {
  guard = fn;
}

export function go(r: Route): void {
  const hash = routeHash(r);
  if (hash === (location.hash || '#/')) return;
  location.hash = hash;
}

/** Назад по истории, если пришли сюда из приложения; иначе – на запасной экран. */
export function backOr(fallback: Route): void {
  if (currentIdx > 1) history.back();
  else go(fallback);
}

function applyRoute(hash: string, idx: number): void {
  scrollByHash.set(currentHash, window.scrollY);
  currentHash = hash;
  currentIdx = idx;
  route.value = parseRoute(hash);
  const y = scrollByHash.get(hash) ?? 0;
  // Экран отрисуется в следующем кадре; прокрутку ставим после него.
  requestAnimationFrame(() => window.scrollTo(0, y));
}

window.addEventListener('hashchange', () => {
  let st = history.state as { idx?: unknown } | null;
  if (typeof st?.idx !== 'number') {
    // Новая запись (ссылка или location.hash) встаёт сразу за текущей: записи «вперёд» браузер при этом отбросил.
    history.replaceState({ ...(st ?? {}), idx: currentIdx + 1 }, '');
    st = history.state as { idx: number };
  }
  const idx = st.idx as number;
  const target = location.hash || '#/';

  if (reverting) {
    // Это наш возврат на место после попытки уйти.
    const done = reverting;
    reverting = null;
    currentIdx = idx;
    done();
    return;
  }
  if (!guard) {
    applyRoute(target, idx);
    return;
  }

  const check = guard;
  const delta = idx - currentIdx;
  if (delta === 0) {
    // Адрес сменили без новой записи (location.replace): вернуть адрес на место, а при уходе – поставить новый.
    history.replaceState(history.state, '', currentHash);
    void check().then((leave) => {
      if (!leave) return;
      if (guard === check) guard = null;
      history.replaceState(history.state, '', target);
      applyRoute(target, idx);
    });
    return;
  }
  // Уход надо подтвердить: сначала вернуться на место тем же шагом в обратную сторону.
  const back = new Promise<void>((resolve) => (reverting = resolve));
  history.go(-delta);
  void Promise.all([check(), back]).then(([leave]) => {
    if (!leave) return;
    if (guard === check) guard = null;
    // Защиты больше нет – повторяем тот же шаг, теперь экран сменится.
    history.go(delta);
  });
});
