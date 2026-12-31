import {
  DEFAULT_PAGE_BACKGROUND_COLOR,
  PAGE_CANONICAL_UNIT,
  PAGE_DOCUMENT_VERSION,
  PAGE_SIZE_PRESETS_MM,
  type PageBackgroundType,
  type PageOrientation,
} from './pages.constants';

export const PAGE_TEMPLATE_IDS = [
  'blank',
  'ruled',
  'grid',
  'cornell_notes',
  'meeting_notes',
  'study_notes',
  'daily_planner',
  'weekly_planner',
  'todo_list',
] as const;

export type PageTemplateId = (typeof PAGE_TEMPLATE_IDS)[number];

export interface PageDocumentSection {
  id: string;
  kind: 'heading' | 'region' | 'checklist' | 'schedule' | 'columns' | 'meta';
  label: string;
  placeholder?: string;
  items?: string[];
  columns?: string[];
}

export interface PageStructuredDocument {
  type: 'doc';
  version: number;
  content: PageDocumentSection[];
}

export interface PageTemplatePreviewMeta {
  layout:
    'blank' | 'ruled' | 'grid' | 'cornell' | 'meeting' | 'study' | 'daily' | 'weekly' | 'todo';
  accent: string;
  badge: string;
}

export interface PageTemplateDefinition {
  id: PageTemplateId;
  name: string;
  description: string;
  defaultWidth: number;
  defaultHeight: number;
  unit: typeof PAGE_CANONICAL_UNIT;
  defaultOrientation: PageOrientation;
  defaultBackgroundType: PageBackgroundType;
  defaultBackgroundColor: string;
  defaultDocument: PageStructuredDocument;
  preview: PageTemplatePreviewMeta;
}

