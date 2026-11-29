<script setup lang="ts">
import { computed } from 'vue';
import { content } from '../content';
import { mastery } from '../core';
import { count } from '../lib/format';
import { routeHash } from '../lib/routes';
import { clock, progress } from '../lib/state';
import StageBar from './StageBar.vue';

const rows = computed(() => mastery(content, progress.value, Math.max(clock.value, Date.now())));
const sets = computed(() => {
  const c = content.collections;
  const au55 = c.au55.reduce((n, ch) => n + ch.questions.length, 0);
  return [
    { id: 'au55' as const, title: '55 вопросов по Австралии', note: `${count(au55, ['вопрос', 'вопроса', 'вопросов'])} по главам гайда` },
    { id: 'base10' as const, title: 'Базовая десятка', note: `${count(c.baseTen.length, ['вопрос', 'вопроса', 'вопросов'])}, которые спрашивают везде` },
    { id: 'employer' as const, title: 'По типу работодателя', note: `${count(c.byEmployerType.length, ['группа', 'группы', 'групп'])}` },
  ];
});
</script>

<template>
  <section data-testid="map">
    <header class="screen-head">
      <h1>Карта</h1>
      <p class="muted">Двенадцать модулей: стадии понятий и состояние вопросов.</p>
    </header>

    <ol class="list modules">
      <li v-for="row in rows" :key="row.module.id" data-testid="module-row">
        <a class="list-link" :href="routeHash({ name: 'module', id: row.module.id })" :data-testid="`module-${row.module.id}`">
          <div class="row spread head">
            <span class="title">{{ row.module.order }}. {{ row.module.titleRu }}</span>
            <span v-if="row.writing" class="badge writing" data-testid="badge-writing">пишется</span>
          </div>
          <p v-if="row.module.title !== row.module.titleRu" class="small muted en-title" lang="en">{{ row.module.title }}</p>
          <StageBar v-if="row.concepts" :stages="row.stages" legend />
          <p v-else class="small muted">Понятий пока нет.</p>
          <p class="small qline">
            <span class="nowrap">Вопросы: {{ row.questions.withSheet }} с листом, {{ row.questions.stubs }} без листа</span> ·
            <span class="nowrap">отвечено {{ row.questions.answered }}</span>
            <template v-if="row.lastCoverage">
              · <span class="nowrap">последняя попытка {{ row.lastCoverage.percent }} %</span>
            </template>
            <template v-if="row.questions.due">
              · <span class="nowrap due">пора повторить: {{ row.questions.due }}</span>
            </template>
          </p>
        </a>
      </li>
    </ol>

    <h2 class="section-title">Подборки</h2>
    <ul class="list">
      <li v-for="s in sets" :key="s.id">
        <a class="list-link" :href="routeHash({ name: 'set', id: s.id })" :data-testid="`set-${s.id}`">
          <span class="title">{{ s.title }}</span>
          <p class="small muted">{{ s.note }}</p>
        </a>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.head {
  margin-bottom: 2px;
}
.en-title {
  margin: 0 0 8px;
}
.qline {
  margin: 8px 0 0;
  color: var(--muted);
}
.list-link p:last-child {
  margin-bottom: 0;
}
.due {
  color: var(--warn);
  font-weight: 600;
}
</style>
