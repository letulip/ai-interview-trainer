<script setup lang="ts">
import { computed, ref } from 'vue';
import { content } from '../content';
import { daysBetween, localDate, questionState, todaySummary } from '../core';
import { downloadBlob } from '../lib/archive';
import { count, minutesLabel, plural, relativeDay, weekdayDayMonth } from '../lib/format';
import { go } from '../lib/router';
import { routeHash } from '../lib/routes';
import { storageCapRisk } from '../lib/platform';
import { buildArchive, clock, progress, status } from '../lib/state';
import QuestionMeta from './QuestionMeta.vue';

const now = computed(() => Math.max(clock.value, Date.now()));
// Зерно не важно: экрану нужно только число ждущих, саму очередь разминка строит заново.
const summary = computed(() => todaySummary(content, progress.value, { now: now.value, seed: 1 }));
const today = computed(() => localDate(now.value));

const warmupTotal = computed(() => summary.value.warmup.total);
const warmupLimit = computed(() => progress.value.settings.warmupLimit);
const warmupMinutes = computed(() => Math.max(1, Math.round(Math.min(warmupTotal.value, warmupLimit.value) * 0.5)));

const batch = computed(() => summary.value.newBatch);
const qod = computed(() => summary.value.questionOfDay);
const qodState = computed(() => (qod.value ? questionState(qod.value, progress.value, today.value) : null));
const qodNote = computed(() => {
  const s = qodState.value;
  if (!s) return '';
  if (s.due && s.isDue) return s.dueIn === 0 ? 'Пора повторить: показ сегодня.' : `Пора повторить: показ был ${relativeDay(today.value, s.due)}.`;
  if (s.attempts === 0) return 'Ещё не отвечали.';
  return `Отвечали ${count(s.attempts, ['раз', 'раза', 'раз'])}.`;
});

const streak = computed(() => summary.value.streak);

const reminder = computed(() => {
  // Прогресс заблокирован более новой схемой: в памяти не настоящий прогресс, такой архив только навредит.
  if (!summary.value.archiveReminder || status.locked) return '';
  const a = progress.value.archive;
  if (a.attemptsSinceExport >= 10) return `С прошлого архива – ${count(a.attemptsSinceExport, ['попытка', 'попытки', 'попыток'])}.`;
  if (a.lastExportAt !== null) {
    const days = daysBetween(localDate(a.lastExportAt), today.value);
    return `С прошлого архива прошло ${count(days, ['день', 'дня', 'дней'])}.`;
  }
  return 'Архив ещё не скачивали, а занимаетесь уже больше недели.';
});
// Safari и iPhone: данные сайта, который не открывали 7 дней, удаляются – напоминание об архиве может опоздать.
const CAP_NOTE_KEY = 'ait:cap-note-seen';
function capNoteSeen(): boolean {
  try {
    return localStorage.getItem(CAP_NOTE_KEY) === '1';
  } catch {
    return false;
  }
}
const capNote = ref(storageCapRisk() && !capNoteSeen());
function hideCapNote() {
  capNote.value = false;
  try {
    localStorage.setItem(CAP_NOTE_KEY, '1');
  } catch {
    // нет localStorage – заметка просто покажется снова
  }
}

const archiving = ref(false);
const archiveError = ref('');

async function downloadArchive() {
  archiving.value = true;
  archiveError.value = '';
  try {
    const { blob, name } = await buildArchive();
    downloadBlob(blob, name);
  } catch (e) {
    archiveError.value = `Архив не собрался: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    archiving.value = false;
  }
}
</script>

<template>
  <section data-testid="today">
    <header class="screen-head">
      <h1>Сегодня</h1>
      <p class="muted">{{ weekdayDayMonth(now) }}</p>
    </header>

    <div class="stack">
      <div v-if="capNote" class="card warn" data-testid="cap-note">
        <p>
          В Safari и на iPhone данные сайта удаляются, если его не открывать 7 дней. Добавьте тренажёр на экран «Домой» (Поделиться → На экран
          «Домой») – там этого ограничения нет.
        </p>
        <button type="button" class="btn" @click="hideCapNote">Понятно</button>
      </div>
      <div v-if="reminder" class="card warn" data-testid="archive-reminder">
        <h2>Пора скачать архив</h2>
        <p>{{ reminder }} Прогресс и записи живут только в этом браузере – архив их сохранит и перенесёт.</p>
        <div class="row">
          <button type="button" class="btn primary" :disabled="archiving" data-testid="reminder-download" @click="downloadArchive">
            {{ archiving ? 'Собираю…' : 'Скачать архив' }}
          </button>
          <a class="btn ghost" href="#/data">Данные</a>
        </div>
        <p v-if="archiveError" class="small" role="alert">{{ archiveError }}</p>
      </div>

      <div class="card">
        <div class="row spread">
          <h2>Разминка</h2>
          <span v-if="warmupTotal" class="muted small">≈ {{ minutesLabel(warmupMinutes) }}</span>
        </div>
        <p v-if="warmupTotal">
          <strong class="big-num num" data-testid="warmup-count">{{ warmupTotal }}</strong>
          {{ plural(warmupTotal, ['карточка', 'карточки', 'карточек']) }} к повторению
          <span v-if="warmupTotal > warmupLimit" class="muted">– за раз {{ warmupLimit }}</span>
        </p>
        <p v-else class="muted" data-testid="warmup-empty">
          <span class="visually-hidden" data-testid="warmup-count">0</span>
          Сегодня повторять нечего. Начните с новых понятий – они придут в разминку.
        </p>
        <button v-if="warmupTotal" type="button" class="btn primary block big" data-testid="start-warmup" @click="go({ name: 'warmup' })">
          Разминка
        </button>
      </div>

      <div class="card">
        <h2>Новые понятия</h2>
        <template v-if="batch.length">
          <p>
            Порция – {{ count(batch.length, ['понятие', 'понятия', 'понятий']) }}:
            <span lang="en">{{ batch.slice(0, 3).map((c) => c.term).join(', ') }}</span><template v-if="batch.length > 3">
              и ещё {{ batch.length - 3 }}</template
            >.
          </p>
          <button type="button" class="btn block big" :class="{ primary: !warmupTotal }" data-testid="start-learn" @click="go({ name: 'learn' })">
            Учить
          </button>
        </template>
        <p v-else class="muted">Новых понятий нет: всё начато, а остальные модули ещё пишутся.</p>
      </div>

      <div class="card" data-testid="qod">
        <h2>Вопрос дня</h2>
        <template v-if="qod">
          <QuestionMeta :question="qod" />
          <p class="en qod-text" lang="en" data-testid="qod-text">{{ qod.question }}</p>
          <p class="small muted">{{ qodNote }}</p>
          <a class="btn block big" :href="routeHash({ name: 'question', id: qod.id })" data-testid="qod-start">Ответить вслух</a>
        </template>
        <p v-else class="muted">Вопросов пока нет.</p>
      </div>

      <p class="streak muted" data-testid="streak">
        <template v-if="streak.days">
          Серия: <strong class="num">{{ count(streak.days, ['день', 'дня', 'дней']) }}</strong> подряд<template v-if="!streak.today">
            – сегодня ещё не занимались</template
          >.
        </template>
        <template v-else>Серия начнётся с первой оценки или попытки.</template>
      </p>
    </div>
  </section>
</template>

<style scoped>
.big-num {
  font-size: 2rem;
  line-height: 1;
  margin-right: 4px;
  color: var(--accent);
}
.qod-text {
  margin: 8px 0 4px;
}
.streak {
  text-align: center;
  margin-top: 20px;
}
</style>
