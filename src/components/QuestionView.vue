<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { content } from '../content';
import { coverageOf, hasSheet, localDate, personalFor } from '../core';
import type { AttemptOutcome } from '../core';
import { confirmDialog } from '../lib/dialog';
import { count, dayMonth, minutesLabel, relativeDay } from '../lib/format';
import { beep, getMic, micErrorText, micSupported, Recording, releaseMic, unlockAudio } from '../lib/recorder';
import { backOr, go, setLeaveGuard } from '../lib/router';
import { routeHash } from '../lib/routes';
import { personal, saveAttempt } from '../lib/state';
import AnswerSheet from './AnswerSheet.vue';
import Countdown from './Countdown.vue';
import LevelMeter from './LevelMeter.vue';
import MicCheck from './MicCheck.vue';
import PersonalBlock from './PersonalBlock.vue';
import QuestionMeta from './QuestionMeta.vue';
import SessionBar from './SessionBar.vue';
import ThumbBar from './ThumbBar.vue';

// «Вопрос вслух» (APP-STAGE2, раздел 7):
// 1) вопрос, «по-русски», длина ответа, короткий вариант, «без записи»; 2) по желанию 30 секунд на подготовку;
// 3) запись: сигнал старта, обратный отсчёт, уровень, «Стоп», перерасход красным; 4) прослушать запись;
// 5) чек-лист и покрытие; 6) лист ответа и личный слой; 7) «Сохранить попытку».
// Микрофона нет или доступ запрещён – остаются таймер и чек-лист. У заготовки – шаги 1–4 и сохранение без покрытия.

const props = defineProps<{ id: string }>();

const PREP_MS = 30_000;
const question = computed(() => content.questionById.get(props.id) ?? null);
const sheet = computed(() => (question.value && hasSheet(question.value) ? question.value : null));

type Phase = 'idle' | 'prep' | 'starting' | 'recording' | 'stopping' | 'review' | 'saving' | 'saved';
const phase = ref<Phase>('idle');

const showRu = ref(false);
const short = ref(false);
const recordSupported = micSupported();
const noRecord = ref(!recordSupported);
const canShort = computed(() => (question.value?.minutes ?? 0) >= 10);
const plannedMinutes = computed(() => (canShort.value && short.value ? 5 : (question.value?.minutes ?? 5)));

const prepStartedAt = ref(0);
const prepMs = ref(0);
const startedAt = ref(0);
const durationMs = ref(0);
const micError = ref('');
const stream = shallowRef<MediaStream | null>(null);
let recording: Recording | null = null;
let wakeLock: { release: () => Promise<void> } | null = null;
let disposed = false;

const audio = shallowRef<Blob | null>(null);
const audioMime = ref<string | null>(null);
const audioUrl = ref('');

const checked = ref<string[]>([]);
const revealed = ref(false);
const saveError = ref('');
const outcome = shallowRef<AttemptOutcome | null>(null);

const coverage = computed(() => (question.value ? coverageOf(question.value, checked.value) : null));
const personalView = computed(() => (question.value ? personalFor(personal.value, question.value.id) : null));
const moduleId = computed(() => question.value?.module ?? '');

// --- шаги ---

function startPrep() {
  if (phase.value !== 'idle') return;
  unlockAudio();
  prepStartedAt.value = Date.now();
  phase.value = 'prep';
  // Разрешение на микрофон спрашиваем сразу, а не когда пора говорить.
  if (!noRecord.value) void getMic().catch(() => undefined);
}

