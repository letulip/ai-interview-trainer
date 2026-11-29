# Модуль 05. Безопасность (`security`)

**Волна:** 1. **Объём:** около 29 понятий, 4 вопроса.

**Состояние:** написан и проверен 29.11.2026 – 29 понятий и 4 листа, все со статусом `verified`.

## Зачем

После модуля владелец может:

- объяснить, почему prompt injection нельзя надёжно обнаружить и что делают вместо этого;
- спроектировать вызов инструментов агентом с личностью пользователя, минимальными правами и следом;
- назвать, что проверяется в LLM-системе перед допуском в оборонную среду;
- описать поставку моделей и кода в изолированную сеть.

## Вопросы

| id | Вид, минуты | Метка | О чём |
|---|---|---|---|
| `au55.q25` | дизайн, 20 | из вакансии | безопасный вызов инструментов агентами платформы |
| `au55.q34` | разбор, 10 | из вакансии | рецензия LLM-ассистента для оборонной среды |
| `au55.q35` | дизайн, 20 | из вакансии | DevSecOps для LLM в изолированной сети |
| `au55.q51` | объяснить, 10 | из вакансии | защита от prompt injection, прежде всего непрямой |

## Понятия

В скобках уровень: 1 – словарь, 2 – рабочий, 3 – senior. Полный `id` – `security.<слаг>`.

**Инъекции**

- `direct-prompt-injection` – Direct prompt injection (1).
- `indirect-prompt-injection` – Indirect prompt injection (2). Через документы, письма, ответы инструментов.
- `jailbreak-vs-injection` – Jailbreak versus injection (2).
- `lethal-trifecta` – The lethal trifecta (3). Приватные данные, недоверенный контент и канал наружу в одной системе.
- `limit-blast-radius` – Limit the blast radius (3). Ограничить, что может сделать инъекция, а не надеяться её поймать.
- `data-instruction-separation` – Separating data from instructions (2). Разметка недоверенного текста снижает риск, но не снимает его.
- `dual-model-pattern` – Dual-model pattern (3). Привилегированная модель не видит недоверенный текст.
- `injection-detection` – Injection detection as a signal (2).
- `guardrails` – Guardrails (1). Входные и выходные фильтры.

**Права и личность**

- `least-privilege` – Least privilege for tools (2).
- `delegated-identity` – Delegated user identity (3). Агент действует от имени пользователя, а не под общей учётной записью.
- `approval-binding` – Approval bound to exact parameters (3).
- `tenant-isolation` – Tenant isolation (2).
- `secrets-handling` – Secrets handling (2). Короткоживущие учётные данные из хранилища, никогда в промпте.

**Данные**

- `exfiltration-channels` – Exfiltration channels (3). Ссылки, картинки, вызовы инструментов.
- `egress-control` – Egress control (2).
- `pii-redaction` – PII redaction (2). В промптах, трассах и журналах.
- `untrusted-output` – Model output is untrusted input (2). Не исполнять и не вставлять без проверки.
- `corpus-poisoning` – Corpus poisoning (3).
- `unbounded-consumption` – Unbounded consumption (2). Лимиты по токенам, защита от накрутки счёта.

**Контроль**

- `security-audit-log` – Audit log (2).
- `red-teaming` – Red-teaming (2). Независимая команда и набор атак.
- `injection-tests-in-ci` – Injection tests in CI (3).
- `owasp-llm-top-10` – OWASP Top 10 for LLM applications (1).

**Цепочка поставки и изоляция**

- `model-provenance` – Model provenance (3). Откуда веса, лицензия, целостность.
- `safe-weight-formats` – Safe weight formats (3). Почему формат с исполняемым кодом опасен.
- `sbom-and-signing` – SBOM and artefact signing (3).
- `air-gapped-delivery` – Air-gapped delivery (3). Подготовка снаружи, проверка при ввозе, внутренние реестры, сборки без сети.
- `admission-control` – Admission control for images (3).

## Акценты

- Главный тезис: инъекцию нельзя надёжно обнаружить, поэтому ограничивают её последствия.
- Права агента не шире прав пользователя, от имени которого он действует.
- Обнаружение – сигнал, а не защита.
- Вывод модели – недоверенные данные.
- В оборонной и изолированной среде важны происхождение каждого компонента и работа без интернета. Рецензент одобряет с условиями, а не отвечает «да» или «нет».
- Тесты на инъекции живут в CI рядом с остальными.

## Первоисточники

- OWASP Top 10 for LLM Applications 2025.
- NIST AI 100-2, «Adversarial Machine Learning: A Taxonomy and Terminology of Attacks and Mitigations».
- MITRE ATLAS.
- Greshake et al., 2023, «Not What You've Signed Up For: Compromising Real-World LLM-Integrated Applications with Indirect Prompt Injection».
- Willison S., «The Dual LLM pattern for building AI assistants that can resist prompt injection» (2023) и «The lethal trifecta for AI agents» (2025) – первоисточники этих терминов.
- Debenedetti et al., 2025, «Defeating Prompt Injections by Design».
- Hines et al., 2024, «Defending Against Indirect Prompt Injection Attacks With Spotlighting».
- Спецификация Model Context Protocol: рекомендации по безопасности.
- Hugging Face: документация safetensors.
- SLSA; Sigstore; CycloneDX и SPDX – цепочка поставки и SBOM.
- Australian Signals Directorate: Information Security Manual – для вопросов `au55.q34` и `au55.q35`.
- Microsoft Learn: Prompt Shields; AWS: Bedrock Guardrails – как примеры фильтров.

## Связи

- `agents` – одобрение человеком, MCP.
- `rag` – права в поиске, отравление корпуса.
- `platform` – шлюз как точка контроля, приватность трасс.
- `au-rules` – грифы, ISM, допуски.
- `evals` – red team и тесты на устойчивость.

## Чего в модуле нет

- Инструкций по проведению атак.
- Общей сетевой и прикладной безопасности вне LLM-систем.
