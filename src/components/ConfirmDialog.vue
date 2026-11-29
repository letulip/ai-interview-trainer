<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { dialog } from '../lib/dialog';

// Диалог подтверждения внутри приложения. Esc и щелчок мимо – «Отмена».
const okBtn = ref<HTMLButtonElement>();
const cancelBtn = ref<HTMLButtonElement>();
let returnFocus: HTMLElement | null = null;

watch(dialog, async (open, prev) => {
  if (open && !prev) returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (open) {
    await nextTick();
    (open.danger ? cancelBtn.value : okBtn.value)?.focus();
  } else if (prev) {
    returnFocus?.focus?.();
    returnFocus = null;
  }
});

// Esc – «Отмена»; Tab и Shift+Tab ходят только между кнопками диалога, а не по экрану за ним.
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault();
    dialog.value?.resolve(false);
    return;
  }
  if (e.key !== 'Tab') return;
  const order = [cancelBtn.value, okBtn.value].filter((b): b is HTMLButtonElement => !!b);
  if (!order.length) return;
  e.preventDefault();
  const at = order.indexOf(document.activeElement as HTMLButtonElement);
  const next = e.shiftKey ? (at <= 0 ? order.length - 1 : at - 1) : (at + 1) % order.length;
  order[next]?.focus();
}
</script>

<template>
  <div v-if="dialog" class="dialog-backdrop" @click.self="dialog.resolve(false)" @keydown="onKey">
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" data-testid="dialog">
      <h2 id="dialog-title">{{ dialog.title }}</h2>
      <p v-for="(line, i) in dialog.lines ?? []" :key="i" class="dialog-line">{{ line }}</p>
      <div class="actions">
        <button ref="cancelBtn" type="button" class="btn" data-testid="dialog-cancel" @click="dialog.resolve(false)">
          {{ dialog.cancel ?? 'Отмена' }}
        </button>
        <button
          ref="okBtn"
          type="button"
          class="btn"
          :class="dialog.danger ? 'danger solid' : 'primary'"
          data-testid="dialog-ok"
          @click="dialog.resolve(true)"
        >
          {{ dialog.ok }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dialog-line {
  margin: 0 0 6px;
}
</style>
