<script setup lang="ts">
import { computed } from 'vue';
import { content } from '../content';
import type { Concept } from '../core';
import { LEVEL_LABEL } from '../lib/format';

// Шапка понятия: модуль, уровень, пометка «черновик», термин по-английски и русское название.
const props = defineProps<{ concept: Concept; small?: boolean }>();
const moduleTitle = computed(() => content.moduleById.get(props.concept.module)?.titleRu ?? props.concept.module);
</script>

<template>
  <div>
    <div class="eyebrow">
      <span>{{ moduleTitle }}</span>
      <span>{{ LEVEL_LABEL[concept.level] ?? `уровень ${concept.level}` }}</span>
      <span v-if="concept.status === 'draft'" class="badge draft" data-testid="badge-draft">черновик</span>
    </div>
    <h2 :class="small ? 'en-lead' : 'en-big'" class="term" lang="en" data-testid="concept-term">{{ concept.term }}</h2>
    <p v-if="concept.termRu" class="ru-inline">{{ concept.termRu }}</p>
  </div>
</template>

<style scoped>
.term {
  margin: 6px 0 2px;
}
.ru-inline {
  margin: 0;
}
</style>
