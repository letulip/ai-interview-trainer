<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { attemptAudio } from '../lib/state';

// Прослушивание записи из истории: Blob читается из IndexedDB только по нажатию.
const props = defineProps<{ id: string }>();

const url = ref('');
const state = ref<'idle' | 'loading' | 'missing'>('idle');

async function load() {
  state.value = 'loading';
  const blob = await attemptAudio(props.id).catch(() => undefined);
  if (!blob) {
    state.value = 'missing';
    return;
  }
  url.value = URL.createObjectURL(blob);
  state.value = 'idle';
}

onBeforeUnmount(() => {
  if (url.value) URL.revokeObjectURL(url.value);
});
</script>

<template>
  <audio v-if="url" :src="url" controls autoplay data-testid="attempt-audio" />
  <p v-else-if="state === 'missing'" class="small muted">Записи нет в этом браузере.</p>
  <button v-else type="button" class="btn" :disabled="state === 'loading'" data-testid="attempt-play" @click="load">Прослушать</button>
</template>
