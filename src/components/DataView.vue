<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { content } from '../content';
import { mastery, migrate, SETTINGS_LIMITS, streak, summarizeProgress, THEMES } from '../core';
import type { ProgressSummary, Theme } from '../core';
import { ArchiveError, downloadBlob, LIMITS, unpackArchive } from '../lib/archive';
import { confirmDialog } from '../lib/dialog';
import { clock as clockLabel, count, dateTime, fileSize, fullDate } from '../lib/format';
import { storageCapRisk } from '../lib/platform';
import { routeHash } from '../lib/routes';
import {
  APP_VERSION,
  archiveSizes,
  askPersistence,
  attempts,
  buildArchive,
  changeSettings,
  clock,
  loadPersonalFile,
  personal,
  progress,
  progressBackup,
  removePersonal,
  restoreArchive,
  status,
} from '../lib/state';
import type { ArchiveSizes } from '../lib/state';
import AttemptAudio from './AttemptAudio.vue';
import StageBar from './StageBar.vue';

const now = computed(() => Math.max(clock.value, Date.now()));
const rows = computed(() => mastery(content, progress.value, now.value));
const totals = computed(() => {
  const s = summarizeProgress(progress.value);
  return { ...s, streak: streak(progress.value, now.value).days };
});
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

// --- история ---
const HISTORY_PAGE = 30;
const showAll = ref(false);
const history = computed(() => (showAll.value ? attempts.value : attempts.value.slice(0, HISTORY_PAGE)));
const questionText = (id: string) => content.questionById.get(id)?.question ?? null;

// --- архив ---
/** Пока идёт сборка или загрузка архива, кнопки архива и настройки не нажимаются. */
const busy = ref('');
const archiveMsg = ref('');
const archiveError = ref('');
const archiveInput = ref<HTMLInputElement>();
const lastExport = computed(() => progress.value.archive.lastExportAt);
const sizes = ref<ArchiveSizes | null>(null);
const recorded = computed(() => attempts.value.filter((a) => a.recorded).length);

async function measure() {
  sizes.value = await archiveSizes().catch(() => null);
}
onMounted(measure);
watch(attempts, measure);

async function download(withAudio: boolean) {
  busy.value = withAudio ? 'Собираю архив…' : 'Собираю архив без записей…';
  archiveError.value = '';
  archiveMsg.value = '';
  try {
    const { blob, name } = await buildArchive({ withAudio });
    downloadBlob(blob, name);
    archiveMsg.value = `Архив ${name} собран: ${fileSize(blob.size)}.`;
  } catch (e) {
    archiveError.value = `Архив не собрался: ${errorText(e)}`;
  } finally {
    busy.value = '';
  }
}

function summaryLines(s: ProgressSummary, files: number, recordings: number): string[] {
  return [
    `понятий начато: ${s.concepts}`,
    `вопросов с попытками: ${s.questions}, попыток: ${s.attempts}`,
    `файлов попыток: ${files}, записей: ${recordings}`,
    `пунктов в пропусках: ${s.misses}`,
    `дней с занятиями: ${s.days}${s.lastDay ? `, последний – ${s.lastDay}` : ''}`,
  ];
}

async function restore() {
  const file = archiveInput.value?.files?.[0];
  if (archiveInput.value) archiveInput.value.value = '';
  if (!file || busy.value) return;
  archiveError.value = '';
  archiveMsg.value = '';
  try {
    if (file.size > LIMITS.archiveBytes) throw new ArchiveError(`Архив слишком большой: ${fileSize(file.size)}, а можно до ${fileSize(LIMITS.archiveBytes)}.`);
    busy.value = 'Читаю архив…';
    const archive = unpackArchive(new Uint8Array(await file.arrayBuffer()));
    busy.value = '';
    const incoming = summarizeProgress(migrate(archive.progress));
    const current = summarizeProgress(progress.value);
    const exported = archive.manifest.exportedAt ? fullDate(Date.parse(archive.manifest.exportedAt)) : 'дата неизвестна';
    const ok = await confirmDialog({
      title: 'Заменить прогресс архивом?',
      lines: [
        `Архив от ${exported}, версия контента ${archive.manifest.contentVersion}${archive.manifest.withAudio ? '' : ', без записей'}.`,
        `В архиве – ${summaryLines(incoming, archive.attempts.length, archive.audio.size).join('; ')}.`,
        `Сейчас в браузере – ${summaryLines(current, attempts.value.length, recorded.value).join('; ')}.`,
        ...(archive.ignored.length ? [`Лишних файлов в архиве: ${archive.ignored.length} – они пропущены.`] : []),
        archive.manifest.withAudio
          ? 'Прогресс, попытки и записи в этом браузере заменятся архивом. Личный слой останется.'
          : 'Прогресс и попытки в этом браузере заменятся архивом; записи попыток из архива, которые есть здесь, останутся. Личный слой останется.',
      ],
      ok: 'Заменить',
      cancel: 'Отмена',
      danger: true,
    });
    if (!ok) return;
    busy.value = 'Восстанавливаю…';
    await restoreArchive(archive);
    archiveMsg.value = `Прогресс восстановлен из архива: ${count(archive.attempts.length, ['попытка', 'попытки', 'попыток'])}.`;
  } catch (e) {
    archiveError.value = e instanceof ArchiveError ? e.message : `Архив не загрузился: ${errorText(e)}`;
  } finally {
    busy.value = '';
  }
}

