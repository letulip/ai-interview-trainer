import { defineConfig, devices } from '@playwright/test';

// Сквозные тесты идут на сборке для GitHub Pages (база /ai-interview-trainer/), которую отдаёт vite preview:
// так проверяются CSP, service worker и пути ровно как на сайте. Chromium с поддельным микрофоном: он «слышит» тон.
// Сборка – в отдельную папку .e2e-pages, чтобы не трогать dist/; порт свой, чтобы не мешать npm run preview.
const PORT = 5192;
const BASE = '/ai-interview-trainer/';
const BASE_URL = `http://localhost:${PORT}${BASE}`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    permissions: ['microphone'],
    launchOptions: {
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
    },
  },
  webServer: {
    command: `VITE_BASE=${BASE} npx vite build --outDir .e2e-pages --emptyOutDir && VITE_BASE=${BASE} npx vite preview --outDir .e2e-pages --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
