<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { clock } from '../lib/format';

// Обратный отсчёт. С overrun после нуля показывает перерасход красным («+0:12») и идёт дальше;
// без overrun на нуле сообщает expire. Свои часы – чтобы раз в четверть секунды перерисовывался только он.
const props = defineProps<{ startedAt: number; durationMs: number; overrun?: boolean }>();
const emit = defineEmits<{ expire: [] }>();

const now = ref(Date.now());
let fired = false;
const timer = window.setInterval(() => {
  now.value = Date.now();
  if (!props.overrun && !fired && now.value - props.startedAt >= props.durationMs) {
    fired = true;
    emit('expire');
  }
}, 250);
onBeforeUnmount(() => clearInterval(timer));

const left = computed(() => props.durationMs - (now.value - props.startedAt));
const over = computed(() => props.overrun && left.value < 0);
const label = computed(() => (over.value ? `+${clock(-left.value)}` : clock(Math.max(0, left.value) + 999)));
const elapsed = computed(() => clock(now.value - props.startedAt));
</script>

<template>
  <div>
    <div class="timer" :class="{ over }" role="timer" data-testid="timer">{{ label }}</div>
    <slot :elapsed="elapsed" :over="over" />
  </div>
</template>
