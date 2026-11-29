<script setup lang="ts">
import { computed } from 'vue';
import type { Question } from '../core';
import { questionState } from '../core';
import { relativeDay } from '../lib/format';
import { routeHash } from '../lib/routes';
import { progress } from '../lib/state';
import QuestionMeta from './QuestionMeta.vue';

// Строка вопроса в списках: текст, подпись, покрытие последней попытки и дата показа.
const props = defineProps<{ question: Question; today: string }>();

const state = computed(() => questionState(props.question, progress.value, props.today));
const note = computed(() => {
  const s = state.value;
  const parts: string[] = [];
  if (s.coverage) parts.push(`последняя попытка ${s.coverage.percent} %`);
  else if (s.attempts) parts.push(`попыток: ${s.attempts}`);
  if (s.due) parts.push(s.isDue ? 'пора повторить' : `показ ${relativeDay(props.today, s.due)}`);
  return parts.join(' · ');
});
</script>

<template>
  <a class="list-link" :href="routeHash({ name: 'question', id: question.id })" data-testid="question-row">
    <QuestionMeta :question="question" />
    <p class="q clamp-2" lang="en">{{ question.question }}</p>
    <p v-if="note" class="small" :class="state.isDue ? 'due' : 'muted'">{{ note }}</p>
  </a>
</template>

<style scoped>
.q {
  margin: 4px 0 0;
}
.small {
  margin: 4px 0 0;
}
.due {
  color: var(--warn);
  font-weight: 600;
}
</style>
