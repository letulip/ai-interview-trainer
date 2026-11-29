<script setup lang="ts">
import { computed, ref } from 'vue';
import { content } from '../content';
import { gradeConcept, newConcepts } from '../core';
import type { Concept, Grade } from '../core';
import { count } from '../lib/format';
import { useClickerKeys } from '../lib/keys';
import { backOr, go } from '../lib/router';
import { progress, update } from '../lib/state';
import ConceptBody from './ConceptBody.vue';
import ConceptHead from './ConceptHead.vue';
import GradeButtons from './GradeButtons.vue';
import SessionBar from './SessionBar.vue';
import ThumbBar from './ThumbBar.vue';

// «Новые понятия»: карточка целиком, сразу за ней – проверка стороной «термин» с самооценкой.
// Порция считается один раз при входе: оценённое понятие начато и в следующую порцию уже не попадёт.
const props = defineProps<{ moduleId?: string }>();

const batch: Concept[] = newConcepts(content, progress.value, props.moduleId ? { moduleId: props.moduleId } : {});
const moduleTitle = props.moduleId ? (content.moduleById.get(props.moduleId)?.titleRu ?? props.moduleId) : '';

const index = ref(0);
const phase = ref<'intro' | 'check' | 'flipped'>('intro');
const started = ref(0);
const hint = ref('');

const concept = computed<Concept | null>(() => batch[index.value] ?? null);
const label = computed(() => {
  const head = moduleTitle ? `Новые понятия · ${moduleTitle}` : 'Новые понятия';
  return concept.value ? `${head} · ${index.value + 1} из ${batch.length}` : head;
});

function top() {
  window.scrollTo(0, 0);
}

function advance() {
  if (!concept.value) return;
  if (phase.value === 'intro') phase.value = 'check';
  else if (phase.value === 'check') phase.value = 'flipped';
  top();
}

function grade(g: Grade) {
  const c = concept.value;
  if (!c || phase.value !== 'flipped') return;
  const now = Date.now();
  const base = progress.value;
  const result = gradeConcept(base, c.id, 'fwd', g, now);
  update((d) => (d === base ? result.progress : gradeConcept(d, c.id, 'fwd', g, now).progress));
  hint.value = result.hint;
  started.value += 1;
  index.value += 1;
  phase.value = 'intro';
  top();
}

function exit() {
  backOr(props.moduleId ? { name: 'module', id: props.moduleId } : { name: 'today' });
}

useClickerKeys((key) => {
  if (key.kind === 'exit') {
    exit();
    return true;
  }
  if (!concept.value) return false;
  if (key.kind === 'flip' && phase.value !== 'flipped') {
    advance();
    return true;
  }
  if (key.kind === 'grade' && phase.value === 'flipped') {
    grade(key.grade);
    return true;
  }
  return false;
});
</script>

<template>
  <section data-testid="learn">
    <SessionBar :label="label" @exit="exit" />

    <template v-if="concept">
      <article v-if="phase === 'intro'" :key="`i-${concept.id}`" class="card learn-card" data-testid="learn-intro">
        <ConceptHead :concept="concept" />
        <ConceptBody :concept="concept" :links="false" class="body" />
      </article>

      <article
        v-else
        :key="`c-${concept.id}`"
        class="card flip"
        :class="{ flipped: phase === 'flipped' }"
        data-testid="learn-check"
        @click="phase === 'check' && advance()"
      >
        <div class="eyebrow">
          <span>Проверка · термин → объяснение</span>
          <span v-if="concept.status === 'draft'" class="badge draft">черновик</span>
        </div>
        <h2 class="en-big term" lang="en" data-testid="card-front">{{ concept.term }}</h2>
        <p v-if="phase === 'check'" class="muted prompt">Объясни: что это, когда применять, чем платишь.</p>
        <div v-else class="back" data-testid="card-back">
          <p v-if="concept.termRu" class="ru-inline">{{ concept.termRu }}</p>
          <ConceptBody :concept="concept" :links="false" />
        </div>
      </article>

      <ThumbBar v-if="phase === 'intro'">
        <button type="button" class="btn primary" data-testid="learn-next" @click="advance">Проверить себя</button>
      </ThumbBar>
      <ThumbBar v-else-if="phase === 'check'">
        <button type="button" class="btn primary" data-testid="flip" @click="advance">Показать ответ</button>
      </ThumbBar>
      <GradeButtons v-else @grade="grade" />
      <p class="keys-hint small muted">Пробел или Enter – дальше, 1, 2, 3 – оценка, Esc – выйти.</p>
    </template>

    <div v-else-if="batch.length" class="card stack-sm" data-testid="learn-done">
      <h2>Порция пройдена</h2>
      <p>Начато {{ count(started, ['понятие', 'понятия', 'понятий']) }}. Обе стороны каждого понятия уже ждут в разминке.</p>
      <p v-if="hint" class="small muted">{{ hint }}</p>
      <div class="row">
        <button type="button" class="btn primary" data-testid="learn-to-warmup" @click="go({ name: 'warmup' })">Разминка</button>
        <button type="button" class="btn" @click="go({ name: 'today' })">На главную</button>
      </div>
    </div>

    <div v-else class="card stack-sm" data-testid="learn-empty">
      <h2>Новых понятий нет</h2>
      <p class="muted">Все понятия {{ moduleTitle ? 'этого модуля ' : '' }}уже начаты или модули ещё пишутся.</p>
      <button type="button" class="btn" @click="exit">Назад</button>
    </div>
  </section>
</template>

<style scoped>
.learn-card .body {
  margin-top: 16px;
}
.flip {
  min-height: 220px;
}
.flip:not(.flipped) {
  min-height: max(240px, 40vh);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.term {
  margin: 10px 0 6px;
}
.prompt {
  margin: 4px 0 0;
}
.back {
  border-top: 1px solid var(--line);
  margin-top: 12px;
  padding-top: 14px;
}
.back > .ru-inline {
  margin: 0 0 10px;
}
.keys-hint {
  display: none;
  text-align: center;
  margin-top: 10px;
}
@media (min-width: 768px) and (hover: hover) {
  .keys-hint {
    display: block;
  }
}
</style>
