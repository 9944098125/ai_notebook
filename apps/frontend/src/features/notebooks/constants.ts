import type {
  CoverColor,
  CoverGradient,
  CoverIcon,
  CoverPattern,
  NotebookListFilters,
  NotebookSortOption,
} from './types';

export const COVER_COLOR_META: ReadonlyArray<{
  value: CoverColor;
  label: string;
  hex: string;
  lightText: boolean;
}> = [
  { value: 'sage', label: 'Sage', hex: '#2e6a56', lightText: true },
  { value: 'indigo', label: 'Indigo', hex: '#3949ab', lightText: true },
  { value: 'amber', label: 'Amber', hex: '#b47412', lightText: true },
  { value: 'rose', label: 'Rose', hex: '#9f2a4b', lightText: true },
  { value: 'slate', label: 'Slate', hex: '#475569', lightText: true },
  { value: 'teal', label: 'Teal', hex: '#0f766e', lightText: true },
  { value: 'violet', label: 'Violet', hex: '#5b21b6', lightText: true },
  { value: 'emerald', label: 'Emerald', hex: '#047857', lightText: true },
  { value: 'charcoal', label: 'Charcoal', hex: '#26282b', lightText: true },
  { value: 'cream', label: 'Cream', hex: '#efe8d8', lightText: false },
];

export const COVER_GRADIENT_META: ReadonlyArray<{
  value: CoverGradient;
  label: string;
  css: string;
  lightText: boolean;
}> = [
  {
    value: 'forest',
    label: 'Forest',
    css: 'linear-gradient(145deg, #1f4d3f 0%, #3a7d65 55%, #1d3c34 100%)',
    lightText: true,
  },
  {
    value: 'dusk',
    label: 'Dusk',
    css: 'linear-gradient(145deg, #283593 0%, #5c6bc0 55%, #311b92 100%)',
    lightText: true,
  },
  {
    value: 'sunrise',
    label: 'Sunrise',
    css: 'linear-gradient(145deg, #9a3412 0%, #d97706 60%, #78350f 100%)',
    lightText: true,
  },
  {
    value: 'ocean',
    label: 'Ocean',
    css: 'linear-gradient(145deg, #0f766e 0%, #0284c7 60%, #155e75 100%)',
    lightText: true,
  },
  {
    value: 'lavender',
    label: 'Lavender',
    css: 'linear-gradient(145deg, #5b21b6 0%, #a855f7 60%, #831843 100%)',
    lightText: true,
  },
  {
    value: 'paper',
    label: 'Warm Paper',
    css: 'linear-gradient(145deg, #f6f1e6 0%, #e7decb 60%, #d7ccb4 100%)',
    lightText: false,
  },
];

export const COVER_PATTERN_META: ReadonlyArray<{ value: CoverPattern; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'dots', label: 'Dots' },
  { value: 'grid', label: 'Grid' },
  { value: 'lines', label: 'Lines' },
  { value: 'diagonal', label: 'Diagonal' },
  { value: 'waves', label: 'Crosshatch' },
];

export const COVER_ICON_META: ReadonlyArray<{ value: CoverIcon; label: string }> = [
  { value: 'book', label: 'Book' },
  { value: 'feather', label: 'Feather' },
  { value: 'sparkles', label: 'Sparkles' },
  { value: 'code', label: 'Code' },
  { value: 'flask', label: 'Lab' },
  { value: 'compass', label: 'Compass' },
  { value: 'layers', label: 'Layers' },
  { value: 'lightbulb', label: 'Idea' },
  { value: 'music', label: 'Music' },
  { value: 'heart', label: 'Heart' },
  { value: 'star', label: 'Star' },
  { value: 'none', label: 'None' },
];

export const NOTEBOOK_SORT_CHOICES: ReadonlyArray<{ value: NotebookSortOption; label: string }> = [
  { value: 'updated_desc', label: 'Recently updated' },
  { value: 'opened_desc', label: 'Recently opened' },
  { value: 'created_desc', label: 'Recently created' },
  { value: 'title_asc', label: 'Alphabetical (A–Z)' },
  { value: 'custom', label: 'Custom order' },
];

export function buildNotebooksQueryString(filters: NotebookListFilters): string {
  const params = new URLSearchParams();
  if (filters.topicId) params.set('topicId', filters.topicId);
  if (filters.independent) params.set('independent', 'true');
  if (filters.isFavorite) params.set('isFavorite', 'true');
  if (filters.includeArchivedTopics) params.set('includeArchivedTopics', 'true');
  if (filters.search?.trim()) params.set('search', filters.search.trim());
  if (filters.sort) params.set('sort', filters.sort);
  if (filters.page) params.set('page', String(filters.page));
  if (filters.limit) params.set('limit', String(filters.limit));
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}
