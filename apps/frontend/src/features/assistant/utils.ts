import type { AiTaskType } from './types';

export const NOTEBOOK_AI_TASK_OPTIONS: ReadonlyArray<{ value: AiTaskType; label: string }> = [
  { value: 'chat', label: 'Ask Notebook AI' },
  { value: 'explain', label: 'Explain Concept' },
  { value: 'summarize', label: 'Summarize Pages' },
  { value: 'writing', label: 'Writing & Rewriting' },
  { value: 'study_notes', label: 'Study Notes' },
  { value: 'flashcards', label: 'Flashcards' },
  { value: 'quiz', label: 'Multiple-Choice Quiz' },
  { value: 'practice_questions', label: 'Practice Questions' },
  { value: 'knowledge_organization', label: 'Related Notes & Plan' },
  { value: 'diagram', label: 'Mermaid Diagram' },
  { value: 'content_mutation', label: 'Edit / Replace / Delete Preview' },
];

export const GLOBAL_AI_STARTER_PROMPTS: ReadonlyArray<{
  label: string;
  taskType: AiTaskType;
  prompt: string;
}> = [
  {
    label: 'Create a topic',
    taskType: 'global_crud',
    prompt: 'Create a new topic titled "Machine Learning" for my AI study notes.',
  },
  {
    label: 'Create a notebook',
    taskType: 'global_crud',
    prompt:
      'Create a new notebook titled "Neural Networks" with subtitle "Backprop & Architectures".',
  },
  {
    label: 'Favorite a notebook',
    taskType: 'global_crud',
    prompt: 'Add my most relevant study notebook to favorites.',
  },
  {
    label: 'Organize workspace',
    taskType: 'knowledge_organization',
    prompt: 'Suggest how I should organize my topics and notebooks for effective studying.',
  },
];

export const NOTEBOOK_AI_STARTER_PROMPTS: ReadonlyArray<{
  label: string;
  taskType: AiTaskType;
  prompt: string;
}> = [
  {
    label: 'Explain selected content',
    taskType: 'explain',
    prompt: 'Explain the key concepts in the selected context step by step with simple examples.',
  },
  {
    label: 'Summarize selected pages',
    taskType: 'summarize',
    prompt: 'Summarize the key takeaways and revision points from the selected pages.',
  },
  {
    label: 'Improve writing',
    taskType: 'writing',
    prompt: 'Improve clarity, grammar, and flow of the selected text while keeping its meaning.',
  },
  {
    label: 'Create study notes',
    taskType: 'study_notes',
    prompt: 'Create structured study notes with headings, definitions, and a revision checklist.',
  },
  {
    label: 'Generate flashcards',
    taskType: 'flashcards',
    prompt: 'Generate high-yield flashcards from the selected pages.',
  },
  {
    label: 'Create a quiz',
    taskType: 'quiz',
    prompt: 'Create a multiple-choice quiz with explanations based on the selected pages.',
  },
];

export function validateSafeMermaid(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/<script\b|<iframe\b|javascript:|on\w+\s*=/i.test(trimmed)) return false;
  const firstLine = trimmed.split('\n')[0]?.trim() ?? '';
  return [
    'graph ',
    'flowchart ',
    'sequenceDiagram',
    'mindmap',
    'classDiagram',
    'stateDiagram',
    'erDiagram',
  ].some((prefix) => firstLine.startsWith(prefix));
}

export function markdownToTiptapNodes(markdown: string): Array<Record<string, unknown>> {
  const lines = markdown
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return [{ type: 'paragraph', content: [] }];
  }

  return lines.slice(0, 150).map((line) => {
    const trimmed = line.trim();
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch && headingMatch[1] && headingMatch[2]) {
      return {
        type: 'heading',
        attrs: { level: headingMatch[1].length },
        content: [{ type: 'text', text: headingMatch[2].trim() }],
      };
    }
    return {
      type: 'paragraph',
      content: [{ type: 'text', text: trimmed.replace(/^[-*]\s+/, '• ') }],
    };
  });
}