// --- снимок прогресса перед миграцией ---
const backup = ref<unknown>(undefined);
onMounted(async () => {
  backup.value = await progressBackup().catch(() => undefined);
});
function downloadBackup() {
  downloadBlob(new Blob([`${JSON.stringify(backup.value, null, 2)}\n`], { type: 'application/json' }), 'progress.bak.json');
}

// --- личный слой ---
const personalInput = ref<HTMLInputElement>();
const personalMsg = ref('');
const personalWarnings = ref<string[]>([]);
const personalError = ref('');
const personalStats = computed(() => {
  const layer = personal.value;
  if (!layer) return null;
  const ids = Object.keys(layer.questions);
  return { questions: ids.length, known: ids.filter((id) => content.questionById.has(id)).length, stories: Object.keys(layer.stories).length };
});

async function loadPersonal() {
  const file = personalInput.value?.files?.[0];
  if (personalInput.value) personalInput.value.value = '';
  if (!file) return;
  personalMsg.value = '';
  personalError.value = '';
  personalWarnings.value = [];
  if (file.size > 5 * 1024 * 1024) {
    personalError.value = 'Файл слишком большой для личного слоя.';
    return;
  }
  try {
    const result = await loadPersonalFile(await file.text());
    if (!result.ok) {
      personalError.value = result.error;
      return;
    }
    personalMsg.value = 'Личный слой загружен. Он виден после ответа на вопрос.';
    personalWarnings.value = result.warnings;
  } catch (e) {
    personalError.value = `Личный слой не сохранился: ${errorText(e)}`;
  }
}

async function dropPersonal() {
  const ok = await confirmDialog({
    title: 'Убрать личный слой?',
    lines: ['Он удалится из этого браузера. Файл в Self останется – его можно загрузить снова.'],
    ok: 'Убрать',
    danger: true,
  });
  if (!ok) return;
  personalMsg.value = '';
  personalError.value = '';
  try {
    await removePersonal();
    personalMsg.value = 'Личный слой убран.';
    personalWarnings.value = [];
  } catch (e) {
    personalError.value = `Личный слой не удалился: ${errorText(e)}`;
  }
}

// --- хранилище ---
const capRisk = storageCapRisk();
const persistMsg = ref('');
async function persist() {
  const granted = await askPersistence();
  persistMsg.value =
    granted === true
      ? 'Браузер согласился не удалять данные сам.'
      : granted === false
        ? 'Браузер отказал: он решает сам, по тому, как часто открывают сайт. Для телефона помогает установка на экран «Домой».'
        : 'Этот браузер не сообщает, удалит ли он данные.';
}

// --- настройки ---
const THEME_LABEL: Record<Theme, string> = { system: 'Системная', light: 'Светлая', dark: 'Тёмная' };
function setNumber(key: 'newBatch' | 'warmupLimit', e: Event) {
  const v = Number((e.target as HTMLInputElement).value);
  if (Number.isFinite(v)) changeSettings({ [key]: v });
}
function step(key: 'newBatch' | 'warmupLimit', delta: number) {
  changeSettings({ [key]: progress.value.settings[key] + delta });
}
</script>

