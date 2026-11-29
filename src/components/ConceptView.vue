<script setup lang="ts">
import { computed } from 'vue';
import { content } from '../content';
import { cardOf, conceptStage, hasSheet, isStarted, localDate, SCHEDULE_GATE } from '../core';
import type { Form } from '../core';
import { relativeDay, STAGE_LABEL } from '../lib/format';
import { backOr } from '../lib/router';
import { routeHash } from '../lib/routes';
import { clock, progress } from '../lib/state';
import ConceptBody from './ConceptBody.vue';
import ConceptHead from './ConceptHead.vue';

const props = defineProps<{ id: string }>();

const concept = computed(() => content.conceptById.get(props.id) ?? null);
const now = computed(() => Math.max(clock.value, Date.now()));
const started = computed(() => !!concept.value && isStarted(progress.value, concept.value.id));
const card = computed(() => (concept.value ? cardOf(progress.value, concept.value.id) : null));
const stage = computed(() => (concept.value ? conceptStage(progress.value, concept.value.id) : 'new'));
// Вопросы, ответ на которые стоит на этом понятии.
const usedIn = computed(() => content.questions.filter((q) => hasSheet(q) && q.concepts.includes(props.id)));

function formLine(f: Form): string {
  if (f.lvl < SCHEDULE_GATE) return `уровень ${f.lvl} – в разминке, пока не дойдёт до ${SCHEDULE_GATE}`;
  if (!f.due || f.due <= now.value) return `уровень ${f.lvl} – пора повторить`;
  return `уровень ${f.lvl} – повтор ${relativeDay(localDate(now.value), localDate(f.due))}`;
}
</script>

<template>
  <section v-if="concept" data-testid="concept">
    <button type="button" class="btn ghost back" @click="backOr({ name: 'ref' })">← Назад</button>
    <article class="card">
      <ConceptHead :concept="concept" />
      <div class="scenario">
        <span class="field-label">Ситуация</span>
        <p class="en" lang="en">{{ concept.scenario }}</p>
      </div>
      <ConceptBody :concept="concept" class="body" />
    </article>

    <h2 class="section-title">Освоение</h2>
    <div class="card stack-sm">
      <p class="nomargin">
        Стадия: <strong>{{ STAGE_LABEL[stage] }}</strong>
      </p>
      <template v-if="started && card">
        <p class="small nomargin">Термин → объяснение: {{ formLine(card.fwd) }}.</p>
        <p class="small nomargin">Ситуация → приём: {{ formLine(card.rev) }}.</p>
      </template>
      <p v-else class="small muted nomargin">Ещё не начато: понятие придёт в порции новых.</p>
    </div>

    <template v-if="usedIn.length">
      <h2 class="section-title">Встречается в вопросах</h2>
      <ul class="list">
        <li v-for="q in usedIn" :key="q.id">
          <a class="list-link" :href="routeHash({ name: 'question', id: q.id })">
            <span class="clamp-2" lang="en">{{ q.question }}</span>
          </a>
        </li>
      </ul>
    </template>
  </section>
  <section v-else>
    <h1>Понятие не найдено</h1>
    <p><a href="#/ref">В справочник</a></p>
  </section>
</template>

<style scoped>
.back {
  margin: -6px 0 4px -10px;
}
.scenario {
  margin-top: 14px;
}
.scenario p {
  margin: 0;
}
.body {
  margin-top: 14px;
}
.nomargin {
  margin: 0;
}
</style>
