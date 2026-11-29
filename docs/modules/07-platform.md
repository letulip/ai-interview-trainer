# Модуль 07. Платформа и наблюдаемость (`platform`)

**Волна:** 2. **Объём:** около 30 понятий, 4 вопроса.

## Зачем

После модуля владелец может:

- спроектировать LLM-шлюз и объяснить, зачем он командам;
- рассказать, что инструментировать в LLM-приложении, и пройти трассу одного запроса;
- описать жизненный цикл LLM-приложения от эксперимента до мониторинга;
- назвать, что платформа обещает командам и чем измеряется её успех.

## Вопросы

| id | Вид, минуты | Метка | О чём |
|---|---|---|---|
| `au55.q17` | дизайн, 35 | из вакансии | LLM-шлюз для всех команд |
| `au55.q24` | дизайн, 20 | из вакансии | жизненный цикл LLM-приложений на Databricks с Terraform |
| `au55.q28` | дизайн, 35 | из вакансии | ИИ-платформа для энергетической компании |
| `au55.q53` | объяснить, 10 | из вакансии | что инструментировать, трассировка одного запроса |

## Понятия

В скобках уровень: 1 – словарь, 2 – рабочий, 3 – senior. Полный `id` – `platform.<слаг>`.

**Шлюз**

- `llm-gateway` – LLM gateway (2).
- `model-aliases` – Model aliases and fallbacks (2).
- `quotas` – Quotas and rate limits per team (2).
- `gateway-policies` – Gateway policies (3). Контроль персональных данных и инъекций на входе и выходе.
- `prompt-registry` – Prompt registry and versioning (2).
- `tool-registry` – Tool registry with risk tiers (3).

**Наблюдаемость**

- `tracing` – Tracing an LLM request (2). Один спан на шаг.
- `otel-genai` – OpenTelemetry GenAI semantic conventions (3).
- `three-signal-groups` – Operational, cost and quality signals (2).
- `cost-attribution` – Cost attribution by tenant and feature (2).
- `trace-privacy` – Privacy-aware capture and retention (3).
- `meaningful-alerts` – Alerts tied to user impact (2).
- `quality-drift` – Quality drift monitoring (3).
- `empty-retrieval-and-refusal-rates` – Empty-retrieval and refusal rates (2).

**Жизненный цикл**

- `experiment-tracking` – Experiment tracking (2).
- `promotion-rules` – Promotion rules between environments (3).
- `eval-in-pipeline` – Evaluation gate in the deployment pipeline (2).
- `infrastructure-as-code` – Infrastructure as code (2).
- `canary-release` – Canary release (2).
- `rollback` – Rollback of prompts, models and indexes (2).

**Databricks**

- `unity-catalog` – Unity Catalog governance (2).
- `databricks-vector-search` – Databricks Vector Search with synced indexes (2).
- `databricks-model-serving` – Databricks Model Serving and AI Gateway (2).
- `inference-tables` – Inference tables (3).
- `asset-bundles` – Databricks Asset Bundles (3).

**Платформа как продукт**

- `platform-promise` – What the platform promises teams (3).
- `resilience-patterns` – Resilience patterns (2). Тайм-ауты, повторы с задержкой, размыкатель, запасная модель.
- `chargeback` – Charge-back (2).
- `adoption-metric` – Adoption as the success metric (3).
- `incident-response` – Incident response and kill switch (2).

## Акценты

- Шлюз – одна быстрая дорога с личностью, квотами, политиками и журналом. Его успех измеряют тем, что команды им пользуются.
- Сигналы трёх групп: работа, деньги, качество.
- Трасса отвечает на вопрос «почему этот ответ»: до найденных отрывков, версии модели и стоимости.
- В трассы попадает только то, что разрешено хранить, и на ограниченный срок.
- Алерт должен что-то значить для пользователя, а не для графика.
- Платформа обещает командам конкретное: что они получают готовым и чего не должны делать сами.

## Первоисточники

- OpenTelemetry: семантические соглашения для генеративного ИИ.
- Документация MLflow: трекинг, оценка, реестр моделей, трассировка.
- Документация Databricks: Unity Catalog, Vector Search, Model Serving, AI Gateway, inference tables, Asset Bundles.
- Документация Terraform и провайдера Databricks для Terraform.
- Beyer et al., «Site Reliability Engineering»: цели уровня обслуживания, алерты, постмортемы.
- Nygard, «Release It!» – паттерны устойчивости.
- Документация Arize Phoenix – как пример открытого инструмента трассировки.
- Документация LLM-шлюзов (LiteLLM, Kong AI Gateway) – как примеры реализации.

## Связи

- `security` – политики шлюза, приватность трасс.
- `evals` – гейт в конвейере, дрейф качества.
- `serving` – маршрутизация и кэш.
- `cloud` – где что размещается.
- `sysdesign` – платформа как объект дизайна.

## Чего в модуле нет

- Общего MLOps для классических моделей.
- Сравнения коммерческих платформ наблюдаемости по цене.
