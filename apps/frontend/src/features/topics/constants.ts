import type {
  TopicColorKey,
  TopicIconKey,
  TopicListFilters,
  TopicSortOption,
  TopicStatus,
} from './types';

export const TOPIC_STATUS_OPTIONS: ReadonlyArray<{ value: TopicStatus; label: string }> = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
];

export const TOPIC_STATUS_META: Readonly<
  Record<TopicStatus, { label: string; className: string }>
> = {
  not_started: {
    label: 'Not started',
    className: 'border-border bg-secondary text-secondary-foreground',
  },
  in_progress: {
    label: 'In progress',
    className: 'border-primary/25 bg-accent text-accent-foreground',
  },
  completed: {
    label: 'Completed',
    className: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  },
};

export const TOPIC_SORT_CHOICES: ReadonlyArray<{ value: TopicSortOption; label: string }> = [
  { value: 'updated_desc', label: 'Recently updated' },
  { value: 'created_desc', label: 'Recently created' },
  { value: 'title_asc', label: 'Alphabetical (A–Z)' },
  { value: 'custom', label: 'Custom order' },
];

export const TOPIC_ICON_OPTIONS: ReadonlyArray<{ value: TopicIconKey; label: string }> = [
  { value: 'folder', label: 'Folder' },
  { value: 'book', label: 'Book' },
  { value: 'flask', label: 'Science' },
  { value: 'code', label: 'Code' },
  { value: 'calculator', label: 'Math' },
  { value: 'globe', label: 'World' },
  { value: 'palette', label: 'Design' },
  { value: 'briefcase', label: 'Work' },
  { value: 'heart', label: 'Wellness' },
  { value: 'star', label: 'Featured' },
];

export const TOPIC_COLOR_OPTIONS: ReadonlyArray<{
  value: TopicColorKey;
  label: string;
  swatch: string;
  badgeClass: string;
}> = [
  {
    value: 'sage',
    label: 'Sage',
    swatch: '#2e6a56',
    badgeClass: 'bg-emerald-900/10 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300',
  },
  {
    value: 'indigo',
    label: 'Indigo',
    swatch: '#3f51b5',
    badgeClass: 'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300',
  },
  {
    value: 'amber',
    label: 'Amber',
    swatch: '#b47412',
    badgeClass: 'bg-amber-500/15 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
  },
  {
    value: 'rose',
    label: 'Rose',
    swatch: '#b03055',
    badgeClass: 'bg-rose-500/12 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300',
  },
  {
    value: 'slate',
    label: 'Slate',
    swatch: '#475569',
    badgeClass: 'bg-slate-500/12 text-slate-700 dark:bg-slate-400/15 dark:text-slate-300',
  },
  {
    value: 'teal',
    label: 'Teal',
    swatch: '#0f766e',
    badgeClass: 'bg-teal-500/12 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300',
  },
  {
    value: 'violet',
    label: 'Violet',
    swatch: '#6d28d9',
    badgeClass: 'bg-violet-500/12 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300',
  },
  {
    value: 'emerald',
    label: 'Emerald',
    swatch: '#059669',
    badgeClass: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
  },
];

export function getTopicColorMeta(color: TopicColorKey) {
  return TOPIC_COLOR_OPTIONS.find((item) => item.value === color) ?? TOPIC_COLOR_OPTIONS[0]!;
}

export function normalizeTagInput(raw: string): string {
  return raw.trim().toLowerCase().slice(0, 32);
}

export function toDateInputValue(isoString: string | null | undefined): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export function buildTopicsQueryString(filters: Partial<TopicListFilters>): string {
  const params = new URLSearchParams();
  if (filters.isArchived !== undefined) {
    params.set('isArchived', String(filters.isArchived));
  }
  if (filters.status && filters.status !== 'all') {
    params.set('status', filters.status);
  }
  if (filters.search?.trim()) {
    params.set('search', filters.search.trim());
  }
  if (filters.tags?.trim()) {
    params.set('tags', filters.tags.trim());
  }
  if (filters.sort) {
    params.set('sort', filters.sort);
  }
  if (filters.page) {
    params.set('page', String(filters.page));
  }
  if (filters.limit) {
    params.set('limit', String(filters.limit));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}