async function startAnswer() {
  if (phase.value !== 'idle' && phase.value !== 'prep') return;
  unlockAudio();
  prepMs.value = phase.value === 'prep' ? Date.now() - prepStartedAt.value : 0;
  phase.value = 'starting';
  micError.value = '';
  let s: MediaStream | null = null;
  if (!noRecord.value) {
    try {
      s = await getMic();
    } catch (e) {
      micError.value = micErrorText(e);
    }
  }
  if (disposed) return;
  if (s) {
    try {
      await beep();
      if (disposed) return;
      recording = new Recording(s);
      recording.start();
      stream.value = s;
    } catch (e) {
      recording = null;
      micError.value = `Запись не запустилась: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  if (disposed) return;
  startedAt.value = recording?.startedAt || Date.now();
  phase.value = 'recording';
  void keepAwake();
}

async function stop() {
  if (phase.value !== 'recording') return;
  phase.value = 'stopping';
  durationMs.value = Date.now() - startedAt.value;
  const r = recording;
  recording = null;
  stream.value = null;
  if (r) {
    const blob = await r.stop();
    if (blob.size) {
      audio.value = blob;
      audioMime.value = blob.type || r.mime || null;
      audioUrl.value = URL.createObjectURL(blob);
    }
  }
  releaseMic();
  void releaseAwake();
  if (disposed) return;
  phase.value = 'review';
}

// Отметки ставятся до листа ответа: после «Показать лист ответа» покрытие зафиксировано.
const locked = computed(() => revealed.value || phase.value === 'saving' || phase.value === 'saved');

function toggle(id: string) {
  if (phase.value !== 'review' || locked.value) return;
  checked.value = checked.value.includes(id) ? checked.value.filter((x) => x !== id) : [...checked.value, id];
}

async function save() {
  const q = question.value;
  if (!q || phase.value !== 'review') return;
  phase.value = 'saving';
  saveError.value = '';
  try {
    outcome.value = await saveAttempt(
      q,
      {
        startedAt: startedAt.value,
        durationMs: durationMs.value,
        prepMs: prepMs.value,
        plannedMinutes: plannedMinutes.value,
        short: canShort.value && short.value,
        audio: audio.value,
        mimeType: audioMime.value,
      },
      checked.value,
    );
    phase.value = 'saved';
    window.scrollTo(0, 0);
  } catch (e) {
    saveError.value = `Попытка не сохранилась: ${e instanceof Error ? e.message : String(e)}. Попробуйте ещё раз.`;
    phase.value = 'review';
  }
}

function resetToIdle() {
  if (audioUrl.value) URL.revokeObjectURL(audioUrl.value);
  audioUrl.value = '';
  audio.value = null;
  audioMime.value = null;
  checked.value = [];
  revealed.value = false;
  outcome.value = null;
  saveError.value = '';
  micError.value = '';
  phase.value = 'idle';
  window.scrollTo(0, 0);
}

async function again() {
  if (phase.value === 'review') {
    const ok = await confirmDialog({
      title: 'Записать заново?',
      lines: ['Эта запись и отметки чек-листа пропадут.'],
      ok: 'Записать заново',
      cancel: 'Оставить',
      danger: true,
    });
    if (!ok) return;
  }
  resetToIdle();
}

function exit() {
  backOr({ name: 'today' });
}

// --- экран не гаснет, пока идёт ответ ---

async function keepAwake() {
  try {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    wakeLock = (await nav.wakeLock?.request('screen')) ?? null;
  } catch {
    wakeLock = null;
  }
}
async function releaseAwake() {
  const w = wakeLock;
  wakeLock = null;
  await w?.release().catch(() => undefined);
}

// --- несохранённая попытка не теряется молча ---

const unsaved = computed(() => ['prep', 'starting', 'recording', 'stopping', 'review', 'saving'].includes(phase.value));
const leaveGuard = () =>
  confirmDialog({
    title: 'Попытка не сохранена',
    lines: ['Если выйти сейчас, запись и отметки чек-листа пропадут.'],
    ok: 'Выйти без сохранения',
    cancel: 'Остаться',
    danger: true,
  });
watch(unsaved, (v) => setLeaveGuard(v ? leaveGuard : null), { immediate: true });
// «Без записи» – микрофон больше не нужен: значок записи в браузере гаснет.
watch(noRecord, (v) => {
  if (v) releaseMic();
});

function onBeforeUnload(e: BeforeUnloadEvent) {
  if (!unsaved.value) return;
  e.preventDefault();
  e.returnValue = '';
}
window.addEventListener('beforeunload', onBeforeUnload);

onBeforeUnmount(() => {
  disposed = true;
  window.removeEventListener('beforeunload', onBeforeUnload);
  setLeaveGuard(null);
  if (recording) void recording.stop();
  recording = null;
  releaseMic();
  void releaseAwake();
  if (audioUrl.value) URL.revokeObjectURL(audioUrl.value);
});

// --- подписи ---

const today = computed(() => localDate(Date.now()));
const savedText = computed(() => {
  const o = outcome.value;
  if (!o) return [];
  if (!o.coverage || !o.schedule) return ['Лист ответа ещё пишется: попытка сохранена без покрытия и без даты показа.'];
  const lines: string[] = [];
  const s = o.schedule;
  if (s.kept) lines.push(`Ответ до срока: ступень и дата показа прежние – ${dayMonth(s.due)} (${relativeDay(today.value, s.due)}).`);
  else lines.push(`Следующий показ – ${relativeDay(today.value, s.due)}, ${dayMonth(s.due)}.`);
  const missed = o.coverage.missedIds.length;
  if (missed) lines.push(`В пропуски ушло ${count(missed, ['пункт', 'пункта', 'пунктов'])} – они придут в разминку.`);
  else lines.push('Все пункты чек-листа названы.');
  return lines;
});
</script>

<template>
  <section v-if="question" data-testid="question" :data-question-id="question.id" :data-phase="phase">
    <SessionBar label="Вопрос вслух" @exit="exit" />

    <article class="card qcard">
      <QuestionMeta :question="question" full />
      <p class="en-lead qtext" lang="en" data-testid="q-text">{{ question.question }}</p>
      <button type="button" class="link-btn" :aria-pressed="showRu" data-testid="toggle-ru" @click="showRu = !showRu">
        {{ showRu ? 'Скрыть перевод' : 'по-русски' }}
      </button>
      <p v-if="showRu" class="ru" data-testid="q-ru">{{ question.questionRu }}</p>
      <p v-if="question.noteRu" class="small muted note">{{ question.noteRu }}</p>
    </article>

    <!-- 1. Перед ответом -->
    <div v-if="phase === 'idle'" class="stack options">
      <div class="card stack-sm">
        <p class="nomargin">
          Длина ответа: <strong>{{ minutesLabel(question.minutes) }}</strong
          ><template v-if="canShort && short">, сейчас – короткий вариант на 5 минут</template>.
        </p>
        <label v-if="canShort" class="toggle" for="q-short">
          <input id="q-short" v-model="short" type="checkbox" aria-labelledby="q-short-label" data-testid="toggle-short" />
          <span id="q-short-label">Короткий вариант, 5 минут</span>
        </label>
        <label class="toggle" for="q-norec">
          <input
            id="q-norec"
            v-model="noRecord"
            type="checkbox"
            :disabled="!recordSupported"
            aria-labelledby="q-norec-label"
            data-testid="toggle-norec"
          />
          <span id="q-norec-label">Без записи – только таймер</span>
        </label>
        <p v-if="!recordSupported" class="small muted">В этом браузере запись недоступна: будут таймер и чек-лист.</p>
        <p v-if="!sheet" class="small muted" data-testid="stub-note">
          Лист ответа ещё пишется: будут таймер и запись, а чек-листа пока нет.
        </p>
      </div>
      <details v-if="!noRecord" class="card">
        <summary>Проверить микрофон</summary>
        <MicCheck class="mic" />
      </details>
      <details v-if="sheet" class="card peek">
        <summary>Прочитать лист ответа без попытки</summary>
        <p class="small muted">Подсмотреть до ответа – значит не проверить себя. Чек-лист и лист – ниже.</p>
        <span class="field-label">Чек-лист сильного ответа</span>
        <ul class="en" lang="en">
          <li v-for="item in sheet.mustInclude" :key="item.id">{{ item.text }}</li>
        </ul>
        <AnswerSheet :question="sheet" />
      </details>
    </div>

    <!-- 2. Подготовка -->
    <div v-else-if="phase === 'prep'" class="card center" data-testid="prep">
      <span class="field-label">Подготовка</span>
      <Countdown :started-at="prepStartedAt" :duration-ms="PREP_MS" @expire="startAnswer" />
      <p class="small muted">Набросайте план в голове. Ответ начнётся сам, когда время выйдет.</p>
    </div>

    <!-- 3. Ответ -->
    <div v-else-if="phase === 'starting'" class="card center">
      <p class="muted">Включаю микрофон…</p>
    </div>
    <div v-else-if="phase === 'recording' || phase === 'stopping'" class="card center" data-testid="recording">
      <div class="row rec-head">
        <span v-if="stream" class="rec-dot" aria-hidden="true" />
        <span class="field-label">{{ stream ? 'Идёт запись' : 'Идёт ответ' }} · план {{ minutesLabel(plannedMinutes) }}</span>
      </div>
      <Countdown :started-at="startedAt" :duration-ms="plannedMinutes * 60_000" overrun>
        <template #default="{ elapsed, over }">
          <p class="small muted">
            Прошло {{ elapsed }}<template v-if="over"> – время вышло, договорите и нажмите «Стоп»</template>
          </p>
        </template>
      </Countdown>
      <LevelMeter v-if="stream" :stream="stream" class="level" />
      <p v-else-if="micError" class="small mic-error" role="alert" data-testid="mic-error">
        {{ micError }} Идёт только таймер; чек-лист будет после «Стоп».
      </p>
      <p v-else class="small muted">Запись выключена – идёт только таймер.</p>
    </div>

    <!-- 4–7. После ответа -->
    <div v-else class="stack after">
      <div v-if="phase === 'saved'" class="card ok-card" data-testid="saved">
        <h2>Попытка сохранена</h2>
        <p v-if="outcome?.coverage" class="cov">
          Покрытие <strong class="num">{{ outcome.coverage.percent }} %</strong>
          <span class="muted"> – {{ outcome.coverage.checked }} из {{ outcome.coverage.total }}</span>
        </p>
        <p v-for="(line, i) in savedText" :key="i">{{ line }}</p>
        <div class="row">
          <button type="button" class="btn primary" data-testid="saved-home" @click="go({ name: 'today' })">На главную</button>
          <button type="button" class="btn" data-testid="saved-again" @click="resetToIdle">Ответить ещё раз</button>
          <a class="btn ghost" :href="routeHash({ name: 'module', id: moduleId })">К модулю</a>
        </div>
      </div>

      <div v-if="audioUrl" class="card stack-sm">
        <span class="field-label">Запись · {{ Math.round(durationMs / 1000) }} с</span>
        <audio :src="audioUrl" controls data-testid="playback" />
      </div>
      <p v-else-if="micError" class="card soft small" data-testid="mic-error-after">{{ micError }} Попытка сохранится без записи.</p>

      <div v-if="sheet" class="card stack-sm" data-testid="checklist">
        <div class="row spread">
          <h2 class="nomargin">Чек-лист</h2>
          <span class="badge" :class="(coverage?.percent ?? 0) >= 80 ? 'ok' : ''" data-testid="coverage">{{ coverage?.percent ?? 0 }} %</span>
        </div>
        <p v-if="!locked" class="small muted nomargin">
          Отметьте, что вы сказали, – до листа ответа. Покрытие решает, когда вопрос вернётся.
        </p>
        <p v-else class="small muted nomargin" data-testid="checklist-locked">Отметки зафиксированы, когда открылся лист ответа.</p>
        <ul class="checklist">
          <li v-for="item in sheet.mustInclude" :key="item.id">
            <label
              class="check"
              :class="{ on: checked.includes(item.id), missed: locked && !checked.includes(item.id) }"
              :for="`check-${item.id}`"
            >
              <input
                :id="`check-${item.id}`"
                type="checkbox"
                :checked="checked.includes(item.id)"
                :disabled="locked || phase !== 'review'"
                :aria-labelledby="`check-${item.id}-text`"
                data-testid="check-item"
                @change="toggle(item.id)"
              />
              <span :id="`check-${item.id}-text`" class="en" lang="en">{{ item.text }}</span>
            </label>
          </li>
        </ul>
      </div>
      <div v-else class="card soft" data-testid="stub-after">
        <p class="nomargin">Лист ответа ещё пишется: чек-листа нет, попытка сохранится без покрытия и без даты показа.</p>
      </div>

      <div v-if="sheet && (revealed || phase === 'saved')" class="card">
        <AnswerSheet :question="sheet" :links="phase === 'saved'" />
      </div>
      <!-- Личный слой – после ответа: у вопроса с листом – вместе с листом, у заготовки – сразу после «Стоп». -->
      <PersonalBlock v-if="personalView && (!sheet || revealed || phase === 'saved')" :view="personalView" />

      <p v-if="saveError" class="card danger" role="alert">{{ saveError }}</p>
      <p v-if="phase === 'review'" class="center">
        <button type="button" class="link-btn" data-testid="again" @click="again">Записать заново</button>
      </p>
    </div>

    <!-- Действие под большим пальцем -->
    <ThumbBar v-if="phase === 'idle'">
      <button type="button" class="btn" data-testid="prep-start" @click="startPrep">Подготовка 30&nbsp;с</button>
      <button type="button" class="btn primary" data-testid="answer-start" @click="startAnswer">Начать ответ</button>
    </ThumbBar>
    <ThumbBar v-else-if="phase === 'prep'">
      <button type="button" class="btn primary" data-testid="answer-now" @click="startAnswer">Начать сейчас</button>
    </ThumbBar>
    <ThumbBar v-else-if="phase === 'recording' || phase === 'stopping'">
      <button type="button" class="btn danger solid" :disabled="phase === 'stopping'" data-testid="rec-stop" @click="stop">Стоп</button>
    </ThumbBar>
    <ThumbBar v-else-if="phase === 'review' || phase === 'saving'">
      <button v-if="sheet && !revealed" type="button" class="btn primary" data-testid="reveal" @click="revealed = true">
        Показать лист ответа
      </button>
      <button v-else type="button" class="btn primary" :disabled="phase === 'saving'" data-testid="save-attempt" @click="save">
        Сохранить попытку
      </button>
    </ThumbBar>
  </section>

  <section v-else>
    <h1>Вопрос не найден</h1>
    <p class="muted">Возможно, его убрали из контента.</p>
    <p><a href="#/">На главную</a></p>
  </section>
</template>

<style scoped>
.qcard .qtext {
  margin: 8px 0 2px;
}
.note {
  margin: 8px 0 0;
}
.options {
  margin-top: 16px;
}
.nomargin {
  margin: 0;
}
details > summary {
  cursor: pointer;
  color: var(--accent);
  font-weight: 600;
  min-height: 28px;
}
details[open] > summary {
  margin-bottom: 12px;
}
.mic {
  margin-top: 4px;
}
.peek ul {
  margin-bottom: 16px;
}
.center {
  text-align: center;
}
.card.center {
  margin-top: 16px;
}
.rec-head {
  justify-content: center;
  margin-bottom: 4px;
}
.level {
  max-width: 320px;
  margin: 12px auto 0;
}
.mic-error {
  color: var(--warn);
}
.after {
  margin-top: 16px;
}
.ok-card {
  border-left: 4px solid var(--ok);
}
.cov {
  font-size: 1.1rem;
}
</style>
