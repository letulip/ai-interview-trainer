# Модуль 01. Основы LLM (`llm`)

**Волна:** 3. **Объём:** около 28 понятий, 3 вопроса.

## Зачем

В источниках прямых вопросов по этой теме нет, но на ней стоят ответы остальных модулей. После модуля владелец может:

- без формул, но точно объяснить, что происходит внутри одного вызова модели;
- связать механику с решениями дизайна: откуда задержка, почему ответы разные, почему модель уверенно ошибается;
- не путать близкие понятия: эмбеддинги токенов и эмбеддинги для поиска, окно контекста и память, дообучение и RAG.

## Вопросы

| id | Вид, минуты | Метка | О чём |
|---|---|---|---|
| `own.llm-first-token` | объяснить, 5 | наш | путь запроса от промпта до первого токена |
| `own.llm-nondeterminism` | объяснить, 5 | наш | почему ответы разные и как тестировать недетерминированный конвейер |
| `own.llm-hallucination` | объяснить, 5 | наш | почему модель уверенно говорит неправду и что это значит для дизайна |

## Понятия

В скобках уровень: 1 – словарь, 2 – рабочий, 3 – senior. Полный `id` – `llm.<слаг>`.

**Текст и токены**

- `token` – Token (1).
- `tokenizer` – Tokenizer (2). Почему разные модели считают токены по-разному и почему редкие слова и код дороже.
- `context-window` – Context window (1).
- `token-embedding` – Token embedding (1). Не путать с эмбеддингами для поиска из модуля `rag`.
- `chat-template` – Chat template and roles (2). Как сообщения разных ролей превращаются в одну последовательность.

**Как модель считает**

- `transformer-block` – Transformer block (2).
- `self-attention` – Self-attention (2).
- `positional-encoding` – Positional encoding (3).
- `autoregressive-decoding` – Autoregressive decoding (1). Токен за токеном.
- `logits-and-softmax` – Logits and softmax (2).
- `mixture-of-experts` – Mixture of experts (3).

**Выборка**

- `temperature` – Temperature (1).
- `top-p-and-top-k` – Top-p and top-k sampling (2).
- `greedy-vs-sampling` – Greedy decoding versus sampling (2).
- `nondeterminism` – Sources of non-determinism (3). Выборка, батчинг и арифметика с плавающей точкой, смена версии модели.

**Обучение**

- `pretraining` – Pretraining (1).
- `instruction-tuning` – Instruction tuning (2).
- `preference-tuning` – Preference tuning (3). RLHF и DPO на уровне идеи.
- `knowledge-cutoff` – Knowledge cutoff (1).
- `hallucination` – Hallucination (2). Почему возникает.

**Управление выводом**

- `system-prompt` – System prompt (1).
- `few-shot-examples` – Few-shot examples (1).
- `reasoning-tokens` – Reasoning tokens (2). Модели с рассуждением: бюджет и когда он окупается.
- `structured-output` – Structured output (2). Механика; надёжность в системе – в модуле `agents`.
- `tool-calling` – Tool calling (2). Механика на уровне сообщений; проектирование – в модуле `agents`.
- `prompt-caching` – Prompt caching (2). Что кэшируется; цена – в модуле `serving`.
- `lost-in-the-middle` – Lost in the middle (2). Положение информации в длинном контексте.
- `multimodal-input` – Multimodal input (2). Картинки и документы как токены.

## Акценты

- Объяснение без формул, но точное: модель выдаёт распределение по следующему токену, и из него выбирают.
- Каждое понятие связано с решением: длинный промпт увеличивает время до первого токена; нулевая температура не делает систему детерминированной; модель не знает, чего она не знает, поэтому отказ от ответа проектируют.
- Различать то, что модель умеет по устройству, и то, что добавляет обвязка вокруг неё.

## Первоисточники

- Vaswani et al., 2017, «Attention Is All You Need».
- Sennrich et al., 2016, «Neural Machine Translation of Rare Words with Subword Units» – BPE.
- Su et al., 2021, «RoFormer: Enhanced Transformer with Rotary Position Embedding».
- Holtzman et al., 2019, «The Curious Case of Neural Text Degeneration» – выборка top-p.
- Ouyang et al., 2022, «Training language models to follow instructions with human feedback».
- Rafailov et al., 2023, «Direct Preference Optimization».
- Liu et al., 2023, «Lost in the Middle: How Language Models Use Long Contexts».
- Stanford CME295 «Transformers & Large Language Models», осень 2025, лекции 1–6 – учебная опора.
- Документация провайдеров моделей: структурированный вывод, вызов инструментов, кэширование промптов, рассуждение.
- Hugging Face: документация по токенизаторам и шаблонам чата.

## Связи

- `serving` – KV-кэш, анатомия задержки, цена.
- `agents` – вызов инструментов и структурированный вывод в системе.
- `rag` – эмбеддинги для поиска, отказ от ответа.
- `evals` – тестирование недетерминированных систем.

## Чего в модуле нет

- Вывода формул и обучения моделей с нуля.
- Архитектур до трансформеров.
