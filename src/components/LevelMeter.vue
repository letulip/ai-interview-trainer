<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { levelMeter } from '../lib/recorder';

// Индикатор уровня: видно, что микрофон слышит. Свой компонент – перерисовка каждый кадр не трогает экран вокруг.
const props = defineProps<{ stream: MediaStream }>();
const level = ref(0);
let stop: (() => void) | null = null;
onMounted(() => {
  // Пик держится и плавно спадает: полоска не мигает между словами.
  stop = levelMeter(props.stream, (v) => (level.value = Math.max(v, level.value * 0.92)));
});
onBeforeUnmount(() => stop?.());
</script>

<template>
  <div class="meter" data-testid="level" aria-hidden="true"><span :style="{ width: `${Math.round(level * 100)}%` }" /></div>
</template>