export const PAGE_TEMPLATES: readonly PageTemplateDefinition[] = [
  {
    id: 'blank',
    name: 'Blank',
    description: 'An open, distraction-free sheet for freeform writing or sketching.',
    defaultWidth: PAGE_SIZE_PRESETS_MM.a4.width,
    defaultHeight: PAGE_SIZE_PRESETS_MM.a4.height,
    unit: PAGE_CANONICAL_UNIT,
    defaultOrientation: 'portrait',
    defaultBackgroundType: 'plain',
    defaultBackgroundColor: DEFAULT_PAGE_BACKGROUND_COLOR,
    defaultDocument: { type: 'doc', version: PAGE_DOCUMENT_VERSION, content: [] },
    preview: { layout: 'blank', accent: '#64748b', badge: 'Open canvas' },
  },
  {
    id: 'ruled',
    name: 'Ruled',
    description: 'Classic evenly spaced horizontal lines suited for essays and long-form notes.',
    defaultWidth: PAGE_SIZE_PRESETS_MM.a4.width,
    defaultHeight: PAGE_SIZE_PRESETS_MM.a4.height,
    unit: PAGE_CANONICAL_UNIT,
    defaultOrientation: 'portrait',
    defaultBackgroundType: 'ruled',
    defaultBackgroundColor: DEFAULT_PAGE_BACKGROUND_COLOR,
    defaultDocument: {
      type: 'doc',
      version: PAGE_DOCUMENT_VERSION,
      content: [{ id: 'body', kind: 'region', label: 'Notes', placeholder: 'Start writing…' }],
    },
    preview: { layout: 'ruled', accent: '#2e6a56', badge: 'Lined' },
  },
  {
    id: 'grid',
    name: 'Grid',
    description: 'Subtle graph grid ideal for diagrams, equations, tables, and structured notes.',
    defaultWidth: PAGE_SIZE_PRESETS_MM.a4.width,
    defaultHeight: PAGE_SIZE_PRESETS_MM.a4.height,
    unit: PAGE_CANONICAL_UNIT,
    defaultOrientation: 'portrait',
    defaultBackgroundType: 'grid',
    defaultBackgroundColor: '#ffffff',
    defaultDocument: {
      type: 'doc',
      version: PAGE_DOCUMENT_VERSION,
      content: [{ id: 'grid-area', kind: 'region', label: 'Workspace' }],
    },
    preview: { layout: 'grid', accent: '#3949ab', badge: 'Graph' },
  },
  {
    id: 'cornell_notes',
    name: 'Cornell Notes',
    description: 'Two-column cue and note-taking layout with a bottom summary strip.',
    defaultWidth: PAGE_SIZE_PRESETS_MM.a4.width,
    defaultHeight: PAGE_SIZE_PRESETS_MM.a4.height,
    unit: PAGE_CANONICAL_UNIT,
    defaultOrientation: 'portrait',
    defaultBackgroundType: 'ruled',
    defaultBackgroundColor: '#faf6ec',
    defaultDocument: {
      type: 'doc',
      version: PAGE_DOCUMENT_VERSION,
      content: [
        { id: 'header', kind: 'meta', label: 'Topic & Date', items: ['Subject', 'Date', 'Source'] },
        {
          id: 'body',
          kind: 'columns',
          label: 'Cornell Layout',
          columns: ['Cues & Questions', 'Notes'],
        },
        {
          id: 'summary',
          kind: 'region',
          label: 'Summary',
          placeholder: 'Key takeaways in 2–3 lines',
        },
      ],
    },
    preview: { layout: 'cornell', accent: '#b47412', badge: 'Study method' },
  },
  {
    id: 'meeting_notes',
    name: 'Meeting Notes',
    description: 'Structured agenda, attendees, discussion notes, and clear action items.',
    defaultWidth: PAGE_SIZE_PRESETS_MM.a4.width,
    defaultHeight: PAGE_SIZE_PRESETS_MM.a4.height,
    unit: PAGE_CANONICAL_UNIT,
    defaultOrientation: 'portrait',
    defaultBackgroundType: 'ruled',
    defaultBackgroundColor: '#ffffff',
    defaultDocument: {
      type: 'doc',
      version: PAGE_DOCUMENT_VERSION,
      content: [
        {
          id: 'meta',
          kind: 'meta',
          label: 'Meeting Info',
          items: ['Date', 'Attendees', 'Facilitator'],
        },
        {
          id: 'agenda',
          kind: 'checklist',
          label: 'Agenda',
          items: ['Topic 1', 'Topic 2', 'Topic 3'],
        },
        { id: 'notes', kind: 'region', label: 'Discussion Notes' },
        {
          id: 'actions',
          kind: 'checklist',
          label: 'Action Items',
          items: ['Owner — Deliverable', 'Follow-up date'],
        },
      ],
    },
    preview: { layout: 'meeting', accent: '#0f766e', badge: 'Collaboration' },
  },
  {
    id: 'study_notes',
    name: 'Study Notes',
    description: 'Organize concepts, definitions, worked examples, and review questions.',
    defaultWidth: PAGE_SIZE_PRESETS_MM.a4.width,
    defaultHeight: PAGE_SIZE_PRESETS_MM.a4.height,
    unit: PAGE_CANONICAL_UNIT,
    defaultOrientation: 'portrait',
    defaultBackgroundType: 'ruled',
    defaultBackgroundColor: '#f3f7f4',
    defaultDocument: {
      type: 'doc',
      version: PAGE_DOCUMENT_VERSION,
      content: [
        {
          id: 'objectives',
          kind: 'checklist',
          label: 'Learning Objectives',
          items: ['Core idea', 'Formula / rule'],
        },
        { id: 'concepts', kind: 'region', label: 'Key Concepts & Definitions' },
        { id: 'examples', kind: 'region', label: 'Worked Examples' },
        {
          id: 'review',
          kind: 'checklist',
          label: 'Questions to Review',
          items: ['Open question 1', 'Open question 2'],
        },
      ],
    },
    preview: { layout: 'study', accent: '#047857', badge: 'Learning' },
  },
  {
    id: 'daily_planner',
    name: 'Daily Planner',
    description:
      'Plan top priorities, hourly time blocks, tasks, and quick end-of-day reflections.',
    defaultWidth: PAGE_SIZE_PRESETS_MM.a4.width,
    defaultHeight: PAGE_SIZE_PRESETS_MM.a4.height,
    unit: PAGE_CANONICAL_UNIT,
    defaultOrientation: 'portrait',
    defaultBackgroundType: 'plain',
    defaultBackgroundColor: '#f8f3ea',
    defaultDocument: {
      type: 'doc',
      version: PAGE_DOCUMENT_VERSION,
      content: [
        {
          id: 'priorities',
          kind: 'checklist',
          label: 'Top 3 Priorities',
          items: ['Priority 1', 'Priority 2', 'Priority 3'],
        },
        {
          id: 'schedule',
          kind: 'schedule',
          label: 'Schedule',
          items: ['08:00', '09:00', '10:00', '11:00', '12:00', '14:00', '16:00', '18:00'],
        },
        { id: 'tasks', kind: 'checklist', label: 'Tasks', items: ['Task 1', 'Task 2', 'Task 3'] },
        { id: 'reflection', kind: 'region', label: 'Notes & Reflection' },
      ],
    },
    preview: { layout: 'daily', accent: '#9f2a4b', badge: 'Planning' },
  },
  {
    id: 'weekly_planner',
    name: 'Weekly Planner',
    description: 'Landscape overview across all seven days with weekly goals and review notes.',
    defaultWidth: PAGE_SIZE_PRESETS_MM.a4.height,
    defaultHeight: PAGE_SIZE_PRESETS_MM.a4.width,
    unit: PAGE_CANONICAL_UNIT,
    defaultOrientation: 'landscape',
    defaultBackgroundType: 'grid',
    defaultBackgroundColor: '#f2f6fb',
    defaultDocument: {
      type: 'doc',
      version: PAGE_DOCUMENT_VERSION,
      content: [
        {
          id: 'goals',
          kind: 'checklist',
          label: 'Weekly Goals',
          items: ['Goal 1', 'Goal 2', 'Goal 3'],
        },
        {
          id: 'days',
          kind: 'columns',
          label: 'Week Overview',
          columns: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        },
        { id: 'review', kind: 'region', label: 'Weekly Review' },
      ],
    },
    preview: { layout: 'weekly', accent: '#5b21b6', badge: 'Landscape' },
  },
  {
    id: 'todo_list',
    name: 'To-do List',
    description: 'Compact A5 checklist split into focus items, general tasks, and next up.',
    defaultWidth: PAGE_SIZE_PRESETS_MM.a5.width,
    defaultHeight: PAGE_SIZE_PRESETS_MM.a5.height,
    unit: PAGE_CANONICAL_UNIT,
    defaultOrientation: 'portrait',
    defaultBackgroundType: 'ruled',
    defaultBackgroundColor: DEFAULT_PAGE_BACKGROUND_COLOR,
    defaultDocument: {
      type: 'doc',
      version: PAGE_DOCUMENT_VERSION,
      content: [
        {
          id: 'focus',
          kind: 'checklist',
          label: 'Must Do Today',
          items: ['Item 1', 'Item 2', 'Item 3'],
        },
        {
          id: 'tasks',
          kind: 'checklist',
          label: 'To-do',
          items: ['Task 1', 'Task 2', 'Task 3', 'Task 4'],
        },
        {
          id: 'later',
          kind: 'checklist',
          label: 'Later / Backlog',
          items: ['Backlog 1', 'Backlog 2'],
        },
      ],
    },
    preview: { layout: 'todo', accent: '#475569', badge: 'A5 Compact' },
  },
];

const TEMPLATE_MAP = new Map<string, PageTemplateDefinition>(
  PAGE_TEMPLATES.map((template) => [template.id, template]),
);

export function getPageTemplateById(id: string): PageTemplateDefinition | undefined {
  return TEMPLATE_MAP.get(id);
}

export function cloneTemplateDocument(template: PageTemplateDefinition): PageStructuredDocument {
  return JSON.parse(JSON.stringify(template.defaultDocument)) as PageStructuredDocument;
}