<template>
  <section data-testid="data">
    <header class="screen-head">
      <h1>Данные</h1>
      <p class="muted">Прогресс, попытки и записи живут только в этом браузере.</p>
    </header>

    <!-- Освоенность -->
    <h2 class="section-title">Освоенность</h2>
    <div class="card">
      <p class="small muted totals">
        Понятий начато: {{ totals.concepts }} · вопросов с попытками: {{ totals.questions }} · попыток: {{ attempts.length }} · серия:
        {{ count(totals.streak, ['день', 'дня', 'дней']) }}
      </p>
      <ul class="list mastery">
        <li v-for="row in rows" :key="row.module.id">
          <a class="mrow" :href="routeHash({ name: 'module', id: row.module.id })">
            <span class="row spread">
              <span class="mtitle">{{ row.module.order }}. {{ row.module.titleRu }}</span>
              <span class="small muted nowrap">
                <template v-if="row.concepts">{{ row.stages.known + row.stages.gold }} / {{ row.concepts }} знаю</template>
                <template v-else>пишется</template>
              </span>
            </span>
            <StageBar :stages="row.stages" />
            <span class="small muted">
              вопросов отвечено {{ row.questions.answered }} из {{ row.questions.total }}<template v-if="row.avgCoverage !== null">
                · покрытие {{ row.avgCoverage }} %</template
              >
            </span>
          </a>
        </li>
      </ul>
    </div>

    <!-- История -->
    <h2 class="section-title">История попыток</h2>
    <div class="card" data-testid="history">
      <p v-if="!attempts.length" class="muted nomargin">Попыток пока нет. Ответ вслух появится здесь вместе с записью.</p>
      <ul v-else class="list attempts">
        <li v-for="a in history" :key="a.id" class="attempt" data-testid="attempt-row">
          <div class="row spread">
            <span class="small muted">{{ dateTime(a.startedAt) }}</span>
            <span class="row small">
              <span v-if="a.coverage !== null" class="badge" :class="a.coverage >= 80 ? 'ok' : ''">{{ a.coverage }} %</span>
              <span v-else class="badge">без листа</span>
              <span v-if="a.short" class="badge">короткий</span>
              <span v-if="!a.recorded" class="badge">без записи</span>
            </span>
          </div>
          <a v-if="questionText(a.questionId)" class="clamp-2 qlink" lang="en" :href="routeHash({ name: 'question', id: a.questionId })">
            {{ questionText(a.questionId) }}
          </a>
          <p v-else class="small muted nomargin">Вопроса {{ a.questionId }} нет в текущем контенте.</p>
          <p class="small muted nomargin">
            Ответ {{ clockLabel(a.durationMs) }} при плане {{ a.plannedMinutes }} мин<template v-if="a.prepMs">
              · подготовка {{ Math.round(a.prepMs / 1000) }} с</template
            >
          </p>
          <AttemptAudio v-if="a.recorded" :id="a.id" class="play" />
        </li>
      </ul>
      <button v-if="attempts.length > history.length" type="button" class="btn block more" @click="showAll = true">
        Показать все {{ attempts.length }}
      </button>
    </div>

    <!-- Архив -->
    <h2 class="section-title">Архив</h2>
    <div class="card stack-sm">
      <p class="nomargin">
        Zip с прогрессом, попытками и записями: перенос на другое устройство и разбор ответов. Личного слоя в архиве нет.
      </p>
      <p class="small muted nomargin">
        <template v-if="lastExport">
          Последний архив – {{ fullDate(lastExport) }}, попыток с тех пор: {{ progress.archive.attemptsSinceExport }}.
        </template>
        <template v-else>Архив ещё не скачивали.</template>
      </p>
      <p v-if="sizes" class="small muted nomargin" data-testid="archive-sizes">
        Полный архив – около {{ fileSize(sizes.audio + sizes.json) }}<template v-if="recorded">
          ({{ count(recorded, ['запись', 'записи', 'записей']) }} – {{ fileSize(sizes.audio) }})</template
        >; без записей – до {{ fileSize(sizes.json) }}: прогресс и попытки, а записи остаются в этом браузере.
      </p>
      <div class="row">
        <button type="button" class="btn primary" :disabled="!!busy || !!status.locked" data-testid="download-archive" @click="download(true)">
          Скачать архив
        </button>
        <button type="button" class="btn" :disabled="!!busy || !!status.locked" data-testid="download-archive-light" @click="download(false)">
          Скачать без записей
        </button>
        <label class="btn" :class="{ disabled: !!busy || !!status.locked }">
          Загрузить архив
          <input
            ref="archiveInput"
            type="file"
            accept=".zip,application/zip"
            class="visually-hidden"
            :disabled="!!busy || !!status.locked"
            data-testid="upload-archive"
            @change="restore"
          />
        </label>
      </div>
      <p v-if="status.locked" class="small muted">Архив недоступен, пока приложение не обновлено: прогресс в браузере записан более новой версией.</p>
      <p v-if="busy" class="small muted" role="status">{{ busy }}</p>
      <p v-if="archiveMsg" class="small ok-text" role="status" data-testid="archive-msg">{{ archiveMsg }}</p>
      <p v-if="archiveError" class="card danger small" role="alert" data-testid="archive-error">{{ archiveError }}</p>
      <div v-if="backup !== undefined" class="row backup" data-testid="backup">
        <span class="small muted grow">Снимок прогресса до приведения к текущей схеме – на случай, если что-то потерялось.</span>
        <button type="button" class="btn" @click="downloadBackup">Скачать снимок</button>
      </div>
    </div>

    <!-- Личный слой -->
    <h2 class="section-title">Личный слой</h2>
    <div class="card stack-sm">
      <p class="nomargin" data-testid="personal-status">
        <template v-if="personalStats">
          Загружен: {{ count(personalStats.questions, ['вопрос', 'вопроса', 'вопросов']) }}<template
            v-if="personalStats.known !== personalStats.questions"
          >
            (в контенте – {{ personalStats.known }})</template
          >, {{ count(personalStats.stories, ['история', 'истории', 'историй']) }}.
        </template>
        <template v-else>Не загружен. Без него всё работает; с ним после ответа видно, что у вас есть по вопросу.</template>
      </p>
      <p class="small muted nomargin">Файл лежит в Self и попадает сюда только загрузкой. Он хранится в этом браузере и не уходит в архив.</p>
      <div class="row">
        <label class="btn">
          Загрузить личный слой
          <input ref="personalInput" type="file" accept=".json,application/json" class="visually-hidden" data-testid="personal-input" @change="loadPersonal" />
        </label>
        <button v-if="personal" type="button" class="btn danger" data-testid="personal-remove" @click="dropPersonal">Убрать личный слой</button>
      </div>
      <p v-if="status.personalNote" class="card warn small">{{ status.personalNote }}</p>
      <p v-if="personalMsg" class="small ok-text" role="status" data-testid="personal-msg">{{ personalMsg }}</p>
      <ul v-if="personalWarnings.length" class="small muted warnings">
        <li v-for="(w, i) in personalWarnings" :key="i">{{ w }}</li>
      </ul>
      <p v-if="personalError" class="card danger small pre" role="alert" data-testid="personal-error">{{ personalError }}</p>
    </div>

    <!-- Настройки -->
    <h2 class="section-title">Настройки</h2>
    <div class="card stack">
      <div class="setting">
        <label for="set-batch">Порция новых понятий</label>
        <div class="stepper">
          <button type="button" class="btn" :disabled="!!busy" aria-label="Меньше – порция новых понятий" @click="step('newBatch', -1)">−</button>
          <input
            id="set-batch"
            type="number"
            inputmode="numeric"
            :min="SETTINGS_LIMITS.newBatch.min"
            :max="SETTINGS_LIMITS.newBatch.max"
            :value="progress.settings.newBatch"
            :disabled="!!busy"
            data-testid="set-batch"
            @change="setNumber('newBatch', $event)"
          />
          <button type="button" class="btn" :disabled="!!busy" aria-label="Больше – порция новых понятий" @click="step('newBatch', 1)">+</button>
        </div>
      </div>
      <div class="setting">
        <label for="set-limit">Лимит разминки, карточек</label>
        <div class="stepper">
          <button type="button" class="btn" :disabled="!!busy" aria-label="Меньше – лимит разминки" @click="step('warmupLimit', -5)">−</button>
          <input
            id="set-limit"
            type="number"
            inputmode="numeric"
            :min="SETTINGS_LIMITS.warmupLimit.min"
            :max="SETTINGS_LIMITS.warmupLimit.max"
            :value="progress.settings.warmupLimit"
            :disabled="!!busy"
            data-testid="set-limit"
            @change="setNumber('warmupLimit', $event)"
          />
          <button type="button" class="btn" :disabled="!!busy" aria-label="Больше – лимит разминки" @click="step('warmupLimit', 5)">+</button>
        </div>
      </div>
      <div class="setting">
        <span id="theme-label">Тема</span>
        <div class="segmented" role="group" aria-labelledby="theme-label">
          <button
            v-for="t in THEMES"
            :key="t"
            type="button"
            :aria-pressed="progress.settings.theme === t"
            :disabled="!!busy"
            :data-testid="`theme-${t}`"
            @click="changeSettings({ theme: t })"
          >
            {{ THEME_LABEL[t] }}
          </button>
        </div>
      </div>
    </div>

    <!-- Хранилище и версии -->
    <h2 class="section-title">Хранилище и версии</h2>
    <div class="card stack-sm small">
      <p class="nomargin">Контент: версия {{ content.contentVersion }} · приложение: {{ APP_VERSION }}</p>
      <p class="nomargin" data-testid="storage-kind">
        Хранилище: {{ status.storageKind === 'idb' ? 'IndexedDB этого браузера' : 'память вкладки – после закрытия всё пропадёт' }}.
        <template v-if="status.storageKind === 'idb'">
          <template v-if="status.persisted === true">Браузер обещал не удалять данные сам.</template>
          <template v-else-if="status.persisted === false">Браузер может удалить данные при нехватке места – тем важнее архив.</template>
          <template v-else>Браузер не сообщает, удалит ли он данные.</template>
        </template>
      </p>
      <div v-if="status.storageKind === 'idb' && status.persisted !== true" class="row">
        <button type="button" class="btn" data-testid="ask-persist" @click="persist">Попросить браузер не удалять данные</button>
      </div>
      <p v-if="persistMsg" class="nomargin muted" role="status">{{ persistMsg }}</p>
      <p v-if="capRisk" class="card warn nomargin" data-testid="cap-warning">
        В Safari и на iPhone данные сайта удаляются, если его не открывать 7 дней. Добавьте тренажёр на экран «Домой» (Поделиться → На экран «Домой») – там
        этого ограничения нет – и скачивайте архив.
      </p>
      <p class="card warn nomargin" data-testid="shared-origin">
        Хранилище общее с другими приложениями на letulip.github.io. «Удалить данные сайта» для letulip.github.io в настройках браузера сотрёт и
        прогресс, и записи, и личный слой этого тренажёра. Держите свежий архив. Другие приложения на letulip.github.io технически могут прочитать
        эти данные – прогресс, записи и личный слой; это принято, пока у тренажёра нет своего адреса.
      </p>
      <p v-if="content.problems.length" class="nomargin muted">Контент: пропущено записей – {{ content.problems.length }}.</p>
    </div>
  </section>
