/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';

// Собранная страница обращается только к своему адресу: ответы и записи не уходят с устройства (APP-STAGE2, раздел 8).
// Политика – мета-тегом и только в сборке: на GitHub Pages заголовки не настраиваются, а dev-серверу Vite строгая
// политика мешает. media-src blob: – чтобы прослушать только что сделанную запись; worker-src и manifest-src – для PWA.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "font-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

const ROOT = dirname(fileURLToPath(import.meta.url));
const APP_VERSION = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

// Service worker со списком файлов сборки (APP-STAGE2, раздел 9). После записи сборки: все файлы dist/ – в список
// для кэша, хэш их содержимого – в версию кэша. Изменился любой файл – изменился sw.js, и браузер видит новую версию.
function serviceWorker(): Plugin {
  let outDir = '';
  return {
    name: 'ait-sw',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      if (!existsSync(join(outDir, 'index.html'))) return;
      const files = filesUnder(outDir)
        .map((f) => relative(outDir, f).split(sep).join('/'))
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map') && !f.endsWith('.DS_Store'))
        .sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update('\0').update(readFileSync(join(outDir, f))).update('\0');
      const version = hash.digest('hex').slice(0, 16);
      const assets = ['./', ...files.map((f) => `./${f}`)];
      const template = readFileSync(join(ROOT, 'src/pwa/sw.js'), 'utf8');
      const sw = template.replace("'__AIT_VERSION__'", JSON.stringify(version)).replace('__AIT_ASSETS__', JSON.stringify(assets, null, 2));
      if (sw.includes('__AIT_')) throw new Error('src/pwa/sw.js: не подставлены версия или список файлов');
      writeFileSync(join(outDir, 'sw.js'), sw);
    },
  };
}

// База пути: для GitHub Pages – /ai-interview-trainer/ (её ставят npm run build:pages и npm run preview),
// для разработки и обычной сборки – /.
export default defineConfig({
  base: process.env.VITE_BASE || '/',
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  build: {
    rollupOptions: {
      output: {
        // Контент – отдельным файлом: правка карточек не меняет код приложения и наоборот, обновление качает меньше.
        manualChunks: (id) => (id.includes('/content/') && id.endsWith('.json') ? 'content' : undefined),
      },
    },
    // Весь контент – в сборке, это по задумке (офлайн, без запросов к серверу); предупреждение о размере ни к чему.
    chunkSizeWarningLimit: 2048,
  },
  plugins: [
    vue(),
    {
      name: 'ait-csp',
      apply: 'build',
      transformIndexHtml: (html) => html.replace('<!-- csp -->', `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
    },
    serviceWorker(),
  ],
  test: {
    environment: 'happy-dom',
    include: ['tests/unit/**/*.test.ts'],
    // Даты в ядре – по часам устройства. Тесты идут в поясе UTC+8 без летнего времени, чтобы разница с UTC была видна
    // и результат не зависел от машины, на которой их запускают.
    env: { TZ: 'Asia/Makassar' },
  },
});
