import type { AiTaskType } from './types';

export const AI_TASK_OPTIONS: ReadonlyArray<{ value: AiTaskType; label: string }> = [
  { value: 'chat', label: 'General Assistant' },
  { value: 'explain', label: 'Explain Concept' },
  { value: 'summarize', label: 'Summarize' },
  { value: 'writing', label: 'Writing Assistance' },
  { value: 'study_notes', label: 'Study Notes' },
  { value: 'flashcards', label: 'Flashcards' },
  { value: 'quiz', label: 'Multiple-Choice Quiz' },
  { value: 'practice_questions', label: 'Practice Questions' },
  { value: 'knowledge_organization', label: 'Organize & Plan' },
  { value: 'diagram', label: 'Mermaid Diagram' },
  { value: 'action_plan', label: 'Notebook Action Plan' },
];

export const STARTER_PROMPTS: ReadonlyArray<{
  label: string;
  taskType: AiTaskType;
  prompt: string;
}> = [
  {
    label: 'Explain this concept',
    taskType: 'explain',
    prompt: 'Explain the key concepts in the selected context step by step with simple examples.',
  },
  {
    label: 'Summarize selected content',
    taskType: 'summarize',
    prompt: 'Summarize the key takeaways and action items from the selected context.',
  },
  {
    label: 'Improve my writing',
    taskType: 'writing',
    prompt:
      'Improve the clarity, grammar, and flow of the selected text while keeping its meaning.',
  },
  {
    label: 'Create study notes',
    taskType: 'study_notes',
    prompt: 'Create structured study notes with headings, definitions, and a revision checklist.',
  },
  {
    label: 'Generate flashcards',
    taskType: 'flashcards',
    prompt: 'Generate high-yield study flashcards from the selected content.',
  },
  {
    label: 'Create a quiz',
    taskType: 'quiz',
    prompt: 'Create a multiple-choice quiz with explanations to test my understanding.',
  },
  {
    label: 'Build a revision plan',
    taskType: 'knowledge_organization',
    prompt: 'Suggest a structured study schedule and related note organization improvements.',
  },
  {
    label: 'Propose notebook plan',
    taskType: 'action_plan',
    prompt: 'Propose a structured action plan to organize these notes into study pages.',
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
