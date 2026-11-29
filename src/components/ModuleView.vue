<script setup lang="ts">
import { computed } from 'vue';
import { content } from '../content';
import { conceptStage, localDate, moduleMastery, newConcepts } from '../core';
import { count, STAGE_LABEL } from '../lib/format';
import { go } from '../lib/router';
import { routeHash } from '../lib/routes';
import { clock, progress } from '../lib/state';
import QuestionRow from './QuestionRow.vue';
import StageBar from './StageBar.vue';

const props = defineProps<{ id: string }>();

const mod = computed(() => content.moduleById.get(props.id) ?? null);
const now = computed(() => Math.max(clock.value, Date.now()));
const stats = computed(() => (mod.value ? moduleMastery(mod.value, progress.value, now.value) : null));
const fresh = computed(() => (mod.value ? newConcepts(content, progress.value, { moduleId: mod.value.id, limit: Infinity }).length : 0));
const today = computed(() => localDate(now.value));
</script>

<template>
  <section v-if="mod && stats" data-testid="module">
    <a class="btn ghost back" href="#/map">← Карта</a>
    <header class="screen-head">
      <div class="eyebrow">
        <span>Модуль {{ mod.order }} · волна {{ mod.wave }}</span>
        <span v-if="mod.writing" class="badge writing">пишется</span>
      </div>
      <h1>{{ mod.titleRu }}</h1>
      <p v-if="mod.title !== mod.titleRu" class="muted" lang="en">{{ mod.title }}</p>
      <p>{{ mod.summaryRu }}</p>
    </header>

    <div class="card stack-sm">
      <StageBar :stages="stats.stages" legend />
      <p class="small muted">
        {{ count(stats.concepts, ['понятие', 'понятия', 'понятий']) }} ·
        вопросов {{ stats.questions.total }}, с листом {{ stats.questions.withSheet }}, отвечено {{ stats.questions.answered }}<template
          v-if="stats.avgCoverage !== null"
        >
          · среднее покрытие {{ stats.avgCoverage }} %</template
        >
      </p>
      <button
        type="button"
        class="btn primary block"
        :disabled="!fresh"
        data-testid="learn-module"
        @click="go({ name: 'learn', moduleId: mod.id })"
      >
        {{ fresh ? 'Учить новые из этого модуля' : mod.writing ? 'Понятий пока нет – модуль пишется' : 'Новых понятий нет' }}
      </button>
      <p v-if="fresh" class="small muted center">Не начато: {{ fresh }}, за раз – {{ Math.min(fresh, progress.settings.newBatch) }}.</p>
    </div>

    <template v-if="mod.concepts.length">
      <h2 class="section-title">Понятия</h2>
      <ul class="list">
        <li v-for="c in mod.concepts" :key="c.id">
          <a class="list-link concept-link" :href="routeHash({ name: 'concept', id: c.id })">
            <span class="grow">
              <span class="title" lang="en">{{ c.term }}</span>
              <span v-if="c.termRu" class="small muted"> · {{ c.termRu }}</span>
            </span>
            <span class="row nowrap">
              <span v-if="c.status === 'draft'" class="badge draft">черновик</span>
              <span class="badge" :class="`stage-chip stage-chip-${conceptStage(progress, c.id)}`">{{ STAGE_LABEL[conceptStage(progress, c.id)] }}</span>
            </span>
          </a>
        </li>
      </ul>
    </template>

    <h2 class="section-title">Вопросы</h2>
    <ul class="list">
      <li v-for="q in mod.questions" :key="q.id">
        <QuestionRow :question="q" :today="today" />
      </li>
    </ul>
  </section>
  <section v-else>
    <h1>Модуль не найден</h1>
    <p><a href="#/map">На карту</a></p>
  </section>
</template>

<style scoped>
.back {
  margin: -6px 0 4px -10px;
}
.center {
  text-align: center;
  margin: 0;
}
.concept-link {
  display: flex;
  align-items: center;
  gap: 10px;
}
.stage-chip-learning {
  background: var(--stage-learning);
  color: var(--ink);
}
.stage-chip-working {
  background: var(--stage-working);
  color: var(--ink);
}
.stage-chip-known {
  background: var(--stage-known);
  color: var(--accent-ink);
}
.stage-chip-gold {
  background: var(--stage-gold);
  color: #1a1408;
}
</style>
