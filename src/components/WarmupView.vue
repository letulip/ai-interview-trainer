<script setup lang="ts">
import { computed, reactive, ref, shallowRef } from 'vue';
import { content } from '../content';
import { gradeWarmupItem, warmupDue, warmupQueue } from '../core';
import type { Grade, WarmupItem } from '../core';
import { count } from '../lib/format';
import { useClickerKeys } from '../lib/keys';
import { backOr, go } from '../lib/router';
import { progress, update } from '../lib/state';
import ConceptBody from './ConceptBody.vue';
import GradeButtons from './GradeButtons.vue';
import SessionBar from './SessionBar.vue';
import ThumbBar from './ThumbBar.vue';

// Разминка – кликер. Очередь строится один раз на заход: всё ждущее, перемешанное, не длиннее лимита.
// Оценка сразу уходит в прогресс, следующая карточка – мгновенно. «Не знал» и «Забыл» возвращают карточку
// в конец этого же захода, но только один раз – чтобы заход не превращался в бесконечный круг.

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;

const queue = shallowRef<WarmupItem[]>([]);
const index = ref(0);
const flipped = ref(false);
const hint = ref('');
const tally = reactive({ no: 0, forgot: 0, yes: 0 });
let requeued = new Set<string>();

function start() {
  queue.value = warmupQueue(content, progress.value, { now: Date.now(), seed: randomSeed() }).items;
  index.value = 0;
  flipped.value = false;
  hint.value = '';
  tally.no = 0;
  tally.forgot = 0;
  tally.yes = 0;
  requeued = new Set();
}
start();

const item = computed<WarmupItem | null>(() => queue.value[index.value] ?? null);
const graded = computed(() => tally.no + tally.forgot + tally.yes);
const label = computed(() => (item.value ? `Разминка · ${index.value + 1} из ${queue.value.length}` : 'Разминка'));
const progressPct = computed(() => (queue.value.length ? `${(100 * index.value) / queue.value.length}%` : '0%'));
// После захода – сколько ещё ждёт (формы на шагах заучивания ждут, пока не дойдут до уровня 3).
const left = computed(() => (item.value ? 0 : warmupDue(content, progress.value, Date.now()).length));

function flip() {
  if (item.value && !flipped.value) flipped.value = true;
}

function grade(g: Grade) {
  const it = item.value;
  if (!it || !flipped.value) return;
  const now = Date.now();
  const base = progress.value;
  const result = gradeWarmupItem(base, it, g, now);
  update((d) => (d === base ? result.progress : gradeWarmupItem(d, it, g, now).progress));
  tally[g] += 1;
  hint.value = result.hint;
  if (g !== 'yes' && !requeued.has(it.key)) {
    requeued.add(it.key);
    queue.value = [...queue.value, it];
  }
  index.value += 1;
  flipped.value = false;
  window.scrollTo(0, 0);
}

function exit() {
  backOr({ name: 'today' });
}

useClickerKeys((key) => {
  if (key.kind === 'exit') {
    exit();
    return true;
  }
  if (key.kind === 'flip' && item.value && !flipped.value) {
    flip();
    return true;
  }
  if (key.kind === 'grade' && item.value && flipped.value) {
    grade(key.grade);
    return true;
  }
  return false;
});
</script>

