# Модуль 02. RAG (`rag`)

**Волна:** 1. **Объём:** около 37 понятий, 8 вопросов. Модуль служит эталоном формата: пять понятий и два листа вопросов уже написаны.

## Зачем

После модуля владелец может:

- за 30 секунд объяснить любой приём поиска или генерации: что это, когда применять, чем платишь;
- за 5 минут пройти конвейер по этапам и назвать, что ломается на каждом и чем это измеряется;
- за 35 минут спроектировать промышленный RAG под заданные документы, пользователей и цену ошибки.

## Вопросы

| id | Вид, минуты | Метка | О чём |
|---|---|---|---|
| `au55.q09` | объяснить, 5 | со слов рекрутёра | где в конвейере рождаются выдуманные ответы и как это лечить. **Эталон** |
| `au55.q16` | дизайн, 35 | из вакансии | поиск и ответы для врачей: источники, версии, отказ, безопасный запуск |
| `au55.q20` | дизайн, 35 | из вакансии | защищённый сервис ответов по документам на Azure для правительства штата |
| `au55.q43` | дизайн, 35 | из вакансии | поиск по реестру патентов и товарных знаков на Databricks |
| `au55.q46` | дизайн, 35 | из вакансии | промышленный RAG целиком, метрика на каждый этап. **Эталон** |
| `rag15.q1` | объяснить, 5 | практика | почему гибридный поиск обходит векторный |
| `rag15.q2` | объяснить, 5 | практика | когда добавлять переранжирование |
| `rag15.q3` | объяснить, 5 | практика | как искать причину ответов не по делу |

## Состояние

Написан и проверен 29.11.2026: 37 понятий и 8 листов, все со статусом `verified`. Пять понятий и листы `au55.q09`, `au55.q46` – эталон формата.

## Понятия

Инвентарь – отправная точка для автора. В скобках уровень: 1 – словарь, 2 – рабочий, 3 – senior. Полный `id` – `rag.<слаг>`.

**Конвейер**

- `pipeline` – RAG pipeline (1). Индексация заранее, поиск и генерация на каждый запрос.
- `failure-points` – Failure points of a RAG pipeline (3). Диагностика по этапам.

**Загрузка и разбиение**

- `document-parsing` – Layout-aware document parsing (2). Таблицы, заголовки, сканы.
- `chunking-fixed` – Fixed-size chunking (1).
- `chunk-overlap` – Chunk overlap (1).
- `chunking-structure-aware` – Structure-aware chunking (2). По заголовкам, с путём заголовков в каждом куске.
- `parent-child-retrieval` – Parent-child retrieval (2). Ищем по мелким кускам, отдаём крупный.
- `chunk-metadata` – Chunk metadata (2). Источник, версия, дата, права.
- `incremental-indexing` – Incremental indexing and deletion (3). Свежесть, удаление, пересчёт при смене модели.
- `contextual-retrieval` – Contextual retrieval (3). Контекст документа, приписанный к куску до индексации.

**Эмбеддинги и хранилище**

- `embedding-model` – Embedding model (1). Выбирается замером на своих вопросах.
- `similarity-metrics` – Similarity metrics (1). Косинус, скалярное произведение, евклидово расстояние.
- `ann-index` – Approximate nearest neighbour index (HNSW) (2). Полнота против скорости.
- `vector-store-choice` – Choosing a vector store (2). Управляемая база, своя или расширение к имеющейся БД.

**Поиск**

- `bm25` – BM25 (2).
- `hybrid-search` – Hybrid search (2). **Эталон.**
- `reciprocal-rank-fusion` – Reciprocal rank fusion (2). **Эталон.**
- `reranker` – Cross-encoder reranker (2). **Эталон.**
- `mmr` – Maximal marginal relevance (2). Релевантность против разнообразия.
- `metadata-filtering` – Metadata filtering (2).
- `permission-aware-retrieval` – Permission-aware retrieval (3). **Эталон.**
- `query-rewriting` – Query rewriting (multi-query, HyDE) (2).
- `top-k-and-thresholds` – Top-k and score thresholds (2).

