# Эталонные карточки

Пять понятий и два листа вопросов модуля `rag` в читаемом виде. По ним утверждается формат, и по ним же авторы пишут остальные модули.

Карточки ниже напечатаны из `content/modules/rag/`: править их нужно там. Вступление написано вручную, а сами карточки печатает команда:

```bash
npm run --silent render -- rag --ids rag.hybrid-search,rag.reciprocal-rank-fusion,rag.reranker,rag.abstention,rag.permission-aware-retrieval,au55.q09,au55.q46
```

Все семь карточек прошли независимую проверку 29.11.2026, статус `verified`. При проверке две из них стали точнее: у гибридного поиска и поиска с учётом прав уточнена цена.

## Как карточка выглядит в приложении

- **Понятие, сторона «термин».** На экране название. Владелец объясняет: что это, когда применять, чем платишь. На обороте – три английских абзаца, пример и пояснение.
- **Понятие, сторона «ситуация».** На экране ситуация. Владелец называет приём и объясняет выбор. На обороте – название и то же самое.
- **Вопрос.** На экране вопрос и таймер. После записи открывается чек-лист, затем скелет ответа, промахи и встречные вопросы.

## Понятия

### Hybrid search · уровень 2 · verified

`rag.hybrid-search` · Гибридный поиск

**Что это.** Run a keyword search (BM25) and a vector search for the same query, then merge the two ranked lists into one.

**Когда.** Use it when queries mix meaning with exact tokens – product codes, names, error strings, clause numbers – which embeddings tend to blur.

**Цена.** You maintain a keyword index next to the vector index – in one engine such as Azure AI Search, or in two systems you must keep in sync – tune a fusion step, and pay more latency than for a single search.

**Пример.** Azure AI Search runs the full-text and vector queries in parallel and merges the results with reciprocal rank fusion.

**Ситуация (обратная сторона).** Vector retrieval returns passages on the right topic but keeps missing the one that contains the exact part number the user typed. What do you change first?

**Пояснение.** Это два поиска по одному запросу: по словам (BM25) и по смыслу (векторный), а затем слияние двух списков. Векторы хорошо ловят перефразировки, но размывают точные токены: артикулы, фамилии, коды ошибок, номера пунктов. Поиск по словам ловит именно их. Плата – индекс по словам рядом с векторным (в одном движке, как Azure AI Search, или в отдельной системе, которую придётся синхронизировать), шаг слияния, который надо настроить, и чуть большая задержка.

**Связано:** `rag.reciprocal-rank-fusion`, `rag.reranker`

