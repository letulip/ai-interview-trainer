# Модуль 04. Оценка качества (`evals`)

**Волна:** 1. **Объём:** около 36 понятий, 6 вопросов.

**Состояние:** написан и проверен 29.11.2026 – 36 понятий и 6 листов, все со статусом `verified`.

## Зачем

После модуля владелец может:

- построить оценку LLM-системы от эталонного набора до гейта в CI и наблюдения на живом трафике;
- объяснить, почему LLM-судье можно верить и как это проверяется;
- описать оценку агента по результату, пути и стоимости;
- составить план тестирования для регулируемой среды.

## Вопросы

| id | Вид, минуты | Метка | О чём |
|---|---|---|---|
| `au55.q03` | объяснить, 5 | со слов кандидата | оценка LLM-системы до релиза и на живом трафике |
| `au55.q23` | объяснить, 10 | из вакансии | тестирование LLM-функции в государственном сервисе |
| `au55.q29` | объяснить, 10 | из вакансии | оценка, бенчмарк и улучшение агента |
| `au55.q42` | дизайн, 20 | из вакансии | план TEVV для инструмента аналитиков Минобороны |
| `au55.q50` | дизайн, 20 | из вакансии | стенд оценки в CI, который блокирует плохие релизы |
| `rag15.q4` | объяснить, 5 | практика | оценка поиска и генерации по отдельности |

## Понятия

В скобках уровень: 1 – словарь, 2 – рабочий, 3 – senior. Полный `id` – `evals.<слаг>`.

**Наборы данных**

- `golden-set` – Golden set (1). Из реальных вопросов, с эталонными ответами.
- `slices` – Slices (2). По типу запроса, клиенту, сложности.
- `adversarial-set` – Adversarial set (2).
- `regression-set` – Regression set (2). Прошлые отказы.
- `holdout-set` – Frozen hold-out set (3).

**Метрики поиска**

- `recall-at-k` – Recall@k (1).
- `precision-at-k` – Precision@k (1).
- `mrr` – Mean reciprocal rank (2).
- `ndcg` – nDCG (2).

**Метрики ответа**

- `faithfulness` – Faithfulness (groundedness) (2).
- `answer-relevance` – Answer relevance (2).
- `citation-precision` – Citation precision (3).
- `refusal-correctness` – Refusal correctness (2). Два вида ошибок отказа.
- `deterministic-checks` – Deterministic checks before judges (2). Схема, ссылки, числа.

**Судьи**

- `llm-judge` – LLM judge with a rubric (2).
- `pairwise-judging` – Pairwise judging (3).
- `judge-calibration` – Judge calibration against human labels (3). Согласие по срезам; перепроверка при смене модели судьи.
- `judge-biases` – Judge biases (3). Позиция, многословие, предпочтение собственных ответов.
- `inter-annotator-agreement` – Inter-annotator agreement (3).

**Гейт и статистика**

- `ci-gate` – Evaluation gate in CI (2). Пороги по срезам против базовой линии.
- `eval-variance` – Variance and repeated runs (3).
- `confidence-intervals` – Confidence intervals for eval scores (3).
- `acceptance-thresholds` – Acceptance thresholds agreed in advance (2).

**Онлайн**

- `online-sampling` – Sampled judging of production traces (2).
- `ab-testing` – A/B testing with guardrail metrics (2).
- `user-signals` – User signals (2). Редкие и смещённые.
- `feedback-loop` – Failures fed back into the golden set (2).

**Агенты**

- `outcome-eval` – Outcome evaluation (2). Проверяемое конечное состояние.
- `trajectory-eval` – Trajectory evaluation (3). Вызовы инструментов, шаги, стоимость.
- `failure-clustering` – Failure clustering (2). Анализ ошибок раньше новых метрик.

**Тестирование шире**

- `metamorphic-testing` – Metamorphic testing (3).
- `fairness-testing` – Fairness testing (3).
- `load-testing` – Load and latency testing (2).
- `verification-vs-validation` – Verification versus validation (3). Основа плана TEVV.
- `automation-bias` – Automation bias in human trials (3).
- `eval-tooling` – Evaluation tooling (1). Что считают RAGAS, DeepEval и подобные и чего они не заменяют.

## Акценты

- Оценка следует за задачей: сначала назвать систему и цену ошибки.
- Поиск оценивается отдельно от генерации.
- Детерминированные проверки идут раньше судей.
- Судье верят только после сверки с человеческой разметкой, по срезам.
- Гейт сравнивает с базовой линией и учитывает разброс между прогонами.
- Сигналы пользователей никогда не бывают единственным источником.
- У агента оценивают результат, путь и стоимость, с повторными прогонами.
- Сначала анализ ошибок и самое дешёвое исправление, потом новые метрики.

## Первоисточники

- Es et al., 2023, «RAGAS: Automated Evaluation of Retrieval Augmented Generation»; документация RAGAS и DeepEval.
- Zheng et al., 2023, «Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena».
- Shankar et al., 2024, «Who Validates the Validators?».
- Cohen, 1960, «A Coefficient of Agreement for Nominal Scales».
- Miller, 2024, «Adding Error Bars to Evals».
- Yao et al., 2024, «τ-bench» – повторные прогоны агента.
- Jarvelin, Kekalainen, 2002, «Cumulated Gain-Based Evaluation of IR Techniques».
- Ribeiro et al., 2020, «Beyond Accuracy: Behavioral Testing of NLP Models with CheckList».
- NIST AI RMF 1.0 (NIST AI 100-1) – термин TEVV.
- Kohavi, Tang, Xu, «Trustworthy Online Controlled Experiments».
- Документация провайдеров моделей о построении тестов и критериев успеха.

## Связи

- `rag` – что именно измеряется на каждом этапе.
- `agents` – тесты траекторий.
- `platform` – трассы как источник данных, гейт в конвейере выкладки.
- `security` – тесты на инъекции в CI, независимый red team.
- `au-rules` – требования к оценке в государственных и оборонных системах.

## Чего в модуле нет

- Академических бенчмарков моделей и таблиц лидеров.
- BLEU и ROUGE как основных метрик: они упоминаются только как типичный промах.
