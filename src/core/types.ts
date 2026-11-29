// Типы данных из content/ – по docs/CONTENT-FORMAT.md, включая личный слой (раздел 9).
// Поля названы ровно как в JSON. Меняется формат – меняются документ, валидатор (scripts/validate-content.mjs) и эти типы.

// Перечни – в том же порядке, что в валидаторе. HUBS – порядок глав гайда au55.
export const EVIDENCE = ['reported', 'vendor', 'posting', 'practice', 'own'] as const;
export const KINDS = ['concept', 'design', 'coding', 'case', 'behavioural'] as const;
export const EMPLOYER_TYPES = ['product', 'startup', 'enterprise', 'government', 'any'] as const;
export const HUBS = ['sydney', 'melbourne', 'brisbane', 'perth', 'adelaide', 'canberra', 'core'] as const;
export const MINUTES = [5, 10, 20, 35] as const;
export const CODE_LANGS = ['python', 'typescript', 'javascript', 'bash', 'json', 'yaml', 'sql'] as const;
export const QUESTION_STATUSES = ['stub', 'draft', 'verified'] as const;
export const CONCEPT_STATUSES = ['draft', 'verified'] as const;
export const CONCEPT_LEVELS = [1, 2, 3] as const;

export type Evidence = (typeof EVIDENCE)[number];
export type QuestionKind = (typeof KINDS)[number];
export type EmployerType = (typeof EMPLOYER_TYPES)[number];
export type Hub = (typeof HUBS)[number];
export type Minutes = (typeof MINUTES)[number];
export type CodeLang = (typeof CODE_LANGS)[number];
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];
export type ConceptStatus = (typeof CONCEPT_STATUSES)[number];
export type ConceptLevel = (typeof CONCEPT_LEVELS)[number];

/** Ссылка на первоисточник. */
export interface Ref {
  title: string;
  url: string;
  /** Дата обращения ГГГГ-ММ-ДД. */
  accessed: string;
  note?: string;
}

/** Отметка независимой проверки, есть только у статуса verified. */
export interface VerifiedMark {
  date: string;
  by: string;
}

// --- catalog.json и sources.json ---

export interface CatalogModule {
  id: string;
  order: number;
  wave: number;
  title: string;
  titleRu: string;
  summaryRu: string;
}

export interface Catalog {
  contentVersion: number;
  modules: CatalogModule[];
}

export interface Source {
  id: string;
  title: string;
  author?: string;
  url?: string;
  accessed?: string;
  noteRu?: string;
}

export interface SourcesFile {
  sources: Source[];
}

// --- понятия: modules/<модуль>/concepts.json ---

export interface Concept {
  /** `<модуль>.<слаг>`, стабилен навсегда: к нему привязан прогресс. */
  id: string;
  module: string;
  term: string;
  termRu?: string;
  level: ConceptLevel;
  what: string;
  when: string;
  cost: string;
  /** Лицо стороны rev: ситуация без названия термина. */
  scenario: string;
  example?: string;
  ru: string;
  related?: string[];
  refs: Ref[];
  status: ConceptStatus;
  verified?: VerifiedMark;
}

export interface ConceptsFile {
  module: string;
  concepts: Concept[];
}

// --- вопросы: modules/<модуль>/questions.json ---

export interface QuestionSource {
  id: string;
  /** Номер в источнике, например "Q46". */
  ref?: string;
}

export interface OutlineBeat {
  beat: string;
  say: string;
}

/** Пункт чек-листа сильного ответа. `id` – строчные латинские буквы, стабилен, как и id карточек. */
export interface ChecklistItem {
  id: string;
  text: string;
}

export interface CodeSnippet {
  title: string;
  lang: CodeLang;
  code: string;
}

/** Поля заготовки – есть у любого вопроса. */
export interface QuestionBase {
  /** `<источник>.<слаг>`: au55.q46, rag15.q2, own.structured-output. */
  id: string;
  module: string;
  source: QuestionSource;
  evidence: Evidence;
  kind: QuestionKind;
  minutes: Minutes;
  question: string;
  questionRu: string;
  employerType: EmployerType;
  employer?: string;
  role?: string;
  year?: number;
  /** Глава гайда au55. */
  hub?: Hub;
  reconstructed?: boolean;
  noteRu?: string;
}

/** Лист ответа – есть у статусов draft и verified. */
export interface AnswerSheet {
  clarify: string[];
  outline: OutlineBeat[];
  mustInclude: ChecklistItem[];
  commonMisses: string[];
  followUps: string[];
  code?: CodeSnippet[];
  ru: string;
  concepts: string[];
  refs: Ref[];
  verified?: VerifiedMark;
}

export interface StubQuestion extends QuestionBase {
  status: 'stub';
}

export interface SheetQuestion extends QuestionBase, AnswerSheet {
  status: 'draft' | 'verified';
}

export type Question = StubQuestion | SheetQuestion;

export interface QuestionsFile {
  module: string;
  questions: Question[];
}

// --- личный слой (CONTENT-FORMAT, раздел 9) ---
// Формат публичный, данные приватные: файл лежит вне репозитория и попадает в приложение только загрузкой.

export const PERSONAL_SCHEMA_VERSION = 1;

/** Поля личного слоя. В content/ их быть не может: валидатор и модульный тест на них падают. */
export const PERSONAL_FIELDS = ['have', 'gaps', 'gapPhrase', 'stories'] as const;

export const PERSONAL_LEVELS = ['done', 'partial', 'none'] as const;
/** done – делал, partial – частично, none – не делал. */
export type PersonalLevel = (typeof PERSONAL_LEVELS)[number];

export interface PersonalQuestion {
  level?: PersonalLevel;
  have?: string[];
  gaps?: string[];
  gapPhrase?: string;
  /** id историй из PersonalLayer.stories. */
  stories?: string[];
  sourceRu?: string;
  askRu?: string[];
}

export interface Story {
  title: string;
  situation?: string;
  task?: string;
  action?: string;
  result?: string;
}

export interface PersonalLayer {
  schemaVersion: typeof PERSONAL_SCHEMA_VERSION;
  questions: Record<string, PersonalQuestion>;
  stories: Record<string, Story>;
}
