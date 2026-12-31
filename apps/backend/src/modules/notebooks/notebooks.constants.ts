export const COVER_TYPES = ['color', 'gradient', 'pattern', 'image'] as const;
export type CoverType = (typeof COVER_TYPES)[number];

export const COVER_COLORS = [
  'sage',
  'indigo',
  'amber',
  'rose',
  'slate',
  'teal',
  'violet',
  'emerald',
  'charcoal',
  'cream',
] as const;
export type CoverColor = (typeof COVER_COLORS)[number];

export const COVER_GRADIENTS = ['forest', 'dusk', 'sunrise', 'ocean', 'lavender', 'paper'] as const;
export type CoverGradient = (typeof COVER_GRADIENTS)[number];

export const COVER_PATTERNS = ['none', 'dots', 'grid', 'lines', 'diagonal', 'waves'] as const;
export type CoverPattern = (typeof COVER_PATTERNS)[number];

export const COVER_ICONS = [
  'book',
  'feather',
  'sparkles',
  'code',
  'flask',
  'compass',
  'layers',
  'lightbulb',
  'music',
  'heart',
  'star',
  'none',
] as const;
export type CoverIcon = (typeof COVER_ICONS)[number];

export const NOTEBOOK_SORT_OPTIONS = [
  'updated_desc',
  'created_desc',
  'opened_desc',
  'title_asc',
  'custom',
] as const;
export type NotebookSortOption = (typeof NOTEBOOK_SORT_OPTIONS)[number];

export const NOTEBOOK_TITLE_MAX_LENGTH = 120;
export const NOTEBOOK_SUBTITLE_MAX_LENGTH = 160;
export const NOTEBOOK_DESCRIPTION_MAX_LENGTH = 1000;
export const DEFAULT_NOTEBOOK_PAGE_LIMIT = 12;
export const MAX_NOTEBOOK_PAGE_LIMIT = 50;
export const COVER_MAX_BYTES = 5 * 1024 * 1024;
