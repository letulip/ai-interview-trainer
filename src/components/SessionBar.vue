<script setup lang="ts">
// Полоса над экраном-сессией: что идёт («Разминка · 3 из 20») и «Выйти».
defineProps<{ label: string }>();
const emit = defineEmits<{ exit: [] }>();
</script>

<template>
  <div class="sessionbar">
    <span class="label" data-testid="session-label">{{ label }}</span>
    <button type="button" class="btn ghost" data-testid="exit" @click="emit('exit')">Выйти</button>
  </div>
</template>
