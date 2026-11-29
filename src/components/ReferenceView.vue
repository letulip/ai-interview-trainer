<script lang="ts">
import { reactive } from 'vue';

// Поиск и фильтры живут, пока открыта вкладка: из карточки понятия назад – к тому же списку.
const filters = reactive({
  type: 'all' as 'all' | 'concepts' | 'questions',
  query: '',
  module: '',
  level: '',
  kind: '',
  evidence: '',
  status: '',
});
</script>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { content } from '../content';
import { CONCEPT_LEVELS, conceptStage, EVIDENCE, KINDS, localDate } from '../core';
import type { Concept, Question } from '../core';
import { EVIDENCE_LABEL, KIND_LABEL, LEVEL_LABEL, normalizeSearch, STAGE_LABEL } from '../lib/format';
import { routeHash } from '../lib/routes';
import { clock, progress } from '../lib/state';
import QuestionRow from './QuestionRow.vue';

const PAGE = 50;
const showAllConcepts = ref(false);
const showAllQuestions = ref(false);
const today = computed(() => localDate(Math.max(clock.value, Date.now())));

// Текст для поиска считается один раз: контент в сборке не меняется.
const conceptText = new Map<string, string>(
  content.concepts.map((c) => [c.id, normalizeSearch([c.term, c.termRu, c.what, c.when, c.cost, c.scenario, c.example, c.ru].filter(Boolean).join('\n'))]),
);
const questionText = new Map<string, string>(
  content.questions.map((q) => [
    q.id,
    normalizeSearch([q.id, q.question, q.questionRu, q.employer, q.role, 'ru' in q ? q.ru : ''].filter(Boolean).join('\n')),
  ]),
);

const words = computed(() => normalizeSearch(filters.query).split(/\s+/).filter(Boolean));
const matches = (text: string | undefined) => words.value.every((w) => (text ?? '').includes(w));

// Уровень – только у понятий; вид и происхождение – только у вопросов: такой фильтр прячет другой вид карточек.
const conceptsOn = computed(() => filters.type !== 'questions' && !filters.kind && !filters.evidence && filters.status !== 'stub');
const questionsOn = computed(() => filters.type !== 'concepts' && !filters.level);

const concepts = computed<Concept[]>(() =>
  conceptsOn.value
    ? content.concepts.filter(
        (c) =>
          (!filters.module || c.module === filters.module) &&
          (!filters.level || String(c.level) === filters.level) &&
          (!filters.status || c.status === filters.status) &&
          matches(conceptText.get(c.id)),
      )
    : [],
);
const questions = computed<Question[]>(() =>
  questionsOn.value
    ? content.questions.filter(
        (q) =>
          (!filters.module || q.module === filters.module) &&
          (!filters.kind || q.kind === filters.kind) &&
          (!filters.evidence || q.evidence === filters.evidence) &&
          (!filters.status || q.status === filters.status) &&
          matches(questionText.get(q.id)),
      )
    : [],
);
const shownConcepts = computed(() => (showAllConcepts.value ? concepts.value : concepts.value.slice(0, PAGE)));
const shownQuestions = computed(() => (showAllQuestions.value ? questions.value : questions.value.slice(0, PAGE)));
const anyFilter = computed(() => !!(filters.query || filters.module || filters.level || filters.kind || filters.evidence || filters.status));

function reset() {
  Object.assign(filters, { query: '', module: '', level: '', kind: '', evidence: '', status: '' });
}
</script>

<template>
  <section data-testid="reference">
    <header class="screen-head">
      <h1>Справочник</h1>
      <p class="muted">Все понятия и вопросы: поиск по тексту на обоих языках.</p>
    </header>

    <div class="stack-sm">
      <input v-model="filters.query" type="search" placeholder="Поиск по тексту" aria-label="Поиск" data-testid="ref-search" />
      <div class="segmented" role="group" aria-label="Что показывать">
        <button type="button" :aria-pressed="filters.type === 'all'" @click="filters.type = 'all'">Всё</button>
        <button type="button" :aria-pressed="filters.type === 'concepts'" @click="filters.type = 'concepts'">Понятия</button>
        <button type="button" :aria-pressed="filters.type === 'questions'" @click="filters.type = 'questions'">Вопросы</button>
      </div>
      <div class="filters">
        <select v-model="filters.module" aria-label="Модуль" data-testid="ref-module">
          <option value="">Все модули</option>
          <option v-for="m in content.modules" :key="m.id" :value="m.id">{{ m.order }}. {{ m.titleRu }}</option>
        </select>
        <select v-model="filters.status" aria-label="Статус">
          <option value="">Любой статус</option>
          <option value="stub">Лист пишется</option>
          <option value="draft">Черновик</option>
          <option value="verified">Проверено</option>
        </select>
        <select v-model="filters.level" aria-label="Уровень понятия">
          <option value="">Уровень понятия</option>
          <option v-for="l in CONCEPT_LEVELS" :key="l" :value="String(l)">{{ l }} – {{ LEVEL_LABEL[l] }}</option>
        </select>
        <select v-model="filters.kind" aria-label="Вид вопроса">
          <option value="">Вид вопроса</option>
          <option v-for="k in KINDS" :key="k" :value="k">{{ KIND_LABEL[k] }}</option>
        </select>
        <select v-model="filters.evidence" aria-label="Происхождение вопроса">
          <option value="">Происхождение</option>
          <option v-for="e in EVIDENCE" :key="e" :value="e">{{ EVIDENCE_LABEL[e] }}</option>
        </select>
        <button v-if="anyFilter" type="button" class="btn ghost" @click="reset">Сбросить</button>
      </div>
    </div>

    <template v-if="conceptsOn">
      <h2 class="section-title">Понятия · {{ concepts.length }}</h2>
      <p v-if="!concepts.length" class="muted">Ничего не нашлось.</p>
      <ul class="list">
        <li v-for="c in shownConcepts" :key="c.id">
          <a class="list-link" :href="routeHash({ name: 'concept', id: c.id })" data-testid="concept-row">
            <div class="eyebrow">
              <span>{{ content.moduleById.get(c.module)?.titleRu }}</span>
              <span>уровень {{ c.level }}</span>
              <span v-if="c.status === 'draft'" class="badge draft">черновик</span>
              <span v-if="conceptStage(progress, c.id) !== 'new'" class="badge">{{ STAGE_LABEL[conceptStage(progress, c.id)] }}</span>
            </div>
            <span class="title" lang="en">{{ c.term }}</span>
            <span v-if="c.termRu" class="small muted"> · {{ c.termRu }}</span>
          </a>
        </li>
      </ul>
      <button v-if="concepts.length > shownConcepts.length" type="button" class="btn block more" @click="showAllConcepts = true">
        Показать все {{ concepts.length }}
      </button>
    </template>

    <template v-if="questionsOn">
      <h2 class="section-title">Вопросы · {{ questions.length }}</h2>
      <p v-if="!questions.length" class="muted">Ничего не нашлось.</p>
      <ul class="list">
        <li v-for="q in shownQuestions" :key="q.id">
          <QuestionRow :question="q" :today="today" />
        </li>
      </ul>
      <button v-if="questions.length > shownQuestions.length" type="button" class="btn block more" @click="showAllQuestions = true">
        Показать все {{ questions.length }}
      </button>
    </template>
  </section>
</template>

<style scoped>
.filters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.filters select {
  min-width: 0;
}
.more {
  margin-top: 10px;
}
@media (min-width: 768px) {
  .filters {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
