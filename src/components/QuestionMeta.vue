<script setup lang="ts">
import { computed } from 'vue';
import { content } from '../content';
import type { Question } from '../core';
import { EVIDENCE_LABEL, HUB_LABEL, KIND_LABEL, minutesLabel } from '../lib/format';

// Подпись вопроса: модуль, вид, длина ответа, происхождение, источник, работодатель, пометки статуса.
const props = withDefaults(defineProps<{ question: Question; full?: boolean }>(), { full: false });

const moduleTitle = computed(() => content.moduleById.get(props.question.module)?.titleRu ?? props.question.module);
// Источник с номером – «au55 Q46»; у своих вопросов номера нет, а «наш вопрос» уже сказано происхождением.
const source = computed(() => {
  const s = props.question.source;
  return s?.ref ? `${s.id} ${s.ref}` : '';
});
const employer = computed(() => [props.question.employer, props.question.role].filter(Boolean).join(', '));
</script>

<template>
  <div class="eyebrow">
    <span>{{ moduleTitle }}</span>
    <span>{{ KIND_LABEL[question.kind] ?? question.kind }}</span>
    <span class="nowrap">{{ minutesLabel(question.minutes) }}</span>
    <span v-if="question.status === 'stub'" class="badge" data-testid="badge-stub">лист пишется</span>
    <span v-else-if="question.status === 'draft'" class="badge draft" data-testid="badge-draft">черновик</span>
    <template v-if="full">
      <span>{{ EVIDENCE_LABEL[question.evidence] ?? question.evidence }}</span>
      <span v-if="source" class="nowrap">{{ source }}</span>
      <span v-if="employer">{{ employer }}<template v-if="question.year">, {{ question.year }}</template></span>
      <span v-if="question.hub">{{ HUB_LABEL[question.hub] }}</span>
      <span v-if="question.reconstructed" class="badge">формулировка восстановлена</span>
    </template>
  </div>
</template>
