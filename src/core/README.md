# Ядро

Чистые функции без DOM, IndexedDB и сети. Время приходит параметром `now` (ms), случайность – зерном `seed`. Функции не меняют свои аргументы и возвращают новый документ прогресса. Всё экспортируется из `src/core/index.ts`; контент приложения – `content` из `src/content.ts`.

## Модули

| Файл | Что внутри |
|---|---|
| `types.ts` | типы контента и личного слоя по `docs/CONTENT-FORMAT.md`; перечни `KINDS`, `EVIDENCE`, `HUBS`, `EMPLOYER_TYPES`, `MINUTES`, `PERSONAL_FIELDS` |
| `content.ts` | индекс контента и подборки |
| `srs.ts` | движок повторения понятий – перенос `physiognomy-trainer/js/srs.js` |
| `progress.ts` | документ прогресса: схема, миграции, проверка перед импортом, оценка понятия, распад, настройки |
| `questions.ts` | покрытие чек-листа, расписание вопроса, сохранение попытки |
| `misses.ts` | пропуски: пункты чек-листа, не названные в попытке |
| `today.ts` | разминка, порция новых, вопрос дня, серия дней, напоминание об архиве |
| `mastery.ts` | статистика модуля для «Карты» и «Данных» |
| `personal.ts` | разбор файла личного слоя |
| `dates.ts`, `random.ts`, `util.ts` | местные даты, перемешивание с зерном, чтение записей по собственным ключам |

## Контент

- `content: ContentIndex` – `modules` (по `order`), `moduleById`, `concepts`, `conceptById`, `questions`, `questionById`, `sources`, `contentVersion`, `problems`.
- `ModuleEntry` – поля каталога плюс `writing` (нет `concepts.json` – «пишется»), `concepts`, `questions` в порядке файла.
- `content.collections`: `au55` – главы `{ hub, questions }` в порядке `HUBS` (`hub: null` – вопросы au55 без главы, последней группой); `baseTen` – `au55.q46`–`au55.q55`; `byEmployerType` – `{ employerType, questions }`.
- `hasSheet(q)` – есть ли лист ответа (статус не `stub`); `sheetItems(q)` – пункты чек-листа.
- `buildContentIndex(files)` и `contentFilesFromGlob(glob, prefix)` – для тестов на фикстурах.

## Прогресс

```ts
ProgressDoc = { schemaVersion, concepts, questions, misses, activity, settings, archive }
defaultProgress(): ProgressDoc
migrate(raw: unknown): ProgressDoc            // мусор -> по умолчанию; схема новее -> ProgressSchemaError
needsMigration(raw: unknown): boolean         // true – сначала снимок progress.bak
inspectProgress(raw: unknown): { ok: true, schemaVersion } | { ok: false, reason }   // перед импортом
looksLikeProgress(raw: unknown): boolean
summarizeProgress(doc): ProgressSummary       // сводка для подтверждения импорта
decayProgress(doc, now): ProgressDoc          // распад уровней; без изменений – тот же объект
gradeConcept(doc, conceptId, dir, grade, now, mode = 'cards'): { progress, hint }
isStarted(doc, conceptId), cardOf(doc, conceptId)
updateSettings(doc, patch), markExported(doc, now)
SCHEMA_VERSION                                 // для manifest.json архива
```

`grade`: `'no'` – «Не знал», `'forgot'` – «Забыл», `'yes'` – «Знал». `dir`: `'fwd'` – лицо «термин», `'rev'` – лицо «ситуация». Настройки: `newBatch` (7), `warmupLimit` (20), `theme` (`system`, `light`, `dark`).

## Вопросы и пропуски

