<script setup lang="ts">
import { computed } from 'vue';
import { content } from '../content';
import { localDate } from '../core';
import type { Question } from '../core';
import { EMPLOYER_LABEL, HUB_LABEL } from '../lib/format';
import type { SetId } from '../lib/routes';
import { clock } from '../lib/state';
import QuestionRow from './QuestionRow.vue';

// Подборки поперёк модулей: «55 вопросов по Австралии» по главам, «Базовая десятка», по типу работодателя.
const props = defineProps<{ id: SetId }>();

const today = computed(() => localDate(Math.max(clock.value, Date.now())));

const view = computed<{ title: string; intro: string; groups: { key: string; title: string; questions: Question[] }[] }>(() => {
  const c = content.collections;
  if (props.id === 'au55') {
    return {
      title: '55 вопросов по Австралии',
      intro: 'Вопросы гайда Australia AI Engineering Interview Insider 2027 – по главам. Формулировки пересказаны своими словами.',
      groups: c.au55.map((ch) => ({ key: ch.hub ?? 'none', title: ch.hub ? HUB_LABEL[ch.hub] : 'Без главы', questions: ch.questions })),
    };
  }
  if (props.id === 'base10') {
    return {
      title: 'Базовая десятка',
      intro: 'Вопросы 46–55 гайда: базовый набор, который встречается почти на каждом интервью.',
      groups: [{ key: 'all', title: '', questions: c.baseTen }],
    };
  }
  return {
    title: 'По типу работодателя',
    intro: 'Одни и те же темы спрашивают по-разному в стартапе, банке и государстве.',
    groups: c.byEmployerType.map((g) => ({ key: g.employerType, title: EMPLOYER_LABEL[g.employerType], questions: g.questions })),
  };
});
</script>

<template>
  <section data-testid="collection">
    <a class="btn ghost back" href="#/map">← Карта</a>
    <header class="screen-head">
      <h1>{{ view.title }}</h1>
      <p class="muted">{{ view.intro }}</p>
    </header>
    <p v-if="!view.groups.length || view.groups.every((g) => !g.questions.length)" class="muted">В контенте пока нет таких вопросов.</p>
    <template v-for="g in view.groups" :key="g.key">
      <h2 v-if="g.title" class="section-title">{{ g.title }} · {{ g.questions.length }}</h2>
      <ul class="list">
        <li v-for="q in g.questions" :key="q.id">
          <QuestionRow :question="q" :today="today" />
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
.back {
  margin: -6px 0 4px -10px;
}
</style>
