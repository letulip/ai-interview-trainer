// Регистрация service worker (public-файл sw.js генерирует сборка, см. vite.config.ts и src/pwa/sw.js).
// Отдельный модуль, а не встроенный скрипт: CSP запрещает встроенные скрипты.
// Новая версия приложения ставится в фоне и ждёт; экран показывает «Есть обновление», по нажатию –
// прогресс дописывается в IndexedDB, ждущий worker активируется, страница перезагружается.

import { ref } from 'vue';

export const updateReady = ref(false);
/** Новую версию включили в другом окне: эта вкладка работает на старом коде и должна перезагрузиться. */
export const updatedElsewhere = ref(false);

let registration: ServiceWorkerRegistration | null = null;
let reloading = false;
let lastCheck = 0;
const CHECK_EVERY_MS = 30 * 60 * 1000;

function watchInstalling(worker: ServiceWorker | null): void {
  if (!worker) return;
  worker.addEventListener('statechange', () => {
    // Первая установка (страницей ещё никто не управляет) – не обновление.
    if (worker.state === 'installed' && navigator.serviceWorker.controller) updateReady.value = true;
  });
}

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const base = import.meta.env.BASE_URL;
  navigator.serviceWorker
    .register(`${base}sw.js`, { scope: base })
    .then((reg) => {
      registration = reg;
      lastCheck = Date.now();
      if (reg.waiting && navigator.serviceWorker.controller) updateReady.value = true;
      watchInstalling(reg.installing);
      reg.addEventListener('updatefound', () => watchInstalling(reg.installing));
    })
    .catch(() => undefined);

  // Первая установка тоже меняет controller (clients.claim) – это не обновление.
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) location.reload();
    else if (hadController) {
      updateReady.value = false;
      updatedElsewhere.value = true;
    }
    hadController = true;
  });

  // Приложение может жить открытым днями: при возвращении на вкладку изредка проверяем, нет ли новой версии.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !registration) return;
    if (Date.now() - lastCheck < CHECK_EVERY_MS) return;
    lastCheck = Date.now();
    void registration.update().catch(() => undefined);
  });
}

/** «Обновить»: сначала дописать прогресс, затем активировать ждущую версию. */
export async function applyUpdate(beforeReload: () => Promise<void>): Promise<void> {
  await beforeReload().catch(() => undefined);
  const waiting = registration?.waiting;
  if (!waiting) {
    location.reload();
    return;
  }
  reloading = true;
  waiting.postMessage({ type: 'SKIP_WAITING' });
}
