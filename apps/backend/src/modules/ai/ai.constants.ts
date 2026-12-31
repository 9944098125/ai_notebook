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
  'action_plan',
] as const;
export type AiTaskType = (typeof AI_TASK_TYPES)[number];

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

export const AI_ACTION_TYPES = [
  'create_topic',
  'create_notebook',
  'create_page',
  'append_study_notes',
] as const;
export type AiActionType = (typeof AI_ACTION_TYPES)[number];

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
