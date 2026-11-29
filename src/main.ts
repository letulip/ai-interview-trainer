import { createApp } from 'vue';
import App from './App.vue';
import { registerServiceWorker } from './lib/pwa';
import { initApp } from './lib/state';
import './styles/base.css';

// Прогресс читается из IndexedDB до первого экрана; пока читается, App показывает «Загрузка…».
createApp(App).mount('#app');
void initApp();
registerServiceWorker();
