export const AI_SCOPES = ['global', 'notebook'] as const;
export type AiScope = (typeof AI_SCOPES)[number];

export const AI_TASK_TYPES = [
  'chat',
  'writing',
  'explain',
  'summarize',
  'study_notes',
  'flashcards',
  'quiz',
  'practice_questions',
  'knowledge_organization',
  'diagram',
  'content_mutation',
  'global_crud',
] as const;
export type AiTaskType = (typeof AI_TASK_TYPES)[number];

export const GLOBAL_AI_TASK_TYPES: readonly AiTaskType[] = [
  'chat',
  'global_crud',
  'knowledge_organization',
];

export const NOTEBOOK_AI_TASK_TYPES: readonly AiTaskType[] = [
  'chat',
  'writing',
  'explain',
  'summarize',
  'study_notes',
  'flashcards',
  'quiz',
  'practice_questions',
  'knowledge_organization',
  'diagram',
  'content_mutation',
];

export const AI_MUTATION_MODES = ['insert', 'replace', 'rewrite', 'delete'] as const;
export type AiMutationMode = (typeof AI_MUTATION_MODES)[number];

export const AI_WRITING_ACTIONS = [
  'continue',
  'improve',
  'rewrite',
  'simplify',
  'expand',
  'shorten',
  'fix_grammar',
  'clarity',
  'tone',
  'titles',
  'outlines',
] as const;
export type AiWritingAction = (typeof AI_WRITING_ACTIONS)[number];

export const AI_EXPLAIN_DEPTHS = ['beginner', 'intermediate', 'advanced', 'step_by_step'] as const;
export type AiExplainDepth = (typeof AI_EXPLAIN_DEPTHS)[number];

export const AI_SUMMARY_STYLES = [
  'key_points',
  'structured',
  'action_items',
  'revision_notes',
] as const;
export type AiSummaryStyle = (typeof AI_SUMMARY_STYLES)[number];

export const AI_DIAGRAM_TYPES = ['flowchart', 'mindmap', 'sequence', 'outline', 'table'] as const;
export type AiDiagramType = (typeof AI_DIAGRAM_TYPES)[number];

/**
 * Strict allowlist of Global Assistant application-level CRUD actions.
 * Page document and canvas mutations are explicitly excluded.
 */
export const GLOBAL_AI_ACTION_TYPES = [
  'create_topic',
  'rename_topic',
  'update_topic',
  'archive_topic',
  'restore_topic',
  'delete_topic',
  'create_notebook',
  'rename_notebook',
  'update_notebook',
  'move_notebook',
  'delete_notebook',
  'favorite_notebook',
  'unfavorite_notebook',
] as const;
export type GlobalAiActionType = (typeof GLOBAL_AI_ACTION_TYPES)[number];

export const AI_PLAN_STATUSES = [
  'pending',
  'partially_executed',
  'executed',
  'cancelled',
  'expired',
] as const;
export type AiPlanStatus = (typeof AI_PLAN_STATUSES)[number];

export const AI_MAX_PROMPT_LENGTH = 4000;
export const AI_MAX_SELECTED_TEXT_LENGTH = 8000;
export const AI_MAX_CONTEXT_CHARS = 24_000;
export const AI_MAX_CONTEXT_ITEMS_PER_KIND = 12;
export const AI_MAX_CONVERSATION_TITLE_LENGTH = 120;
export const AI_MAX_CONVERSATIONS_PER_USER = 50;
export const AI_MAX_MESSAGES_PER_CONVERSATION = 100;
export const AI_MAX_PLAN_OPERATIONS = 10;
export const AI_PLAN_TTL_MS = 24 * 60 * 60 * 1000;
