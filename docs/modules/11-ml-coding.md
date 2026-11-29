# Модуль 11. Классический ML и кодинг (`ml-coding`)

**Волна:** 3. **Объём:** около 33 понятий, 9 вопросов, 6 задач на кодинг.

## Зачем

Модуль рассчитан на раунды в продуктовых компаниях: классический ML, ранжирование и рекомендации, код руками. Все девять его вопросов записаны со слов кандидатов – это самая подтверждённая часть списка `au55`. После модуля владелец может:

- написать k-means и ограничитель частоты запросов без подсказок, проговаривая крайние случаи;
- объяснить two-tower модель от обучения до выкатки индекса;
- пройти раунд с ИИ-инструментом так, чтобы было видно, как он проверяет вывод;
- защитить домашнее задание: метрика, разбиение, базовые линии.

## Вопросы

| id | Вид, минуты | Метка | О чём |
|---|---|---|---|
| `au55.q01` | дизайн, 10 | со слов кандидата | перекос выдачи по полу: переранжирование и измерение |
| `au55.q02` | свой опыт, 5 | со слов кандидата | раунд с ИИ-инструментом и раунд без него |
| `au55.q05` | кодинг, 20 | со слов кандидата | ограничитель частоты; классификатор документов |
| `au55.q06` | дизайн, 20 | со слов кандидата | краулер для обучающих данных |
| `au55.q08` | дизайн, 20 | со слов кандидата | two-tower модель рекомендаций |
| `au55.q11` | кодинг, 20 | со слов кандидата | k-means на чистом Python |
| `au55.q12` | кодинг, 20 | со слов кандидата, восстановлен | обобщённые крестики-нолики вживую |
| `au55.q18` | кодинг, 10 | со слов кандидата | дописать функции в чужой ML-кодовой базе |
| `au55.q30` | разбор, 20 | со слов кандидата | рекомендательная система как домашнее задание с защитой |

## Понятия

В скобках уровень: 1 – словарь, 2 – рабочий, 3 – senior. Полный `id` – `ml-coding.<слаг>`.

**Кластеризация и классика**

- `kmeans` – k-means (1).
- `kmeans-plus-plus` – k-means++ initialisation (2).
- `kmeans-edge-cases` – Empty clusters and convergence (2).
- `clustering-evaluation` – Inertia, elbow and silhouette (2).
- `logistic-regression` – Logistic regression with gradient descent (1).
- `baseline-first` – Baseline first (1).

**Данные и оценка**

- `data-leakage` – Data leakage (2).
- `time-based-split` – Time-based split (2).
- `precision-recall-f1` – Precision, recall and F1 (1).
- `threshold-selection` – Cost-aware threshold (2).
- `classification-or-ranking` – Classification or ranking (2). Когда задача на самом деле о ранжировании.
- `ndcg-and-map` – nDCG and MAP (2).

**Рекомендации**

- `candidate-generation-and-ranking` – Candidate generation and ranking (2).
- `two-tower-model` – Two-tower model (2).
- `in-batch-negatives` – In-batch negatives and sampling-bias correction (3).
- `hard-negatives` – Hard negatives (3).
- `cold-start` – Cold start (2).
- `versioned-index-swap` – Versioned index swap (3).
- `business-rule-reranking` – Business-rule re-ranking (2).

**Честность выдачи**

- `exposure-vs-representation` – Exposure versus representation (3).
- `diversity-reranking` – Diversity re-ranking with a relevance floor (3).
- `ranking-fairness-metrics` – Fairness metrics for ranking (3).
- `sensitive-attribute-inference` – Risk of inferring sensitive attributes (3).

**Системные задачи**

- `rate-limiter-algorithms` – Rate limiter algorithms (2). Token bucket и скользящее окно.
- `distributed-rate-limiting` – Distributed rate limiting (3). Атомарный счётчик; для LLM – лимит по токенам, а не только по запросам.
- `crawler-politeness` – Crawler politeness and opt-outs (2).
- `crawl-provenance` – Crawl provenance (3).
- `near-duplicate-detection` – Near-duplicate detection (3).
- `crawl-traps` – Crawl traps (2).

**Раунды**

- `ai-assisted-coding-round` – AI-assisted coding round (2). Базовая линия, узкие проверяемые запросы, тесты, комментарий вслух.
- `reading-unfamiliar-code` – Reading unfamiliar code (2). Сигнатуры и места вызова раньше кода.
- `board-win-check` – Win check on an N by N board (2).
- `take-home-presentation` – Presenting a take-home (2).

## Задачи на кодинг

Папка `katas/`, этап 4. У каждой задачи – условие, тесты и эталонное решение. Решаются локально на время.

1. k-means на чистом Python с оценкой результата.
2. Логистическая регрессия с градиентным спуском.
3. Ограничитель частоты: token bucket и скользящее окно.
4. Обобщённые крестики-нолики: поле N на N, K в ряд, проверка победы за ход.
5. MinHash для поиска почти одинаковых документов.
6. nDCG и переранжирование с порогом релевантности.

## Акценты

- Сначала базовая линия и метрика, потом сложная модель.
- В кодинге: условие вслух, тесты до оптимизации, крайние случаи, оценка сложности.
- В раунде с ИИ-инструментом оценивают, как кандидат проверяет вывод инструмента.
- В задаче о перекосе выдачи честность измеряют рядом с релевантностью и называют риск определения пола по изображению.
- В домашнем задании ценят метрику, разбиение по времени, сильные базовые линии и внятную защиту.

## Первоисточники

- Lloyd, 1982, «Least Squares Quantization in PCM»; Arthur, Vassilvitskii, 2007, «k-means++: The Advantages of Careful Seeding».
- Rousseeuw, 1987, «Silhouettes: A Graphical Aid to the Interpretation and Validation of Cluster Analysis».
- Covington, Adams, Sargin, 2016, «Deep Neural Networks for YouTube Recommendations».
- Yi et al., 2019, «Sampling-Bias-Corrected Neural Modeling for Large Corpus Item Recommendations».
- Geyik, Ambler, Kenthapadi, 2019, «Fairness-Aware Ranking in Search & Recommendation Systems with Application to LinkedIn Talent Search».
- Singh, Joachims, 2018, «Fairness of Exposure in Rankings».
- Jarvelin, Kekalainen, 2002, «Cumulated Gain-Based Evaluation of IR Techniques».
- Broder, 1997, «On the Resemblance and Containment of Documents».
- RFC 9309, Robots Exclusion Protocol; ISO 28500, формат WARC.
- Документация scikit-learn: кластеризация, оценка моделей.
- Kohavi, Tang, Xu, «Trustworthy Online Controlled Experiments».

## Связи

- `evals` – метрики ранжирования, A/B-тесты.
- `serving` – лимит по токенам.
- `delivery` – рассказ о своём использовании ИИ-инструментов.
- `rag` – векторный поиск ближайших соседей.

## Чего в модуле нет

- Глубокого обучения на уровне написания архитектур.
- Алгоритмических задач вне перечисленных тем.