**Генерация**

- `grounded-prompt` – Grounded prompt (1). Отвечать только по контексту.
- `citations` – Citations (2). Ссылка у каждого утверждения.
- `abstention` – Abstention (2). **Эталон.**
- `context-budget` – Context budget and ordering (2).
- `values-from-tools` – Exact values from tools, not from the model (3). Числа, даты, суммы.
- `claim-verification` – Claim verification (3). Проверка утверждений по цитатам до выдачи.

**Продвинутые схемы**

- `multi-hop-retrieval` – Multi-hop retrieval (3).
- `self-rag` – Self-RAG and corrective RAG (3).
- `agentic-rag` – Agentic RAG (3). Модель сама решает, что и когда искать.
- `graph-rag` – GraphRAG (3).

**Эксплуатация**

- `stale-index` – Stale index (2).
- `answer-cache` – Answer and semantic cache (3). Что кэшировать, когда сбрасывать.
- `index-versioning` – Index versioning and rollback (3).
- `rag-frameworks` – RAG frameworks (LangChain, LlamaIndex, Haystack) (1). Когда каркас помогает, а когда мешает.

## Акценты

Что должно звучать в ответах уровня senior:

- «Когда и зачем», а не «что это»: у каждого приёма есть условие применения и цена.
- Поиск и генерация оцениваются отдельно. У каждого этапа своя метрика.
- Права доступа проверяются внутри поиска, а не после него.
- Отказ от ответа – проектируемое поведение с двумя видами ошибок.
- Начинать с простого. Агентный RAG и GraphRAG – только когда замер показал, что без них не обойтись.
- В регулируемых областях: версии источников, точные значения из инструментов, след для аудита.

## Первоисточники

Названия – отправная точка. Точный адрес автор ставит после того, как открыл страницу.

- Lewis et al., 2020, «Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks».
- Robertson, Zaragoza, 2009, «The Probabilistic Relevance Framework: BM25 and Beyond».
- Cormack, Clarke, Buettcher, 2009, «Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods».
- Malkov, Yashunin, 2018, «Efficient and Robust Approximate Nearest Neighbor Search Using Hierarchical Navigable Small World Graphs».
- Carbonell, Goldstein, 1998, «The Use of MMR, Diversity-Based Reranking for Reordering Documents and Producing Summaries».
- Nogueira, Cho, 2019, «Passage Re-ranking with BERT»; документация Sentence-Transformers, раздел «Retrieve & Re-Rank».
- Gao et al., 2022, «Precise Zero-Shot Dense Retrieval without Relevance Labels» (HyDE).
- Asai et al., 2023, «Self-RAG»; Yan et al., 2024, «Corrective Retrieval Augmented Generation».
- Edge et al., 2024, «From Local to Global: A Graph RAG Approach to Query-Focused Summarization».
- Barnett et al., 2024, «Seven Failure Points When Engineering a Retrieval Augmented Generation System».
- Liu et al., 2023, «Lost in the Middle: How Language Models Use Long Contexts».
- Anthropic, 2024, «Introducing Contextual Retrieval».
- Microsoft Learn: Azure AI Search – гибридный поиск, ранжирование RRF, фильтры безопасности; Document Intelligence – модель разметки.
- Databricks: документация Vector Search.
- Документация векторных баз о фильтрации: Qdrant, pgvector.

## Связи

- `evals` – метрики поиска и ответа, судьи, гейт.
- `security` – права в поиске, инъекции в документах, отравление корпуса.
- `cloud` – Azure AI Search, Bedrock Knowledge Bases.
- `platform` – трассировка этапов, Databricks.
- `au-rules` – вопрос `au55.q45` о RAG по информации с грифом.

## Чего в модуле нет

- Устройства эмбеддинг-моделей и их обучения.
- Сравнения конкретных векторных баз по цене: это устаревает за месяцы.
