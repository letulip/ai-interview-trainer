<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import type { Grade } from '../core';
import ThumbBar from './ThumbBar.vue';

// Самооценка: «Не знал», «Забыл», «Знал» – клавиши 1, 2, 3.
// Кнопки появляются на месте «Показать ответ»: первые 250 мс они не нажимаются, чтобы двойной тап по «Показать ответ»
// не поставил оценку вслепую. Клавиатуры это не касается – её обрабатывает экран.
const emit = defineEmits<{ grade: [grade: Grade] }>();

const armed = ref(false);
let timer = 0;
onMounted(() => {
  timer = window.setTimeout(() => (armed.value = true), 250);
});
onBeforeUnmount(() => clearTimeout(timer));

function pick(e: MouseEvent, grade: Grade) {
  // Кнопка исчезнет вместе с карточкой; фокус не должен остаться на ней и поймать следующий пробел.
  (e.currentTarget as HTMLElement | null)?.blur();
  emit('grade', grade);
}
</script>

<template>
  <ThumbBar>
    <button type="button" class="btn grade-no arming" :disabled="!armed" data-testid="grade-no" @click="pick($event, 'no')">
      Не знал <span class="key">1</span>
    </button>
    <button type="button" class="btn grade-forgot arming" :disabled="!armed" data-testid="grade-forgot" @click="pick($event, 'forgot')">
      Забыл <span class="key">2</span>
    </button>
    <button type="button" class="btn grade-yes arming" :disabled="!armed" data-testid="grade-yes" @click="pick($event, 'yes')">
      Знал <span class="key">3</span>
    </button>
  </ThumbBar>
</template>

<style scoped>
.btn.arming:disabled {
  opacity: 1;
  cursor: default;
}
</style>
