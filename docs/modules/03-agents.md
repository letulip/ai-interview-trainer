# Модуль 03. Агенты, инструменты, MCP (`agents`)

**Волна:** 1. **Объём:** около 33 понятий, 9 вопросов.

**Состояние:** написан и проверен 29.11.2026 – 33 понятия и 9 листов, все со статусом `verified`.

## Зачем

После модуля владелец может:

- объяснить, чем агент отличается от заранее заданного процесса и когда агент не нужен;
- спроектировать агента с состоянием, одобрением человека и защитой от повторного действия;
- описать MCP-сервер с минимальными правами и назвать его риски;
- обосновать выбор между одним агентом и несколькими.

## Вопросы

| id | Вид, минуты | Метка | О чём |
|---|---|---|---|
| `au55.q21` | дизайн, 35 | из вакансии | агентный процесс для городского совета на Azure |
| `au55.q22` | объяснить, 10 | из вакансии | от прототипа агента к проду |
| `au55.q27` | дизайн, 20 | из вакансии | агент для инженерной документации на имеющихся платформах |
| `au55.q36` | дизайн, 35 | из вакансии | помощник по планированию на Bedrock AgentCore, где решает оптимизатор, а не модель |
| `au55.q47` | дизайн, 35 | из вакансии | агент на LangGraph: состояние, перезапуск, одобрение человеком |
| `au55.q48` | объяснить, 10 | из вакансии | когда нужна мультиагентная система |
| `au55.q49` | дизайн, 20 | из вакансии | MCP-сервер с минимальными правами и аудитом |
| `own.structured-output` | объяснить, 5 | наш | надёжный структурированный вывод |
| `own.context-growth` | объяснить, 10 | наш | длинная сессия и растущий контекст |

## Понятия

В скобках уровень: 1 – словарь, 2 – рабочий, 3 – senior. Полный `id` – `agents.<слаг>`.

**Основа**

- `agent-loop` – Agent loop (1). Модель, вызов инструмента, наблюдение, повтор; условия остановки.
- `workflow-vs-agent` – Workflow versus agent (2). Заранее заданный путь против пути, который выбирает модель.
- `react-pattern` – ReAct pattern (2).
- `plan-then-execute` – Plan-then-execute (2).
- `step-and-cost-budgets` – Step and cost budgets (2). Лимит шагов и токенов, обнаружение циклов.

**Инструменты**

- `tool-design` – Tool design (2). Узкие типизированные инструменты; описания и ошибки пишутся для модели.
- `tool-argument-validation` – Tool argument validation (2). Проверка на сервере, а не доверие модели.
- `structured-output` – Structured output (2). Схема, ограниченное декодирование, повтор с исправлением.
- `risk-tiers` – Tool risk tiers: read, propose, act (3).
- `human-approval` – Human approval before irreversible actions (2). Одобрение привязано к точным параметрам.
- `idempotency` – Idempotent tool execution (3). Ключи идемпотентности, повтор без двойного эффекта.
- `compensation` – Compensating actions (3). Откат действий с побочными эффектами.
- `solver-decides` – Solver decides, model explains (3). Оптимизатор или правила принимают решение, модель переводит и объясняет.

**Состояние и контекст**

- `durable-state` – Durable state and checkpoints (2). Агент переживает перезапуск.
- `short-vs-long-term-memory` – Short-term and long-term memory (2).
- `context-engineering` – Context engineering (3). Что попадает в контекст на каждом шаге.
- `context-compaction` – Context compaction (3). Сжатие истории, заметки, вынос в файлы.
- `subagent-isolation` – Sub-agent context isolation (3).

**LangGraph**

- `langgraph-state-graph` – LangGraph state graph (2). Узлы, рёбра, состояние и редьюсеры.
- `langgraph-checkpointer` – LangGraph checkpointer and threads (2).
- `langgraph-interrupt` – LangGraph interrupt (2). Пауза для человека и возобновление.

**MCP**

- `mcp-architecture` – MCP architecture (2). Хост, клиент, сервер; инструменты, ресурсы, промпты.
- `mcp-transports` – MCP transports (2). Локальный и сетевой.
- `mcp-authorization` – MCP authorization (3). Сервер сам проверяет токен пользователя; чужие токены дальше не пробрасываются.
- `mcp-tool-poisoning` – Tool poisoning and untrusted servers (3). Инструкции в описаниях инструментов.

**Мультиагентные схемы**

- `single-agent-default` – Single agent by default (2). Когда делить оправдано.
- `orchestrator-workers` – Orchestrator and workers (2).
- `evaluator-optimizer` – Evaluator-optimizer loop (2). Ограниченное число кругов.
- `typed-handoffs` – Typed handoffs (3).

**К проду**

- `shadow-mode` – Shadow mode and staged rollout (2).
- `kill-switch` – Kill switch (2).
- `agent-audit-log` – Agent audit log (2). Кто, что, с какими параметрами, кто одобрил.
- `trajectory-testing` – Trajectory tests (3). Проверка пути, а не только результата; подробно – в `evals`.

## Акценты

- Сначала процесс, потом агент. Что можно сделать детерминированным шагом, делается кодом.
- Чтение и запись разделены. Запись идёт через одобрение, привязанное к параметрам.
- Мультиагентная схема защищается сравнением с одним агентом на одной и той же задаче.
- У агента есть бюджеты, след и выключатель.
- В MCP каждый вход недоверенный, включая описания инструментов чужих серверов.
- Там, где решение можно посчитать (расписание, план), считает решатель.

## Первоисточники

- Anthropic, 2024, «Building effective agents».
- Anthropic, 2025, «Effective context engineering for AI agents».
- Yao et al., 2022, «ReAct: Synergizing Reasoning and Acting in Language Models».
- Документация LangGraph: persistence, durable execution, human-in-the-loop.
- Спецификация Model Context Protocol: архитектура, транспорты, авторизация, рекомендации по безопасности.
- OWASP: Top 10 for LLM Applications 2025 и материалы по угрозам агентных систем.
- AWS: документация Amazon Bedrock AgentCore.
- Microsoft Learn: Azure AI Foundry Agent Service, Copilot Studio.
- Документация провайдеров моделей о структурированном выводе и вызове инструментов.
- Garcia-Molina, Salem, 1987, «Sagas» – компенсирующие действия.

## Связи

- `security` – безопасный вызов инструментов (`au55.q25`), инъекции.
- `evals` – оценка агентов (`au55.q29`).
- `cloud` – low-code или код (`au55.q41`).
- `sysdesign` – где модель не должна решать (`au55.q26`).
- `llm` – механика вызова инструментов и структурированного вывода.

## Чего в модуле нет

- Сравнения агентных каркасов между собой.
- Агентов для управления компьютером и браузером.
