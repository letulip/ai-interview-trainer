<script setup lang="ts">
import { computed } from 'vue';
import { STAGES } from '../core';
import type { Stage } from '../core';
import { STAGE_LABEL } from '../lib/format';

const props = defineProps<{ stages: Record<Stage, number>; legend?: boolean }>();

const total = computed(() => STAGES.reduce((n, s) => n + props.stages[s], 0));
// Отрисовываются только непустые стадии; «новое» – это фон полосы.
const parts = computed(() =>
  STAGES.filter((s) => s !== 'new' && props.stages[s] > 0).map((s) => ({ stage: s, width: `${(100 * props.stages[s]) / total.value}%` })),
);
const nonzero = computed(() => STAGES.filter((s) => props.stages[s] > 0));
const summary = computed(() => nonzero.value.map((s) => `${STAGE_LABEL[s]}: ${props.stages[s]}`).join(', '));
</script>

<template>
  <div>
    <div class="stagebar" role="img" :aria-label="total ? `Стадии понятий – ${summary}` : 'Понятий пока нет'">
      <span v-for="p in parts" :key="p.stage" :class="`stage-${p.stage}`" :style="{ width: p.width }" />
    </div>
    <div v-if="legend && total" class="legend">
      <span v-for="s in nonzero" :key="s" class="nowrap">
        <span class="dot" :class="`stage-${s}`" />{{ STAGE_LABEL[s] }} {{ stages[s] }}
      </span>
    </div>
  </div>
</template>
