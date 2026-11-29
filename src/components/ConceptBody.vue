<script setup lang="ts">
import { computed } from 'vue';
import { content } from '../content';
import type { Concept } from '../core';
import { routeHash } from '../lib/routes';

// Содержимое понятия: что это, когда применять, чем платишь, пример, пояснение по-русски, связи и источники.
// В сессиях (links: false) связанные понятия – просто подписи, чтобы случайное нажатие не уводило с карточки.
const props = withDefaults(defineProps<{ concept: Concept; links?: boolean }>(), { links: true });

const related = computed(() =>
  (props.concept.related ?? []).flatMap((id) => {
    const c = content.conceptById.get(id);
    return c ? [{ id, term: c.term }] : [];
  }),
);
</script>

<template>
  <div class="stack concept-body">
    <div>
      <span class="field-label">Что это</span>
      <p class="en" lang="en">{{ concept.what }}</p>
    </div>
    <div>
      <span class="field-label">Когда применять</span>
      <p class="en" lang="en">{{ concept.when }}</p>
    </div>
    <div>
      <span class="field-label">Чем платишь</span>
      <p class="en" lang="en">{{ concept.cost }}</p>
    </div>
    <div v-if="concept.example">
      <span class="field-label">Пример</span>
      <p class="en" lang="en">{{ concept.example }}</p>
    </div>
    <p class="ru">{{ concept.ru }}</p>
    <div v-if="related.length">
      <span class="field-label">Связано</span>
      <div class="chips">
        <template v-if="links">
          <a v-for="r in related" :key="r.id" class="chip" lang="en" :href="routeHash({ name: 'concept', id: r.id })">{{ r.term }}</a>
        </template>
        <template v-else>
          <span v-for="r in related" :key="r.id" class="chip" lang="en">{{ r.term }}</span>
        </template>
      </div>
    </div>
    <div v-if="concept.refs?.length">
      <span class="field-label">Источники</span>
      <ul class="refs">
        <li v-for="ref in concept.refs" :key="ref.url">
          <a :href="ref.url" target="_blank" rel="noopener noreferrer" lang="en">{{ ref.title }}</a>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.concept-body p {
  margin: 0;
}
.concept-body > * + * {
  margin-top: 14px;
}
</style>
