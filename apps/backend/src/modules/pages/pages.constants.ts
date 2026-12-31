export const PAGE_CANONICAL_UNIT = 'mm' as const;
export const PAGE_ORIENTATIONS = ['portrait', 'landscape'] as const;
export type PageOrientation = (typeof PAGE_ORIENTATIONS)[number];

export const PAGE_BACKGROUND_TYPES = ['plain', 'ruled', 'grid'] as const;
export type PageBackgroundType = (typeof PAGE_BACKGROUND_TYPES)[number];

export const PAGE_TITLE_MAX_LENGTH = 120;
export const PAGE_MIN_DIMENSION_MM = 50;
export const PAGE_MAX_DIMENSION_MM = 1000;
export const PAGE_DOCUMENT_VERSION = 1;
export const PAGE_HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
export const DEFAULT_PAGE_BACKGROUND_COLOR = '#fdfcf9';
export const MAX_PAGES_REORDER_BATCH = 500;
export const PAGE_REORDER_TEMP_OFFSET = 1_000_000;

export const PAGE_SIZE_PRESETS_MM = {
  a4: { label: 'A4', width: 210, height: 297 },
  a5: { label: 'A5', width: 148, height: 210 },
  letter: { label: 'Letter', width: 216, height: 279 },
  legal: { label: 'Legal', width: 216, height: 356 },
} as const;

export const PAGE_BACKGROUND_COLORS = [
  { label: 'Warm Paper', value: '#fdfcf9' },
  { label: 'Pure White', value: '#ffffff' },
  { label: 'Soft Ivory', value: '#faf6ec' },
  { label: 'Sage Mist', value: '#f3f7f4' },
  { label: 'Sky Mist', value: '#f2f6fb' },
  { label: 'Warm Sand', value: '#f8f3ea' },
  { label: 'Charcoal Paper', value: '#1e2024' },
] as const;
