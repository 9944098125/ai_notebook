export type AiScope = 'global' | 'notebook';

export type AiTaskType =
  | 'chat'
  | 'writing'
  | 'explain'
  | 'summarize'
  | 'study_notes'
  | 'flashcards'
  | 'quiz'
  | 'practice_questions'
  | 'knowledge_organization'
  | 'diagram'
  | 'content_mutation'
  | 'global_crud';

export type AiMutationMode = 'insert' | 'replace' | 'rewrite' | 'delete';

export type AiWritingAction =
  | 'continue'
  | 'improve'
  | 'rewrite'
  | 'simplify'
  | 'expand'
  | 'shorten'
  | 'fix_grammar'
  | 'clarity'
  | 'tone'
  | 'titles'
  | 'outlines';

export type AiExplainDepth = 'beginner' | 'intermediate' | 'advanced' | 'step_by_step';
export type AiSummaryStyle = 'key_points' | 'structured' | 'action_items' | 'revision_notes';
export type AiDiagramType = 'flowchart' | 'mindmap' | 'sequence' | 'outline' | 'table';
export type AiPlanStatus = 'pending' | 'partially_executed' | 'executed' | 'cancelled' | 'expired';

export type GlobalAiActionType =
  | 'create_topic'
  | 'rename_topic'
  | 'update_topic'
  | 'archive_topic'
  | 'restore_topic'
  | 'delete_topic'
  | 'create_notebook'
  | 'rename_notebook'
  | 'update_notebook'
  | 'move_notebook'
  | 'delete_notebook'
  | 'favorite_notebook'
  | 'unfavorite_notebook';

export interface AiContextSelection {
  topicIds: string[];
  notebookIds: string[];
  pageIds: string[];
  selectedText?: string;
  includeImages?: boolean;
}

export interface AiContextDisclosure {
  topics: Array<{ id: string; title: string }>;
  notebooks: Array<{ id: string; title: string }>;
  pages: Array<{ id: string; notebookId: string; title: string; pageNumber: number }>;
  hasSelectedText: boolean;
  includeImages: boolean;
  charCount: number;
  truncated: boolean;
}

export interface AiStatus {
  available: boolean;
  model: string | null;
  audioAvailable: boolean;
  sttModel: string;
  ttsModel: string;
  ttsVoice: string;
  aiEnabled: boolean;
}

export interface AiConversationSummary {
  id: string;
  scope: AiScope;
  notebookId: string | null;
  title: string;
  contextRefs: {
    topicIds: string[];
    notebookIds: string[];
    pageIds: string[];
  };
  messageCount: number;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiFlashcard {
  id: string;
  front: string;
  back: string;
  hint?: string;
}

export interface AiQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface AiRelatedNote {
  id: string;
  entityType: string;
  title: string;
  href: string;
  snippet: string;
}

export interface AiMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  taskType: AiTaskType;
  content: string;
  structuredData: {
    kind?: string;
    mode?: AiMutationMode;
    proposedText?: string;
    targetHint?: string;
    cards?: AiFlashcard[];
    questions?: AiQuizQuestion[];
    mermaid?: string;
    title?: string;
    relatedNotes?: AiRelatedNote[];
    planId?: string;
    operations?: AiPlanOperation[];
  } | null;
  contextDisclosure: AiContextDisclosure | null;
  model: string | null;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  } | null;
  durationMs: number | null;
  createdAt: string;
}

export interface AiPlanOperation {
  actionId: string;
  type: GlobalAiActionType;
  target: string;
  summary: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'completed' | 'failed' | 'skipped';
  resultId: string | null;
  error: string | null;
}

export interface AiActionPlan {
  id: string;
  scope: AiScope;
  conversationId: string;
  messageId: string | null;
  status: AiPlanStatus;
  title: string;
  operations: AiPlanOperation[];
  expiresAt: string;
  executedAt: string | null;
  createdAt: string;
}

export interface SendAiMessagePayload {
  prompt: string;
  taskType?: AiTaskType;
  mutationMode?: AiMutationMode;
  writingAction?: AiWritingAction;
  explainDepth?: AiExplainDepth;
  summaryStyle?: AiSummaryStyle;
  diagramType?: AiDiagramType;
  tone?: string;
  context?: AiContextSelection;
}
