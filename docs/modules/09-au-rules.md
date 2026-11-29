# Модуль 09. Правила Австралии (`au-rules`)

**Волна:** 3. **Объём:** около 26 понятий, 4 вопроса и 4 смежных вопроса из других модулей.

## Зачем

В Австралии нет отдельного закона об ИИ: требования приходят из существующих законов и политик и появляются внутри вопросов на дизайн как ограничения. После модуля владелец может:

- назвать, какое правило применяется к системе, и превратить его в инженерный артефакт;
- точно сказать, когда обязанность действует, а когда нет;
- спроектировать систему, где модель помогает сотруднику, а не выносит решение о праве человека на услугу;
- честно обозначить границу: это инженерная подготовка, а не юридическая консультация.

## Вопросы

| id | Вид, минуты | Метка | О чём |
|---|---|---|---|
| `au55.q39` | разбор, 10 | из вакансии | что нужно по федеральной политике до запуска ассистента для кураторов дел |
| `au55.q40` | объяснить, 10 | из вакансии | технический стандарт по ИИ в инженерном цикле |
| `au55.q44` | дизайн, 10 | из вакансии | раскрытие автоматизированных решений и право оспорить результат |
| `au55.q45` | дизайн, 20 | практика, восстановлен | RAG по информации с грифом выше OFFICIAL |

Смежные вопросы: `au55.q55` (банк, APRA), `au55.q34` и `au55.q42` (оборона), `au55.q16` (медицина).

## Понятия

В скобках уровень: 1 – словарь, 2 – рабочий, 3 – senior. Полный `id` – `au-rules.<слаг>`.

**Общая рамка**

- `no-ai-statute` – No AI-specific statute (1). Действуют существующие законы.
- `national-ai-plan` – National AI Plan (2).
- `ai-ethics-principles` – Australia's AI Ethics Principles (1).
- `guidance-for-ai-adoption` – Guidance for AI Adoption (2).
- `rule-to-artefact` – From rule to engineering artefact (3). Каждое требование превращается в то, что можно показать: запись, тест, журнал, экран.

**Закон о приватности**

- `privacy-act-and-apps` – Privacy Act and the Australian Privacy Principles (1).
- `adm-transparency` – Transparency duty for automated decisions (3). Что раскрывать, когда обязанность применяется, с какой даты.
- `app-8-cross-border` – APP 8: cross-border disclosure (3). Обработка у зарубежного провайдера модели.
- `app-11-security` – APP 11: security of personal information (2).
- `notifiable-data-breaches` – Notifiable Data Breaches scheme (2).
- `oaic-ai-guidance` – OAIC guidance on AI (2).
- `privacy-impact-assessment` – Privacy impact assessment (2).
- `contestability` – Contestability (3). Причины решения, запись отмен, воспроизводимость.
- `proxy-discrimination` – Proxy discrimination (3).

**Финансы**

- `apra-cps-230` – APRA CPS 230: operational risk management (3). Критические операции, допустимые уровни сбоя, существенные поставщики.
- `apra-cps-234` – APRA CPS 234: information security (2).

**Правительство**

- `federal-ai-policy` – Policy for the responsible use of AI in government (3). Ответственные лица, заявления о прозрачности, оценка применения.
- `ai-technical-standard` – Australian Government AI technical standard (3). Этапы жизненного цикла и артефакты.
- `ai-impact-assessment` – AI impact assessment tool (2).
- `security-classifications` – Security classifications (2). От OFFICIAL до TOP SECRET.
- `ism-and-irap` – ISM and IRAP assessments (3).
- `security-clearances` – Security clearances (1). Уровни допуска и требование гражданства.
- `robodebt-lesson` – The Robodebt lesson (2). Почему автоматизированные решения требуют человеческого контроля.

**Отрасли**

- `tga-software-as-medical-device` – TGA rules for software as a medical device (3).
- `soci-critical-infrastructure` – Security of Critical Infrastructure Act (3).
- `onshore-processing` – Onshore processing (2).

## Особые правила модуля

- Источник – только тексты законов и страницы регуляторов и ведомств. Обзоры юридических фирм и блоги источником не считаются.
- У каждого факта есть дата: когда принят, когда вступает в силу, какая версия документа.
- Автор проверяет, не вышли ли новые версии документов после ноября 2026 года.
- Даты из гайда `au55` принимаются только после сверки с первоисточником. Это касается начала действия обязанности о раскрытии автоматизированных решений (в гайде – 10 декабря 2026 года) и действия CPS 230 (в гайде – с июля 2025 года).
- В карточках нет советов «как соблюсти закон»: только что требование говорит и какой артефакт ему отвечает.

## Акценты

- Правило называется вместе с артефактом: «это требование закрывается такой-то записью или тестом».
- Точность важнее охвата: лучше знать три обязанности с условиями применения, чем десять названий.
- Модель помогает сотруднику: показывает основания, а решение и его причины записывает человек.
- Усилие соразмерно риску: низкорисковое применение не проходит тот же путь, что высокорисковое.
- На интервью прямо говорится: «я инженер, а не юрист; вот как я бы встроил это требование в систему».

## Первоисточники

- Federal Register of Legislation: Privacy Act 1988; Privacy and Other Legislation Amendment Act 2024; Security of Critical Infrastructure Act 2018.
- OAIC: руководства по Australian Privacy Principles (главы 8 и 11), руководства по ИИ, схема Notifiable Data Breaches.
- APRA: Prudential Standard CPS 230 и руководство CPG 230; CPS 234.
- Digital Transformation Agency: Policy for the responsible use of AI in government; AI technical standard; AI impact assessment tool.
- Department of Industry, Science and Resources: National AI Plan; Guidance for AI Adoption; AI Ethics Principles.
- Department of Home Affairs: Protective Security Policy Framework.
- Australian Signals Directorate: Information Security Manual; программа IRAP.
- AGSVA: уровни допуска.
- TGA: регулирование программного обеспечения как медицинского изделия.
- Royal Commission into the Robodebt Scheme: отчёт 2023 года.

## Связи

- `sysdesign` – ограничения как требования (`au55.q55`).
- `security` – грифы, изолированные сети, допуски.
- `evals` – тестирование в государственных и оборонных системах.
- `cloud` – размещение данных, оценки IRAP.
- `rag` – RAG по закрытой информации.

## Чего в модуле нет

- Правил других стран. Слой для Новой Зеландии или Сингапура при необходимости делается отдельным модулем по той же схеме.
- Юридических советов.
