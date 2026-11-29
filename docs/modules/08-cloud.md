# Модуль 08. Azure и AWS для ИИ (`cloud`)

**Волна:** 3. **Объём:** около 23 понятий, 2 вопроса и 5 смежных вопросов из других модулей.

## Зачем

После модуля владелец может:

- назвать, что в каждом из двух облаков отвечает за модели, оркестрацию, поиск, личность, защиту и наблюдаемость;
- сравнить облака по слоям, а не по списку названий;
- объяснить, когда хватает low-code и когда нужен свой код;
- говорить о размещении данных в австралийских регионах с оговоркой о дате.

## Вопросы

| id | Вид, минуты | Метка | О чём |
|---|---|---|---|
| `au55.q14` | объяснить, 10 | со слов кандидата | оркестрация ИИ-нагрузок на AWS и на Azure |
| `au55.q41` | объяснить, 10 | из вакансии | Copilot Studio или свой агент |

Смежные вопросы, где нужны понятия этого модуля: `au55.q20`, `au55.q21` (Azure), `au55.q36` (Bedrock AgentCore), `au55.q24`, `au55.q43` (Databricks, модуль `platform`).

## Понятия

В скобках уровень: 1 – словарь, 2 – рабочий, 3 – senior. Полный `id` – `cloud.<слаг>`.

**Azure**

- `azure-openai` – Azure OpenAI (1).
- `azure-deployment-types` – Deployment types and data residency (3). Где обрабатываются данные при разных типах развёртывания.
- `azure-ai-search` – Azure AI Search (2).
- `azure-document-intelligence` – Azure AI Document Intelligence (2).
- `entra-id-and-managed-identity` – Entra ID and managed identities (2).
- `azure-private-networking` – Private endpoints (2).
- `azure-agent-service` – Azure agent service (2).
- `copilot-studio` – Copilot Studio (2).
- `azure-content-safety` – Azure AI Content Safety and Prompt Shields (2).

**AWS**

- `bedrock` – Amazon Bedrock (1).
- `bedrock-cross-region-inference` – Cross-region inference and residency (3).
- `bedrock-knowledge-bases` – Bedrock Knowledge Bases (2).
- `bedrock-agentcore` – Bedrock AgentCore (2). Из каких частей состоит и что каждая даёт.
- `bedrock-guardrails` – Bedrock Guardrails (2).
- `sagemaker` – SageMaker (2). Когда нужна своя модель.
- `iam-roles` – IAM roles and least privilege (2).

**Сравнение и выбор**

- `layer-by-layer-comparison` – Layer-by-layer comparison (3). Модели, оркестрация, поиск, личность, защита, наблюдаемость.
- `follow-data-and-identity` – Follow the data and the identity (3). Облако выбирают по тому, где уже лежат данные и учётные записи.
- `australian-regions` – Australian regions and service availability (2).
- `portability` – Portability (3). Каркас, MCP, шлюз, общая трассировка.
- `low-code-vs-code` – Low-code versus code (2).
- `provisioned-vs-on-demand` – Provisioned throughput versus pay per token (2).
- `irap-assessed-services` – IRAP-assessed cloud services (3). Подробно – в модуле `au-rules`.

## Особые правила модуля

Модуль устаревает быстрее всех: названия продуктов и доступность по регионам меняются за месяцы.

- В каждой карточке – дата и ссылка на страницу продукта.
- Автор сверяет текущие названия по документации. Пример: на 29.11.2026 страницы Microsoft Learn называют Azure AI Search «Foundry IQ (Azure AI Search)».
- Утверждение «сервис доступен в австралийском регионе» ставится только со ссылкой на страницу доступности и с датой.
- Цены в карточки не идут.

## Акценты

- Сравнивать по слоям: что отвечает за одну и ту же задачу в каждом облаке.
- Выбор определяется тем, где уже лежат данные и личности пользователей.
- Low-code силён там, где содержимое и люди, которые его ведут, рядом; он упирается в поиск, оценку и интеграции.
- Переносимость закладывают заранее: общий каркас, шлюз и трассировка.
- О доступности в регионах говорят с датой: «на такое-то число было так».

## Первоисточники

- Microsoft Learn: Azure OpenAI и Foundry (модели, типы развёртываний, размещение данных), Azure AI Search, Document Intelligence, агентный сервис, Copilot Studio, Content Safety.
- Документация AWS: Amazon Bedrock (модели, cross-region inference, Knowledge Bases, Guardrails), Bedrock AgentCore, SageMaker, IAM.
- Страницы доступности сервисов по регионам у обоих облаков.
- Australian Signals Directorate: сведения об оценках IRAP для облачных сервисов.

## Связи

- `rag` – поиск и разбор документов в облаке.
- `agents` – агентные сервисы облаков.
- `platform` – шлюз, наблюдаемость, Databricks.
- `security` – личность, сети, фильтры.
- `au-rules` – размещение данных и оценки IRAP.

## Чего в модуле нет

- Google Cloud: в австралийских вакансиях он встречается редко.
- Пошаговых инструкций по настройке сервисов.