**Источники:** [Microsoft Learn. Hybrid search using vectors and full-text search in Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/hybrid-search-overview) (2026-11-29); [Robertson, Zaragoza (2009). The Probabilistic Relevance Framework: BM25 and Beyond](https://www.staff.city.ac.uk/~sbrp622/papers/foundations_bm25_review.pdf) (2026-11-29); [Anthropic (2024). Introducing Contextual Retrieval](https://www.anthropic.com/research/contextual-retrieval) (2026-11-29)

### Reciprocal rank fusion (RRF) · уровень 2 · verified

`rag.reciprocal-rank-fusion` · Слияние по обратным рангам

**Что это.** A way to merge ranked lists using positions only: each document scores the sum of 1 / (k + rank) over the lists it appears in.

**Когда.** Use it to combine BM25 and vector results, whose raw scores sit on different scales and cannot simply be added.

**Цена.** It throws the scores away, so a clear winner and a near-tie look the same, and it trusts every retriever equally unless you add weights.

**Пример.** The original paper fixed k at 60. A document ranked 1st in one list and 3rd in the other scores 1/61 + 1/63, about 0.032.

**Ситуация (обратная сторона).** One retriever returns scores in the tens, the other returns cosine similarities between 0 and 1. How do you merge the two result lists without normalising the scores?

**Пояснение.** Способ слить несколько ранжированных списков, глядя только на места, а не на оценки. За каждый список документ получает 1 / (k + место), вклады складываются. Это удобно, когда оценки несравнимы: у BM25 одна шкала, у косинусной близости другая. Обратная сторона: метод не видит, насколько первый результат оторвался от второго, и считает оба поиска одинаково надёжными.

**Связано:** `rag.hybrid-search`

**Источники:** [Cormack, Clarke, Buettcher (2009). Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods](https://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf) (2026-11-29); [Microsoft Learn. Relevance scoring in hybrid search using Reciprocal Rank Fusion (RRF)](https://learn.microsoft.com/en-us/azure/search/hybrid-search-ranking) (2026-11-29)

### Cross-encoder reranker · уровень 2 · verified

`rag.reranker` · Переранжирование кросс-энкодером

**Что это.** A second-stage model that reads the query and one candidate passage together and outputs a relevance score; the candidates are then reordered by that score.

**Когда.** Use it when the right passage is usually among the first 50 to 100 candidates but too rarely among the few that reach the prompt.

**Цена.** One model pass per candidate, so latency and cost grow with the candidate count. It cannot rescue a passage that retrieval never returned.

**Пример.** Retrieve about 100 candidates with BM25 or a bi-encoder, score each against the query with a cross-encoder, and pass the best 5 to 10 to the model.

**Ситуация (обратная сторона).** Recall at 50 is high but recall at 5 is poor: the answer is retrieved, just ranked too low to reach the prompt. What do you add?

**Пояснение.** Вторая ступень поиска. Первая быстро достаёт около сотни кандидатов, вторая читает запрос вместе с каждым кандидатом и ставит оценку релевантности. Такая модель точнее, потому что видит запрос и текст одновременно, но прогонять её по всему корпусу слишком медленно. Помогает, когда нужный отрывок найден, но стоит низко. Если отрывка среди кандидатов нет, переранжирование его не спасёт.

**Связано:** `rag.hybrid-search`

**Источники:** [Sentence Transformers documentation. Retrieve & Re-Rank](https://sbert.net/examples/sentence_transformer/applications/retrieve_rerank/README.html) (2026-11-29); [Nogueira, Cho (2019). Passage Re-ranking with BERT](https://arxiv.org/abs/1901.04085) (2026-11-29)

### Abstention · уровень 2 · verified

`rag.abstention` · Отказ от ответа

**Что это.** The system declines to answer, and says so, when the retrieved context does not support an answer.

**Когда.** Use it wherever a confident wrong answer costs more than no answer: policy, medical, financial and legal questions.

**Цена.** Set the bar too high and it refuses questions it could answer. You need a labelled set of unanswerable questions to tune it and to keep both error types in view.

**Пример.** Track two numbers: how often it declines questions that have no answer in the corpus, and how often it wrongly declines questions that do.

**Ситуация (обратная сторона).** A user asks about a policy that is not in the corpus, and the assistant invents a plausible answer. What behaviour do you add, and how do you test it?

**Пояснение.** Система прямо говорит «не знаю», когда в найденном контексте нет опоры для ответа. Это проектируемое поведение, а не удача: модели дают явное разрешение не отвечать и проверяют его на наборе вопросов без ответа. Ошибок два вида: выдумать ответ там, где его нет, и отказаться там, где он есть. Следить надо за обеими, иначе система станет либо лживой, либо бесполезной.

**Источники:** [Claude Platform Docs. Reduce hallucinations](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations) (2026-11-29); [Wen et al. (2024). Know Your Limits: A Survey of Abstention in Large Language Models](https://arxiv.org/abs/2407.18418) (2026-11-29)

### Permission-aware retrieval · уровень 3 · verified

`rag.permission-aware-retrieval` · Поиск с учётом прав доступа

**Что это.** Each chunk carries the access rights of its source document, and the search itself filters by the caller's identity and groups, so the model never sees text the user may not read.

**Когда.** Use it whenever one index serves users with different permissions, which is almost every enterprise assistant.

**Цена.** Permissions must be copied into the index and kept fresh. Filtering after the search instead of inside it can return too few results, and the unauthorised text has already left the index.

**Пример.** As of November 2026, Azure AI Search offers two families: security filters that your application adds to every query, and native filtering that checks the end user's Entra token, sent in its own header, against permissions indexed with each document.

**Ситуация (обратная сторона).** One index holds HR and finance documents for the whole company. How do you make sure an answer never draws on a document the asker cannot open?

**Пояснение.** У каждого куска хранятся права исходного документа, а поиск сам отсекает то, что спрашивающему видеть нельзя. Тогда запретный текст вообще не доходит до модели. Фильтровать после поиска плохо по двум причинам: в выдаче может остаться меньше результатов, чем нужно, а чужие отрывки уже покинули индекс. Главная трудность – держать права в индексе свежими: документу сменили список доступа, а индекс ещё помнит старый (у Azure для ACL из ADLS снимок обновляется примерно раз в сутки). Членство в группах проверяется по токену в момент запроса, и у него своя задержка из-за кэшей.

**Источники:** [Microsoft Learn. Security filters for trimming results in Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/search-security-trimming-for-azure-search) (2026-11-29); [Microsoft Learn. Document-level access control in Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview) (2026-11-29); [OWASP Gen AI Security Project. LLM08:2025 Vector and Embedding Weaknesses](https://genai.owasp.org/llmrisk/llm082025-vector-and-embedding-weaknesses/) (2026-11-29); [Qdrant documentation. Filtering in Vector Search: When to Use What](https://qdrant.tech/documentation/search-design/vector-search-filtering/) (2026-11-29)

## Вопросы

### au55.q09 · объяснить · 5 минут · со слов рекрутёра или сервиса подготовки · банк или крупная компания · verified

**Вопрос.** Where can a RAG pipeline go wrong in ways that lead to hallucinated answers, and how would you reduce the risk at each point?

*По-русски:* В каких местах RAG-конвейера возникают ошибки, которые приводят к выдуманным ответам, и как снизить риск в каждом?

Откуда: au55 · Q09 · Macquarie · AI Engineer · 2026

**Что уточнить**

- What do the documents look like: clean text, or PDFs with tables and scans?
- What does a wrong answer cost here, and is declining to answer acceptable?
- Do we have labelled questions, so that each stage can be measured on its own?

**Скелет ответа**

1. **Frame.** In RAG a hallucination is usually a pipeline failure before it is a model failure. I walk the stages in order and name what breaks at each one.
2. **Missing content.** First, the answer may not be in the corpus at all. The fix is abstention: the system says it does not know instead of improvising.
3. **Parsing and chunking.** Tables get flattened, headings are lost, a rule is cut in half. I use layout-aware parsing and chunks that follow the document structure and carry their heading path.
4. **Retrieval and ranking.** The right passage is not retrieved, or it is ranked too low to reach the prompt. Hybrid search and a reranker address that, and I measure recall at k on labelled questions.
5. **Context assembly.** Too many passages, stale versions or conflicting ones. I pass fewer and better passages, filter by document version and date, and remove duplicates.
6. **Generation.** The passage is in the context and the model still answers from memory or blends sources. I instruct it to answer only from the context with a citation per claim, and I take exact figures from data or tools, not from the model.
7. **Verification.** Before an answer goes out I check that each claim is supported by its cited passage: with code where possible, with a judge model where not.
8. **Regulated setting.** For a bank I version the index, the prompts and the model, and keep a trace so that any answer can be reconstructed later.
9. **Close.** Each stage gets its own metric, so we know where a failure sits instead of blaming the model.

**Чек-лист сильного ответа**

- [ ] (a) Walks the pipeline stage by stage instead of listing general tips
- [ ] (b) Separates 'not retrieved' from 'retrieved but not used correctly'
- [ ] (c) Names parsing and chunking as a source of errors
- [ ] (d) Abstention when the corpus or the context does not contain the answer
- [ ] (e) Citations, and a check that each claim is supported
- [ ] (f) Exact figures taken from data or tools, not generated
- [ ] (g) A separate metric for each stage
- [ ] (h) Versioning and an audit trail for a regulated setting

**Типичные промахи**

- Blaming the model and proposing only a better prompt or a bigger model.
- Treating retrieval and generation as one black box with a single accuracy number.

**Встречные вопросы**

- The right passage is in the context and the answer is still wrong. What do you check?
- How do you decide which stage to fix first?
- An auditor asks why the assistant gave a particular answer last month. What can you show?

**Пояснение.** Проверяют, видишь ли ты RAG как конвейер, где у каждой ступени свой способ сломаться, или как «модель плюс база». Сильный ответ идёт по этапам и разделяет два разных случая: нужного отрывка нет в выдаче и отрывок есть, но модель его не использовала. Сыплются обычно на том, что всё лечат промптом и не называют, чем измерить каждый этап. Вопрос приписан банку, поэтому в конце ждут версии и след для аудита.

**Понятия:** `rag.abstention`, `rag.hybrid-search`, `rag.reranker`, `evals.recall-at-k`, `evals.faithfulness`, `rag.failure-points`, `rag.document-parsing`, `rag.chunking-structure-aware`, `rag.chunk-metadata`, `rag.context-budget`, `rag.grounded-prompt`, `rag.citations`, `rag.values-from-tools`, `rag.claim-verification`, `rag.index-versioning`

**Источники:** [Barnett et al. (2024). Seven Failure Points When Engineering a Retrieval Augmented Generation System](https://arxiv.org/abs/2401.05856) (2026-11-29); [Claude Platform Docs. Reduce hallucinations](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations) (2026-11-29); [Es et al. (2023). RAGAS: Automated Evaluation of Retrieval Augmented Generation](https://arxiv.org/abs/2309.15217) (2026-11-29)

### au55.q46 · дизайн · 35 минут · выведен из вакансии или политики · любой работодатель · verified

**Вопрос.** Design a production RAG system from end to end – ingestion, chunking, retrieval, reranking, generation and evaluation – and say what you measure at each stage.

*По-русски:* Спроектируй промышленную RAG-систему целиком – загрузка, разбиение, поиск, переранжирование, генерация и оценка – и скажи, что ты измеряешь на каждом этапе.

Откуда: au55 · Q46 · Core question (every hub)

**Что уточнить**

- Who are the users and what do they ask: lookups, how-to questions, comparisons?
- How big is the corpus, in what formats, and how often does it change?
- Do different users have different access rights to the documents?
- What does a wrong answer cost, and what latency and cost per answer can we afford?

**Скелет ответа**

1. **Requirements and targets.** I start from the users, the corpus and the cost of a wrong answer, then fix targets before any design: answer quality, recall at k, refusal correctness, p95 latency and cost per answer.
2. **Ingestion.** Layout-aware parsing, then chunks that follow the document structure and carry their heading path. Every chunk keeps metadata: source, version, date and access rights. Updates and deletions flow through the same pipeline, and I check parsing on a sample of documents.
3. **Indexing.** I pick the embedding model by measuring it on our own questions, and I keep a keyword index next to the vector index.
4. **Retrieval.** Hybrid search with rank fusion, with the access filter applied inside the query. I take 50 to 100 candidates. The metric here is recall at k on labelled questions.
5. **Reranking.** A cross-encoder reorders the candidates and I pass the best 5 to 10 to the model. I keep this step only if the gain in ranking quality on the labelled set justifies the added latency.
6. **Generation.** The prompt allows answers only from the supplied context, with a citation for each claim, and tells the model to say it does not know when the context is silent. Exact figures come from data or tools.
7. **Evaluation.** A golden set built from real questions and split into slices. Retrieval and generation are scored separately, the judge model is checked against human labels, and the suite runs in CI as a release gate.
8. **Operations.** Every stage is traced, so an answer can be followed back to its passages, model version and cost. I sample production traffic for quality, version the index so it can be rolled back, and feed failures back into the golden set.
9. **Trade-offs.** I leave out query rewriting, agentic loops and graph retrieval until measurements show that the simple pipeline cannot meet the targets.

**Чек-лист сильного ответа**

- [ ] (a) Asks about the corpus, the users, access rights and the cost of a wrong answer before designing
- [ ] (b) States measurable targets up front: quality, latency and cost
- [ ] (c) Structure-aware chunking with metadata, including updates and deletions
- [ ] (d) Hybrid retrieval with fusion, followed by reranking
- [ ] (e) Access control applied inside the search, not after it
- [ ] (f) Grounded generation with citations and abstention
- [ ] (g) Retrieval evaluated separately from generation on a labelled set
- [ ] (h) Names a metric for every stage
- [ ] (i) A release gate plus production monitoring, with failures fed back
- [ ] (j) Says what was left out and why

**Типичные промахи**

- Starting with a vector database and a framework before asking about the documents and the users.
- Giving one end-to-end accuracy number and no metric per stage.
- Forgetting deletion, freshness and access rights.

**Встречные вопросы**

- Recall at 10 is 0.9 and users still complain. Where do you look?
- A document is deleted for legal reasons. How fast does it disappear from answers, and how do you prove it?
- How does the design change at ten million documents, or with fifty tenants?
- When would you add query rewriting or an agentic loop?

**Пояснение.** Это главный вопрос на дизайн по RAG, и в его формулировке есть подсказка: «что ты измеряешь на каждом этапе». Проверяют, ведёшь ли ты дизайн от требований и метрик или от списка модных инструментов. Сильный ответ начинается с вопросов о документах, пользователях и цене ошибки, идёт по этапам и у каждого называет метрику. Сыплются на трёх вещах: одна общая цифра качества вместо метрик по этапам, проверка прав после поиска вместо фильтра внутри него, забытые удаление и свежесть.

**Понятия:** `rag.hybrid-search`, `rag.reciprocal-rank-fusion`, `rag.reranker`, `rag.permission-aware-retrieval`, `rag.abstention`, `evals.golden-set`, `evals.recall-at-k`, `evals.ci-gate`, `rag.pipeline`, `rag.failure-points`, `rag.document-parsing`, `rag.chunking-structure-aware`, `rag.chunk-metadata`, `rag.incremental-indexing`, `rag.embedding-model`, `rag.bm25`, `rag.top-k-and-thresholds`, `rag.grounded-prompt`, `rag.citations`, `rag.values-from-tools`, `rag.index-versioning`, `rag.query-rewriting`, `rag.agentic-rag`, `rag.graph-rag`

**Источники:** [Microsoft Learn. Hybrid search using vectors and full-text search in Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/hybrid-search-overview) (2026-11-29); [Cormack, Clarke, Buettcher (2009). Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods](https://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf) (2026-11-29); [Sentence Transformers documentation. Retrieve & Re-Rank](https://sbert.net/examples/sentence_transformer/applications/retrieve_rerank/README.html) (2026-11-29); [OWASP Gen AI Security Project. LLM08:2025 Vector and Embedding Weaknesses](https://genai.owasp.org/llmrisk/llm082025-vector-and-embedding-weaknesses/) (2026-11-29); [Claude Platform Docs. Reduce hallucinations](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations) (2026-11-29); [Es et al. (2023). RAGAS: Automated Evaluation of Retrieval Augmented Generation](https://arxiv.org/abs/2309.15217) (2026-11-29); [Barnett et al. (2024). Seven Failure Points When Engineering a Retrieval Augmented Generation System](https://arxiv.org/abs/2401.05856) (2026-11-29)