```ts
coverageOf(q, checked): Coverage | null       // { checked, total, percent, checkedIds, missedIds }; у заготовки null
recordAttempt(doc, q, checked, now): { progress, coverage, schedule }   // «Сохранить попытку»
questionState(q, doc, today): QuestionState   // attempts, lastAt, coverage, due, dueIn, isDue, step
scheduleQuestion(prevStep, percent, today, prevDue?): { step, days, due, kept? }
gradeMiss(doc, questionId, itemId, grade, now): ProgressDoc
visibleMisses(index, doc), dueMisses(index, doc, now): MissCard[]
```

Саму попытку (длительность, запись, отметки, `coverage.percent`, `content.contentVersion`) хранит интерфейс в `attempts`; ядро ведёт только счётчики, дату показа и пропуски.

## Сегодня и карта

```ts
todaySummary(index, doc, { now, seed }): { warmup: { total, items }, newBatch, questionOfDay, streak, archiveReminder }
warmupQueue(index, doc, { now, seed, limit? }): { total, items: WarmupItem[] }
gradeWarmupItem(doc, item, grade, now): { progress, hint }
newConcepts(index, doc, { limit?, moduleId? }): Concept[]
questionOfDay(index, doc, now): Question | null
streak(doc, now): { days, today }
archiveReminder(doc, now): boolean
mastery(index, doc, now): ModuleMastery[]     // stages, concepts, questions, lastCoverage, avgCoverage
conceptStage(doc, conceptId): Stage           // new, learning, working, known, gold; начатое – не ниже learning
```

`WarmupItem` – `{ kind: 'concept', key, concept, dir }` или `{ kind: 'miss', key, question, item }`; `key` годится для `v-for`.

## Личный слой

```ts
parsePersonal(text, index): { ok: true, layer, warnings } | { ok: false, error, problems }
validatePersonal(value, index)                // то же для уже разобранного объекта из хранилища
personalFor(layer | null, questionId): { entry, stories } | null
```

## Инварианты

- Даты – по часам устройства: `localDate(now)`, а не UTC. Дата показа вопроса – строка `ГГГГ-ММ-ДД`; срок формы понятия – метка времени, как в движке.
- Правила и константы `srs.ts` совпадают с `physiognomy-trainer`. Отличие одно: `chooseDirection` получает генератор параметром.
- Понятие начато после первой самооценки: тогда у него появляется запись в `concepts`.
- Форма ждёт разминки, если понятие начато и `formDue` истинно: уровни 0–2 – всегда (шаги заучивания), с уровня 3 – по сроку. После «Знал» на уровнях 0–2 форма остаётся ждущей.
- Покрытие – по пунктам текущего листа, процент с округлением вниз. Ниже 50 % – завтра, 50–79 % – через 3 дня, 80 % и выше – 7, затем 14, затем 30 дней; ниже 80 % сбрасывает ступень.
- Повторный ответ до даты показа: 80 % и выше – ступень и дата не меняются (`schedule.kept === true`), как досрочный верный ответ в `srs.ts`; ниже 80 % – по общему правилу. Попытка при этом засчитана: счётчик, отметки последней попытки и пропуски обновляются.
- Пропуск уходит после двух «знал» в разные дни; «забыл», «не знал» и новый пропуск в попытке обнуляют счёт.
- Записи о пропавших id не удаляются и нигде не показываются: всё строится от контента.
- Отгруженную миграцию не править: только новый шаг `if (v < N)` в `migrate()` и тест перехода из предыдущей схемы.
- Прогресс в хранилище пишется только через `writeProgress` (`src/lib/db.ts`), и каждая запись пишет рядом `progress.meta` `{ rev, schemaVersion }`. Запись проверяет ревизию и схему – и meta, и собственную `schemaVersion` документа; непонятный документ считается более новым. Так окна не затирают друг друга, а старая версия приложения – прогресс новой схемы. Поднимая `SCHEMA_VERSION`, этот порядок сохранить.
- Распад (`decayProgress`) применяется при загрузке прогресса и при смене дня, до расчётов «Сегодня».
- Очередь разминки строится один раз на сессию; зерно даёт интерфейс (например, `crypto.getRandomValues` при старте).
