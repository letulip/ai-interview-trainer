<script setup lang="ts">
import { computed, watch } from 'vue';
import CollectionView from './components/CollectionView.vue';
import ConceptView from './components/ConceptView.vue';
import ConfirmDialog from './components/ConfirmDialog.vue';
import DataView from './components/DataView.vue';
import LearnView from './components/LearnView.vue';
import MapView from './components/MapView.vue';
import ModuleView from './components/ModuleView.vue';
import QuestionView from './components/QuestionView.vue';
import ReferenceView from './components/ReferenceView.vue';
import TabBar from './components/TabBar.vue';
import TodayView from './components/TodayView.vue';
import WarmupView from './components/WarmupView.vue';
import { applyUpdate, updatedElsewhere, updateReady } from './lib/pwa';
import { route } from './lib/router';
import { isSessionRoute, routeHash } from './lib/routes';
import { flushAndWait, progress, status } from './lib/state';
import { applyTheme } from './lib/theme';

const session = computed(() => isSessionRoute(route.value));
const viewKey = computed(() => routeHash(route.value));

watch(
  () => progress.value.settings.theme,
  (theme) => applyTheme(theme),
  { immediate: true },
);

function update() {
  void applyUpdate(flushAndWait);
}

async function reload() {
  await flushAndWait().catch(() => undefined);
  location.reload();
}
</script>

<template>
  <div class="app" :class="{ session }" :data-unsaved="status.unsaved ? 'true' : 'false'">
    <div v-if="updatedElsewhere" class="banner update" role="alert" data-testid="updated-elsewhere">
      <div class="banner-inner">
        <span>Приложение обновлено в другом окне – перезагрузите эту вкладку.</span>
        <button type="button" class="btn primary" @click="reload">Перезагрузить</button>
      </div>
    </div>
    <div v-else-if="updateReady" class="banner update" role="status" data-testid="update-banner">
      <div class="banner-inner">
        <span>Есть обновление</span>
        <button type="button" class="btn primary" data-testid="update-apply" @click="update">Обновить</button>
      </div>
    </div>
    <div v-if="status.notice" class="banner warn" role="status" data-testid="notice">
      <div class="banner-inner">
        <span>{{ status.notice }}</span>
        <button type="button" class="btn ghost" @click="status.notice = ''">Понятно</button>
      </div>
    </div>
    <div v-if="status.storageWarning" class="banner warn" role="alert" data-testid="storage-warning">
      <div class="banner-inner">{{ status.storageWarning }}</div>
    </div>
    <div v-if="status.locked" class="banner danger" role="alert">
      <div class="banner-inner">{{ status.locked }} Пока приложение не обновлено, новый прогресс не сохраняется.</div>
    </div>
    <div v-if="status.saveError" class="banner danger" role="alert">
      <div class="banner-inner">{{ status.saveError }}</div>
    </div>

    <TabBar v-if="!session" />

    <main class="page">
      <p v-if="!status.ready" class="muted" role="status">Загрузка…</p>
      <div v-else-if="status.fatal" class="card danger" role="alert">{{ status.fatal }}</div>
      <template v-else>
        <TodayView v-if="route.name === 'today'" :key="viewKey" />
        <MapView v-else-if="route.name === 'map'" :key="viewKey" />
        <ModuleView v-else-if="route.name === 'module'" :id="route.id" :key="viewKey" />
        <CollectionView v-else-if="route.name === 'set'" :id="route.id" :key="viewKey" />
        <LearnView v-else-if="route.name === 'learn'" :module-id="route.moduleId" :key="viewKey" />
        <WarmupView v-else-if="route.name === 'warmup'" :key="viewKey" />
        <QuestionView v-else-if="route.name === 'question'" :id="route.id" :key="viewKey" />
        <ReferenceView v-else-if="route.name === 'ref'" :key="viewKey" />
        <ConceptView v-else-if="route.name === 'concept'" :id="route.id" :key="viewKey" />
        <DataView v-else-if="route.name === 'data'" :key="viewKey" />
      </template>
    </main>

    <ConfirmDialog />
  </div>
</template>