<template>
  <section data-testid="warmup">
    <SessionBar :label="label" @exit="exit" />
    <div v-if="item" class="track" aria-hidden="true"><span :style="{ width: progressPct }" /></div>

    <template v-if="item">
      <p v-if="hint" class="hint small muted" aria-live="polite">{{ hint }}</p>
      <article
        :key="`${item.key}-${index}`"
        class="card flip"
        :class="{ flipped }"
        data-testid="warmup-card"
        :data-kind="item.kind"
        @click="!flipped && flip()"
      >
        <!-- Лицо -->
        <template v-if="item.kind === 'concept'">
          <div class="eyebrow">
            <span>{{ item.dir === 'fwd' ? 'Термин → объяснение' : 'Ситуация → приём' }}</span>
            <span>{{ content.moduleById.get(item.concept.module)?.titleRu }}</span>
            <span v-if="item.concept.status === 'draft'" class="badge draft">черновик</span>
          </div>
          <div data-testid="card-front">
            <h2 v-if="item.dir === 'fwd'" class="en-big face" lang="en">{{ item.concept.term }}</h2>
            <p v-else class="en-lead face" lang="en">{{ item.concept.scenario }}</p>
          </div>
          <p v-if="!flipped" class="muted prompt">
            {{ item.dir === 'fwd' ? 'Объясни: что это, когда применять, чем платишь.' : 'Что применишь и почему?' }}
          </p>
        </template>
        <template v-else>
          <div class="eyebrow">
            <span>Пропуск из ответа вслух</span>
            <span>{{ content.moduleById.get(item.question.module)?.titleRu }}</span>
            <span v-if="item.question.status === 'draft'" class="badge draft">черновик</span>
          </div>
          <div data-testid="card-front">
            <p class="en face-q" lang="en">{{ item.question.question }}</p>
            <p class="missed en-lead" lang="en">{{ item.item.text }}</p>
          </div>
          <p v-if="!flipped" class="muted prompt">Скажи этот пункт одной фразой.</p>
        </template>

        <!-- Оборот -->
        <div v-if="flipped" class="back" data-testid="card-back">
          <template v-if="item.kind === 'concept'">
            <h2 v-if="item.dir === 'rev'" class="en-big answer" lang="en">{{ item.concept.term }}</h2>
            <p v-if="item.concept.termRu" class="ru-inline">{{ item.concept.termRu }}</p>
            <ConceptBody :concept="item.concept" :links="false" />
          </template>
          <template v-else>
            <span class="field-label">Скелет ответа</span>
            <ol class="outline">
              <li v-for="(b, i) in item.question.outline" :key="i">
                <strong class="beat" lang="en">{{ b.beat }}</strong>
                <span lang="en">{{ b.say }}</span>
              </li>
            </ol>
            <p class="ru">{{ item.question.ru }}</p>
          </template>
        </div>
      </article>

      <ThumbBar v-if="!flipped">
        <button type="button" class="btn primary" data-testid="flip" @click="flip">Показать ответ <span class="key">пробел</span></button>
      </ThumbBar>
      <GradeButtons v-else @grade="grade" />
      <p class="keys-hint small muted">Пробел или Enter – перевернуть, 1, 2, 3 – оценка, Esc – выйти.</p>
    </template>

    <div v-else-if="graded" class="card stack-sm" data-testid="warmup-done">
      <h2>Разминка окончена</h2>
      <p>
        {{ count(graded, ['оценка', 'оценки', 'оценок']) }}: знал – {{ tally.yes }}, забыл – {{ tally.forgot }}, не знал – {{ tally.no }}.
      </p>
      <p v-if="left" class="muted">
        Ждут ещё {{ count(left, ['карточка', 'карточки', 'карточек']) }}: новые понятия держатся в разминке, пока не дойдут до третьего
        уровня.
      </p>
      <p v-else class="muted">На сегодня всё повторено.</p>
      <div class="row">
        <button v-if="left" type="button" class="btn primary" data-testid="warmup-again" @click="start">Ещё заход</button>
        <button type="button" class="btn" :class="{ primary: !left }" data-testid="warmup-home" @click="go({ name: 'today' })">На главную</button>
      </div>
    </div>

    <div v-else class="card stack-sm" data-testid="warmup-empty">
      <h2>Сегодня повторять нечего</h2>
      <p class="muted">Карточки появятся после первых новых понятий и после ответов вслух – из пропущенных пунктов.</p>
      <div class="row">
        <button type="button" class="btn primary" @click="go({ name: 'learn' })">Новые понятия</button>
        <button type="button" class="btn" @click="go({ name: 'today' })">На главную</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.track {
  height: 3px;
  border-radius: 999px;
  background: var(--surface-2);
  overflow: hidden;
  margin: -4px 0 12px;
}
.track span {
  display: block;
  height: 100%;
  background: var(--accent);
}
.hint {
  margin: 0 0 8px;
}
.flip {
  min-height: 240px;
}
.flip:not(.flipped) {
  min-height: max(240px, 40vh);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.face {
  margin: 10px 0 6px;
}
.face-q {
  margin: 10px 0;
}
.missed {
  margin: 0 0 6px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--warn-soft);
}
.prompt {
  margin: 4px 0 0;
}
.back {
  border-top: 1px solid var(--line);
  margin-top: 12px;
  padding-top: 14px;
}
.back > .answer {
  margin: 0 0 2px;
}
.back > .ru-inline {
  margin: 0 0 12px;
}
.outline {
  padding-left: 1.4em;
  margin: 4px 0 12px;
}
.outline li + li {
  margin-top: 8px;
}
.beat {
  display: block;
  font-size: 0.85rem;
  color: var(--muted);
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
