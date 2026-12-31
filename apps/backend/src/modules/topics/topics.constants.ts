export const TOPIC_STATUSES = ['not_started', 'in_progress', 'completed'] as const;
export type TopicStatus = (typeof TOPIC_STATUSES)[number];

export const TOPIC_SORT_OPTIONS = ['updated_desc', 'created_desc', 'title_asc', 'custom'] as const;
export type TopicSortOption = (typeof TOPIC_SORT_OPTIONS)[number];

export const TOPIC_ICON_KEYS = [
  'folder',
  'book',
  'flask',
  'code',
  'calculator',
  'globe',
  'palette',
  'briefcase',
  'heart',
  'star',
] as const;
export type TopicIconKey = (typeof TOPIC_ICON_KEYS)[number];

export const TOPIC_COLOR_KEYS = [
  'sage',
  'indigo',
  'amber',
  'rose',
  'slate',
  'teal',
  'violet',
  'emerald',
] as const;
export type TopicColorKey = (typeof TOPIC_COLOR_KEYS)[number];

export const TOPIC_TITLE_MAX_LENGTH = 120;
export const TOPIC_DESCRIPTION_MAX_LENGTH = 1000;
export const TOPIC_MAX_TAGS = 12;
export const TOPIC_TAG_MAX_LENGTH = 32;
export const DEFAULT_TOPIC_PAGE_LIMIT = 12;
export const MAX_TOPIC_PAGE_LIMIT = 50;
