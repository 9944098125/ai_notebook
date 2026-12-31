import type { SearchEntityType, SearchFiltersState, SearchMatchCategory } from './types';

export const INITIAL_SEARCH_FILTERS: SearchFiltersState = {
  q: '',
  entityType: '',
  topicId: '',
  notebookId: '',
  pageTemplate: '',
  tags: '',
  createdFrom: '',
  createdTo: '',
  updatedFrom: '',
  updatedTo: '',
  page: 1,
  limit: 12,
};

export const ENTITY_TYPE_LABELS: Record<SearchEntityType, string> = {
  topic: 'Topic',
  notebook: 'Notebook',
  page: 'Page',
};

export const MATCH_CATEGORY_LABELS: Record<SearchMatchCategory, string> = {
  title: 'Title',
  content: 'Text',
  table: 'Table',
  list: 'List',
  image: 'Image',
  handwriting: 'Handwriting OCR',
  tag: 'Tag',
};

export const PAGE_TEMPLATE_FILTER_OPTIONS = [
  { value: '', label: 'All templates' },
  { value: 'blank', label: 'Blank' },
  { value: 'ruled', label: 'Ruled' },
  { value: 'grid', label: 'Grid' },
  { value: 'cornell_notes', label: 'Cornell Notes' },
  { value: 'meeting_notes', label: 'Meeting Notes' },
  { value: 'study_notes', label: 'Study Notes' },
  { value: 'daily_planner', label: 'Daily Planner' },
  { value: 'weekly_planner', label: 'Weekly Planner' },
  { value: 'todo_list', label: 'To-do List' },
] as const;

export function buildSearchQueryString(filters: SearchFiltersState): string {
  const params = new URLSearchParams();
  const q = filters.q.trim();
  if (q) params.set('q', q);
  if (filters.entityType) params.set('entityType', filters.entityType);
  if (filters.topicId) params.set('topicId', filters.topicId);
  if (filters.notebookId) params.set('notebookId', filters.notebookId);
  if (filters.pageTemplate) params.set('pageTemplate', filters.pageTemplate);
  if (filters.tags.trim()) {
    const normalizedTags = filters.tags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);
    if (normalizedTags.length > 0) {
      params.set('tags', normalizedTags.join(','));
    }
  }
  if (filters.createdFrom) {
    params.set('createdFrom', new Date(`${filters.createdFrom}T00:00:00.000Z`).toISOString());
  }
  if (filters.createdTo) {
    params.set('createdTo', new Date(`${filters.createdTo}T23:59:59.999Z`).toISOString());
  }
  if (filters.updatedFrom) {
    params.set('updatedFrom', new Date(`${filters.updatedFrom}T00:00:00.000Z`).toISOString());
  }
  if (filters.updatedTo) {
    params.set('updatedTo', new Date(`${filters.updatedTo}T23:59:59.999Z`).toISOString());
  }
  params.set('page', String(Math.max(1, filters.page)));
  params.set('limit', String(Math.max(1, Math.min(50, filters.limit))));
  return params.toString();
}

export function hasActiveSearchFilters(filters: SearchFiltersState): boolean {
  return Boolean(
    filters.entityType ||
    filters.topicId ||
    filters.notebookId ||
    filters.pageTemplate ||
    filters.tags.trim() ||
    filters.createdFrom ||
    filters.createdTo ||
    filters.updatedFrom ||
    filters.updatedTo,
  );
}
