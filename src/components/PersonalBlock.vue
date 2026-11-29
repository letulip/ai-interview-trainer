<script setup lang="ts">
import type { PersonalView } from '../core';
import { PERSONAL_LEVEL_LABEL } from '../lib/format';

// Личный слой одного вопроса: что есть у владельца, пробелы, честная фраза, истории. Показывается только после ответа.
defineProps<{ view: PersonalView }>();
</script>

<template>
  <section class="card personal" data-testid="personal">
    <div class="row spread">
      <h3 class="field-label">Личный слой</h3>
      <span v-if="view.entry.level" class="badge" :class="view.entry.level === 'done' ? 'ok' : view.entry.level === 'none' ? 'bad' : 'draft'">
        {{ PERSONAL_LEVEL_LABEL[view.entry.level] }}
      </span>
    </div>

    <div v-if="view.entry.have?.length">
      <span class="field-label">Что есть</span>
      <ul>
        <li v-for="(h, i) in view.entry.have" :key="i">{{ h }}</li>
      </ul>
    </div>
    <div v-if="view.entry.gaps?.length">
      <span class="field-label">Пробелы</span>
      <ul>
        <li v-for="(g, i) in view.entry.gaps" :key="i">{{ g }}</li>
      </ul>
    </div>
    <div v-if="view.entry.gapPhrase">
      <span class="field-label">Честная фраза</span>
      <p class="en" lang="en">{{ view.entry.gapPhrase }}</p>
    </div>
    <div v-for="s in view.stories" :key="s.id" class="story">
      <span class="field-label">История</span>
      <p class="story-title">{{ s.title }}</p>
      <dl>
        <template v-if="s.situation"><dt>Ситуация</dt><dd>{{ s.situation }}</dd></template>
        <template v-if="s.task"><dt>Задача</dt><dd>{{ s.task }}</dd></template>
        <template v-if="s.action"><dt>Действия</dt><dd>{{ s.action }}</dd></template>
        <template v-if="s.result"><dt>Результат</dt><dd>{{ s.result }}</dd></template>
      </dl>
    </div>
    <div v-if="view.entry.askRu?.length">
      <span class="field-label">Уточнить у себя</span>
      <ul>
        <li v-for="(a, i) in view.entry.askRu" :key="i">{{ a }}</li>
      </ul>
    </div>
    <p v-if="view.entry.sourceRu" class="small muted">Откуда: {{ view.entry.sourceRu }}</p>
  </section>
</template>

<style scoped>
.personal {
  border-left: 4px solid var(--accent);
}
.personal > * + * {
  margin-top: 12px;
}
.personal h3 {
  margin: 0;
}
.personal ul {
  margin: 0;
}
.story-title {
  font-weight: 600;
  margin: 0 0 4px;
}
dl {
  margin: 0;
}
dt {
  font-size: 0.8rem;
  color: var(--muted);
  font-weight: 650;
  margin-top: 6px;
}
dd {
  margin: 0;
}
</style>