</template>

<style scoped>
.nomargin {
  margin: 0;
}
.totals {
  margin: 0 0 12px;
}
.mastery > li + li {
  margin-top: 12px;
}
.mrow {
  display: block;
  color: inherit;
  text-decoration: none;
}
.mrow > * + * {
  margin-top: 4px;
}
.mrow .stagebar {
  margin-top: 6px;
}
.mtitle {
  font-weight: 600;
}
.attempts > li + li {
  margin-top: 0;
  border-top: 1px solid var(--line);
}
.attempt {
  padding: 12px 0;
}
.attempt:first-child {
  padding-top: 0;
}
.attempt > * + * {
  margin-top: 4px;
}
.qlink {
  color: var(--ink);
  text-decoration: none;
}
.qlink:hover {
  text-decoration: underline;
}
.play {
  margin-top: 8px;
}
.more {
  margin-top: 8px;
}
label.btn {
  margin: 0;
}
label.btn.disabled {
  opacity: 0.45;
}
.ok-text {
  color: var(--ok);
}
.warnings {
  margin: 0;
}
.pre {
  white-space: pre-line;
}
.backup {
  border-top: 1px solid var(--line);
  padding-top: 10px;
}
.setting {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}
.setting > label,
.setting > span {
  font-weight: 600;
}
.stepper {
  display: flex;
  gap: 6px;
  align-items: center;
}
.stepper input {
  width: 76px;
  text-align: center;
}
.stepper .btn {
  width: 44px;
  padding: 0;
  font-size: 1.2rem;
}
</style>
