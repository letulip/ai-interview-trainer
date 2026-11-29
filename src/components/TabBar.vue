<script setup lang="ts">
import { computed } from 'vue';
import { route } from '../lib/router';
import { tabOf } from '../lib/routes';

const tab = computed(() => tabOf(route.value));
</script>

<template>
  <nav class="tabbar" aria-label="Разделы">
    <div class="tabbar-inner">
      <a class="brand" href="#/">Тренажёр к интервью</a>
      <a class="tab" href="#/" data-testid="tab-today" :aria-current="tab === 'today' ? 'page' : undefined">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" />
        </svg>
        Сегодня
      </a>
      <a class="tab" href="#/map" data-testid="tab-map" :aria-current="tab === 'map' ? 'page' : undefined">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
        </svg>
        Карта
      </a>
      <a class="tab" href="#/ref" data-testid="tab-ref" :aria-current="tab === 'ref' ? 'page' : undefined">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
          <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
          <path d="M9 8h7M9 11.5h5" />
        </svg>
        Справочник
      </a>
      <a class="tab" href="#/data" data-testid="tab-data" :aria-current="tab === 'data' ? 'page' : undefined">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
          <ellipse cx="12" cy="5.5" rx="7.5" ry="2.8" />
          <path d="M4.5 5.5v6.5c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V5.5" />
          <path d="M4.5 12v6.5c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V12" />
        </svg>
        Данные
      </a>
    </div>
  </nav>
</template>
