# Модуль 06. Подача моделей, стоимость и задержка (`serving`)

**Волна:** 2. **Объём:** около 33 понятий, 6 вопросов, 8 расчётов.

## Зачем

После модуля владелец может:

- разложить задержку ответа на части и сказать, чем лечится каждая;
- вслух прикинуть память, число GPU и цену запроса для заданной модели и нагрузки;
- объяснить квантование, дистилляцию и LoRA на уровне «что это, когда, чем платишь»;
- обосновать выбор между промптингом, RAG и дообучением.

## Вопросы

| id | Вид, минуты | Метка | О чём |
|---|---|---|---|
| `au55.q04` | объяснить, 5 | со слов кандидата | снижение задержки, дистилляция «учитель – ученик» |
| `au55.q10` | свой опыт, 5 | со слов кандидата | самая большая модель, которую обучал сам |
| `au55.q38` | дизайн, 20 | практика, восстановлен | расчёт локального инференса для модели на 70 млрд параметров |
| `au55.q52` | дизайн, 20 | из вакансии | своя подача открытой модели, расчёт железа, цена запроса |
| `au55.q54` | объяснить, 10 | из вакансии | промптинг, RAG или дообучение |
| `own.million-queries-cost` | разбор, 10 | наш | миллион вызовов в день: где искать экономию |

## Понятия

В скобках уровень: 1 – словарь, 2 – рабочий, 3 – senior. Полный `id` – `serving.<слаг>`.

**Анатомия задержки**

- `ttft-and-tps` – Time to first token and tokens per second (1).
- `prefill-vs-decode` – Prefill versus decode (2).
- `kv-cache` – KV cache (2).
- `streaming` – Streaming (1).
- `latency-percentiles` – Latency percentiles (1). p50, p95, p99.

**Пропускная способность**

- `continuous-batching` – Continuous batching (2).
- `throughput-vs-latency` – Throughput versus latency (2).
- `inference-engines` – Inference engines (2). vLLM, TGI, llama.cpp, Triton: для чего каждый.
- `autoscaling-signals` – Autoscaling signals (3). Длина очереди и заполнение KV-кэша, а не загрузка CPU.
- `cold-start` – Cold start (2).

**Память и железо**

- `weights-memory` – Memory for weights (2). Число параметров на число байт.
- `kv-cache-memory` – Memory for the KV cache (3).
- `gpu-sizing` – GPU sizing (3).
- `multi-gpu-serving` – Multi-GPU serving (3).
- `quantisation` – Quantisation (2). 8 и 4 бита; качество проверяется на своих тестах.
- `speculative-decoding` – Speculative decoding (3).

**Меньше и дешевле**

- `distillation` – Knowledge distillation (2). Учитель, ученик, мягкие метки, температура.
- `sequence-level-distillation` – Sequence-level distillation (3).
- `model-routing` – Model routing and cascades (2).
- `prompt-caching` – Prompt caching (2).
- `response-cache` – Response and semantic cache (2).
- `batch-processing` – Batch processing for offline work (2).
- `token-budgets` – Token budgets (2). Лимит вывода, обрезка контекста.

**Дообучение**

- `prompt-rag-finetune` – Prompting, RAG or fine-tuning (2). Решают по тому, чего не хватает: знания, поведения или формата.
- `full-finetuning` – Full fine-tuning (2).
- `lora` – LoRA (2).
- `qlora` – QLoRA (3).
- `catastrophic-forgetting` – Catastrophic forgetting (3).
- `finetune-safety` – Safe fine-tuning process (3). Отложенный набор, проверка на регресс и безопасность, версии, канарейка.

**Цена**

- `cost-per-request` – Cost per request (2). Цена GPU в час, пропускная способность, загрузка.
- `utilisation` – Utilisation (2). Простаивающий GPU тоже стоит денег.
- `api-vs-self-hosting` – API versus self-hosting (3). Точка безубыточности с учётом людей.
- `benchmarking-at-target` – Benchmarking at your latency target (3).

## Расчёты

Реализуются в коде на этапе 4. Числа подставляются случайно из заданных диапазонов, ответ засчитывается с допуском.

1. Память под веса: параметры на точность.
2. Память под KV-кэш на один запрос и на N одновременных.
3. Сколько GPU нужно по памяти: веса, кэш и запас против памяти одной карты.
4. Что даёт квантование: память до и после.
5. Время ответа: время до первого токена плюс длина вывода, делённая на скорость.
6. Сколько GPU нужно под нагрузку: запросы в секунду на токены вывода, делённые на пропускную способность карты.
7. Цена запроса на своём железе: цена часа, делённая на запросы в час при заданной загрузке.
8. Счёт за API в месяц и точка безубыточности со своим железом.

Формулы автор берёт из первоисточников и записывает в спеке расчёта вместе с допущениями.

## Акценты

- Задержка делится на время до первого токена и скорость генерации. Лечатся они по-разному.
- После квантования качество проверяют на своих тестах, а не по чужим таблицам.
- Сравнение API со своим железом честное: загрузка, люди, простои.
- На вопрос о самой большой обученной модели отвечают правдой и арифметикой: размер, метод, данные, железо, время, результат.
- Дообучение – последний шаг после замера базовой линии на промптах и RAG.
- Расчёт вслух начинается с допущений: длина промпта и ответа, одновременные запросы, целевая задержка.

## Первоисточники

- Kwon et al., 2023, «Efficient Memory Management for Large Language Model Serving with PagedAttention»; документация vLLM.
- Hinton, Vinyals, Dean, 2015, «Distilling the Knowledge in a Neural Network».
- Kim, Rush, 2016, «Sequence-Level Knowledge Distillation».
- Hu et al., 2021, «LoRA: Low-Rank Adaptation of Large Language Models».
- Dettmers et al., 2023, «QLoRA: Efficient Finetuning of Quantized LLMs».
- Leviathan et al., 2023, «Fast Inference from Transformers via Speculative Decoding».
- Frantar et al., 2022, «GPTQ»; Lin et al., 2023, «AWQ».
- Hugging Face: документация PEFT и Text Generation Inference; документация llama.cpp.
- Документация провайдеров моделей: кэширование промптов, пакетная обработка, цены – с датой обращения.
- Характеристики GPU у производителя – с датой обращения.
- Stanford CME295, осень 2025, лекции 2–5.

## Связи

- `llm` – механика генерации.
- `platform` – маршрутизация и шлюз.
- `sysdesign` – оценки нагрузки в дизайне.
- `ml-coding` – ограничитель частоты по токенам (`au55.q05`).

## Чего в модуле нет

- Написания ядер и оптимизации под конкретные ускорители.
- Обучения моделей с нуля.
