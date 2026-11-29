<script setup lang="ts">
import { computed } from 'vue';
import { content } from '../content';
import type { SheetQuestion } from '../core';
import { routeHash } from '../lib/routes';

// Лист ответа: что уточнить, скелет, типичные промахи, встречные вопросы, код, что проверяют, понятия, источники.
// Чек-лист (mustInclude) показывает экран вопроса: по нему считается покрытие.
const props = withDefaults(defineProps<{ question: SheetQuestion; links?: boolean }>(), { links: true });

const concepts = computed(() =>
  props.question.concepts.flatMap((id) => {
    const c = content.conceptById.get(id);
    return c ? [{ id, term: c.term }] : [];
  }),
);
</script>

<template>
  <div class="sheet" data-testid="sheet">
    <section v-if="question.clarify.length">
      <h3 class="field-label">Что уточнить</h3>
      <ul class="en" lang="en">
        <li v-for="(c, i) in question.clarify" :key="i">{{ c }}</li>
      </ul>
    </section>

    <section v-if="question.outline.length">
      <h3 class="field-label">Скелет ответа</h3>
      <ol class="outline">
        <li v-for="(b, i) in question.outline" :key="i">
          <strong class="beat" lang="en">{{ b.beat }}</strong>
          <span class="en" lang="en">{{ b.say }}</span>
        </li>
      </ol>
    </section>

    <section v-if="question.commonMisses.length">
      <h3 class="field-label">Типичные промахи</h3>
      <ul class="en" lang="en">
        <li v-for="(m, i) in question.commonMisses" :key="i">{{ m }}</li>
      </ul>
    </section>

    <section v-if="question.followUps.length">
      <h3 class="field-label">Встречные вопросы</h3>
      <ul class="en" lang="en">
        <li v-for="(f, i) in question.followUps" :key="i">{{ f }}</li>
      </ul>
    </section>

    <section v-if="question.code?.length">
      <h3 class="field-label">Код</h3>
      <div v-for="(snippet, i) in question.code" :key="i" class="snippet">
        <div class="row spread small">
          <span lang="en">{{ snippet.title }}</span>
          <span class="badge">{{ snippet.lang }}</span>
        </div>
        <pre class="code" lang="en"><code>{{ snippet.code }}</code></pre>
      </div>
    </section>

    <section>
      <h3 class="field-label">Что проверяют</h3>
      <p class="ru">{{ question.ru }}</p>
    </section>

    <section v-if="concepts.length">
      <h3 class="field-label">Понятия</h3>
      <div class="chips">
        <template v-if="links">
          <a v-for="c in concepts" :key="c.id" class="chip" lang="en" :href="routeHash({ name: 'concept', id: c.id })">{{ c.term }}</a>
        </template>
        <template v-else>
          <span v-for="c in concepts" :key="c.id" class="chip" lang="en">{{ c.term }}</span>
        </template>
      </div>
    </section>

    <section v-if="question.refs.length">
      <h3 class="field-label">Источники</h3>
      <ul class="refs">
        <li v-for="ref in question.refs" :key="ref.url">
          <a :href="ref.url" target="_blank" rel="noopener noreferrer" lang="en">{{ ref.title }}</a>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.sheet > section + section {
  margin-top: 18px;
}
.sheet h3 {
  margin-bottom: 6px;
}
.sheet ul,
.sheet ol {
  margin: 0;
}
.outline {
  padding-left: 1.4em;
}
.outline li + li {
  margin-top: 10px;
}
.beat {
  display: block;
  font-size: 0.85rem;
  color: var(--muted);
  font-weight: 650;
}
.outline .en {
  display: block;
}
.snippet + .snippet {
  margin-top: 12px;
}
.snippet .row {
  margin-bottom: 6px;
}
</style>
