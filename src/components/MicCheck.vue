<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from 'vue';
import { getMic, micErrorText, micInfo, Recording, unlockAudio } from '../lib/recorder';
import LevelMeter from './LevelMeter.vue';

// Проверка микрофона перед ответом – перенос english-karta/src/components/MicCheck.vue:
// уровень сигнала и пробная запись на 3 секунды с прослушиванием. Микрофон отпускает экран вопроса.
const status = ref<'idle' | 'asking' | 'ok' | 'denied'>('idle');
const error = ref('');
const label = ref('');
const testing = ref(false);
const playbackUrl = ref('');
const stream = shallowRef<MediaStream | null>(null);

async function enable() {
  unlockAudio();
  status.value = 'asking';
  try {
    stream.value = await getMic();
    label.value = micInfo(stream.value).label;
    status.value = 'ok';
  } catch (e) {
    error.value = micErrorText(e);
    status.value = 'denied';
  }
}

async function testRecord() {
  if (!stream.value) return;
  testing.value = true;
  try {
    const r = new Recording(stream.value);
    r.start();
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const blob = await r.stop();
    if (playbackUrl.value) URL.revokeObjectURL(playbackUrl.value);
    playbackUrl.value = URL.createObjectURL(blob);
  } catch (e) {
    error.value = `Пробная запись не вышла: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    testing.value = false;
  }
}

onBeforeUnmount(() => {
  if (playbackUrl.value) URL.revokeObjectURL(playbackUrl.value);
});
</script>

<template>
  <div class="stack-sm" data-testid="mic-check">
    <template v-if="status !== 'ok'">
      <p class="small muted">Скажите что-нибудь после включения: полоска уровня должна двигаться.</p>
      <button type="button" class="btn" :disabled="status === 'asking'" data-testid="mic-enable" @click="enable">Включить микрофон</button>
      <p v-if="status === 'denied'" class="small" role="alert">{{ error }}</p>
    </template>
    <template v-else>
      <p class="small">Микрофон: <strong>{{ label || 'по умолчанию' }}</strong></p>
      <LevelMeter v-if="stream" :stream="stream" />
      <button type="button" class="btn" :disabled="testing" @click="testRecord">
        {{ testing ? 'Записываю 3 секунды…' : 'Записать 3 секунды и послушать' }}
      </button>
      <audio v-if="playbackUrl" :src="playbackUrl" controls />
      <p v-if="error" class="small" role="alert">{{ error }}</p>
    </template>
  </div>
</template>
