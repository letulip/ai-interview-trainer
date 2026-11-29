// Service worker тренажёра. Это шаблон: сборка (плагин ait-sw в vite.config.ts) подставляет версию и список
// файлов сборки и кладёт результат в dist/sw.js. В разработке worker не регистрируется.
//
// – install: все файлы сборки – в кэш ait-<версия>. Новая версия сама не включается: она ждёт,
//   пока страница не попросит (SKIP_WAITING) по кнопке «Есть обновление».
// – activate: старые кэши ait-* удаляются, недостающие файлы сборки докачиваются.
// – fetch: только GET своего адреса. Переходы по страницам – закэшированная index.html (приложение на hash-адресах,
//   других страниц нет), файлы сборки – из кэша, остальное – из сети.
// – Кэш чинит себя сам. Хранилище кэшей общее для всех сайтов letulip.github.io, и чужой service worker может
//   удалить наш кэш целиком. Поэтому промах по файлу сборки идёт в сеть, ответ кладётся обратно в кэш,
//   а при каждом переходе по странице недостающие файлы докачиваются в фоне.
// – В кэш попадает только то, что подходит под адрес: свой ответ 200 без перенаправления, а тип содержимого – тот,
//   что ждёт файл (никакой HTML-заглушки «страница не найдена» под адресом скрипта). index.html кладётся, только
//   если ссылается на файлы этой же сборки: страница от новой сборки – забота нового service worker.
// Прогресс живёт в IndexedDB: обновление кэша его не трогает.

const VERSION = '__AIT_VERSION__';
const ASSETS = __AIT_ASSETS__;
const CACHE = `ait-${VERSION}`;
const SHELL = './index.html';
const PRECACHED = new Set(ASSETS.map((path) => new URL(path, self.location.href).href));
const SHELL_URL = new URL(SHELL, self.location.href).href;
const SCOPE_URL = new URL('./', self.location.href).href;

// cache: 'reload' – мимо HTTP-кэша браузера: иначе в новый кэш может попасть старая index.html.
const fresh = (url) => new Request(url, { cache: 'reload' });

/** Адрес страницы приложения (index.html или корень). */
function isPage(url) {
  return url === SHELL_URL || url === SCOPE_URL || new URL(url).pathname.endsWith('.html');
}

/** Какой тип содержимого ждёт файл по своему адресу; null – любой, кроме HTML. */
function expectedType(url) {
  const path = new URL(url).pathname;
  if (isPage(url)) return /text\/html/;
  if (/\.m?js$/.test(path)) return /javascript|ecmascript/;
  if (path.endsWith('.css')) return /text\/css/;
  if (path.endsWith('.png')) return /image\/png/;
  if (path.endsWith('.svg')) return /image\/svg\+xml/;
  if (path.endsWith('.webmanifest') || path.endsWith('.json')) return /json|manifest/;
  return null;
}

/** Ответ годится в кэш под этим адресом: свой, 200, без перенаправления, нужного типа. */
function fits(url, res) {
  if (!res || !res.ok || res.type !== 'basic' || res.redirected) return false;
  const type = (res.headers.get('content-type') || '').toLowerCase();
  const expected = expectedType(url);
  if (expected) return expected.test(type);
  return !type.includes('text/html');
}

/** index.html этой сборки: все её ссылки на assets/ – из нашего списка. Иначе это страница другой сборки. */
function ownShell(html) {
  const refs = [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map((m) => new URL(m[1], self.location.href).href);
  return refs.length > 0 && refs.every((href) => PRECACHED.has(href));
}

/** Ответ можно класть в кэш под этим адресом: подходит по типу, а страница – от этой же сборки. */
async function acceptable(url, res) {
  if (!fits(url, res)) return false;
  return isPage(url) ? ownShell(await res.clone().text()) : true;
}

/** Положить ответ в кэш, если он подходит. Возвращает ответ для страницы – подошёл он или нет. */
async function store(cache, url, res) {
  if (await acceptable(url, res)) await cache.put(url, res.clone()).catch(() => undefined);
  return res;
}

/** Докачать файлы сборки, которых нет в кэше. Без сети – тихо ничего не делает. */
async function heal() {
  const cache = await caches.open(CACHE);
  const missing = [];
  for (const url of PRECACHED) if (!(await cache.match(url, { ignoreVary: true }))) missing.push(url);
  await Promise.all(missing.map((url) => fetch(fresh(url)).then((res) => store(cache, url, res)).catch(() => undefined)));
}

/** Файл сборки: из кэша; нет там – из сети, и подходящий ответ – обратно в кэш. */
async function precached(url, request) {
  const cache = await caches.open(CACHE);
  // ignoreVary: сервер отвечает с Vary: Origin (vite preview) или Vary: Accept-Encoding (GitHub Pages), а запрос
  // модуля из страницы несёт Origin, которого не было при записи в кэш. Список файлов точный – сверять заголовки незачем.
  const hit = await cache.match(url, { ignoreVary: true });
  if (hit) return hit;
  return store(cache, url, await fetch(request));
}

self.addEventListener('install', (event) => {
  // Не addAll: каждый ответ проверяется так же, как при починке. Что-то не подошло – версия не ставится,
  // остаётся прежняя.
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(
        ASSETS.map(async (path) => {
          const url = new URL(path, self.location.href).href;
          const res = await fetch(fresh(url));
          if (!(await acceptable(url, res))) throw new Error(`не тот ответ для ${url}`);
          await cache.put(url, res);
        }),
      ),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('ait-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => heal().catch(() => undefined))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // Страница – всегда index.html; заодно проверяем, всё ли из сборки на месте.
    event.respondWith(precached(SHELL_URL, fresh(SHELL_URL)).catch(() => fetch(req)));
    event.waitUntil(heal().catch(() => undefined));
    return;
  }

  url.search = '';
  url.hash = '';
  if (PRECACHED.has(url.href)) {
    event.respondWith(precached(url.href, req));
    return;
  }
  // Не из сборки – как есть, из сети.
});
