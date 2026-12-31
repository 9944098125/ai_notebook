import type {
  EditorThemeOption,
  PageBackgroundOption,
  TextSizeOption,
} from '@/features/settings/types';
import type { DisplayUnit, PageBackgroundType, PageOrientation, PageSizePresetId } from './types';

/**
 * Reconciles legacy user-preference background enums (`blank`, `lined`, `grid`, `dotted`)
 * with the canonical NotebookPage background enum (`plain`, `ruled`, `grid`).
 * Note: `dotted` gracefully maps to `grid` until dotted paper rendering is introduced.
 */
export function mapPreferenceBackgroundToPageBackground(
  preference: PageBackgroundOption | PageBackgroundType | string | undefined,
): PageBackgroundType {
  switch (preference) {
    case 'plain':
    case 'blank':
      return 'plain';
    case 'ruled':
    case 'lined':
      return 'ruled';
    case 'grid':
    case 'dotted':
      return 'grid';
    default:
      return 'plain';
  }
}

export function resolveEditorSurfaceColor(
  pageBackgroundColor: string,
  editorTheme: EditorThemeOption = 'match-app',
): string {
  switch (editorTheme) {
    case 'paper':
      return '#fdfcf9';
    case 'sepia':
      return '#f5ecd8';
    case 'night':
      return '#1e2024';
    case 'match-app':
    default:
      return pageBackgroundColor;
  }
}

export function resolveEditorTextSizeClass(textSize: TextSizeOption = 'medium'): string {
  switch (textSize) {
    case 'small':
      return 'souvenir-prose--sm';
    case 'large':
      return 'souvenir-prose--lg';
    case 'medium':
    default:
      return 'souvenir-prose--md';
  }
}

/**
 * Canonical ruled-line spacing (in CSS pixels) matched to each editor text size
 * so prose, headings, and lists stay synchronized with horizontal notebook lines.
 */
export function resolveRuledLineStepPx(textSize: TextSizeOption = 'medium'): number {
  switch (textSize) {
    case 'small':
      return 28;
    case 'large':
      return 36;
    case 'medium':
    default:
      return 32;
  }
}

/**
 * Vertical top offset (in CSS pixels) that seats Poppins text baselines cleanly
 * right above each ruled horizontal line without descenders being crossed out.
 * Derived from Poppins OpenType metrics (ascender 1.05em, descender -0.35em, lineGap 0.10em).
 */
export function resolveRuledTextOffsetPx(textSize: TextSizeOption = 'medium'): number {
  switch (textSize) {
    case 'small':
      return 3;
    case 'large':
      return 4;
    case 'medium':
    default:
      return 4;
  }
}

export const PAGE_MIN_DIMENSION_MM = 50;
export const PAGE_MAX_DIMENSION_MM = 1000;
export const MM_PER_CM = 10;
export const MM_PER_INCH = 25.4;

export const PAGE_SIZE_PRESETS: ReadonlyArray<{
  id: PageSizePresetId;
  label: string;
  widthMm?: number;
  heightMm?: number;
}> = [
  { id: 'a4', label: 'A4 (210 × 297 mm)', widthMm: 210, heightMm: 297 },
  { id: 'a5', label: 'A5 (148 × 210 mm)', widthMm: 148, heightMm: 210 },
  { id: 'letter', label: 'Letter (216 × 279 mm)', widthMm: 216, heightMm: 279 },
  { id: 'legal', label: 'Legal (216 × 356 mm)', widthMm: 216, heightMm: 356 },
  { id: 'custom', label: 'Custom' },
];

export const PAGE_BACKGROUND_OPTIONS: ReadonlyArray<{
  value: PageBackgroundType;
  label: string;
}> = [
  { value: 'plain', label: 'Plain' },
  { value: 'ruled', label: 'Ruled' },
  { value: 'grid', label: 'Grid' },
];

export const PAGE_ORIENTATION_OPTIONS: ReadonlyArray<{
  value: PageOrientation;
  label: string;
}> = [
  { value: 'portrait', label: 'Portrait' },
  { value: 'landscape', label: 'Landscape' },
];

export const DISPLAY_UNIT_OPTIONS: ReadonlyArray<{
  value: DisplayUnit;
  label: string;
}> = [
  { value: 'mm', label: 'mm' },
  { value: 'cm', label: 'cm' },
  { value: 'in', label: 'in' },
];

export const PAGE_BACKGROUND_COLOR_PRESETS: ReadonlyArray<{
  label: string;
  value: string;
  isDark: boolean;
}> = [
  { label: 'Warm Paper', value: '#fdfcf9', isDark: false },
  { label: 'Pure White', value: '#ffffff', isDark: false },
  { label: 'Soft Ivory', value: '#faf6ec', isDark: false },
  { label: 'Sage Mist', value: '#f3f7f4', isDark: false },
  { label: 'Sky Mist', value: '#f2f6fb', isDark: false },
  { label: 'Warm Sand', value: '#f8f3ea', isDark: false },
  { label: 'Charcoal Paper', value: '#1e2024', isDark: true },
];

export function roundDimension(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function mmToUnit(mm: number, unit: DisplayUnit): number {
  if (unit === 'cm') return roundDimension(mm / MM_PER_CM, 2);
  if (unit === 'in') return roundDimension(mm / MM_PER_INCH, 2);
  return roundDimension(mm, 2);
}

export function unitToMm(value: number, unit: DisplayUnit): number {
  if (unit === 'cm') return roundDimension(value * MM_PER_CM, 2);
  if (unit === 'in') return roundDimension(value * MM_PER_INCH, 2);
  return roundDimension(value, 2);
}

export function detectPresetId(widthMm: number, heightMm: number): PageSizePresetId {
  const match = (w: number, h: number) =>
    (Math.abs(widthMm - w) <= 0.6 && Math.abs(heightMm - h) <= 0.6) ||
    (Math.abs(widthMm - h) <= 0.6 && Math.abs(heightMm - w) <= 0.6);

  if (match(210, 297)) return 'a4';
  if (match(148, 210)) return 'a5';
  if (match(216, 279)) return 'letter';
  if (match(216, 356)) return 'legal';
  return 'custom';
}

export function presetDimensionsForOrientation(
  presetId: Exclude<PageSizePresetId, 'custom'>,
  orientation: PageOrientation,
): { widthMm: number; heightMm: number } {
  const found = PAGE_SIZE_PRESETS.find((p) => p.id === presetId);
  const w = found?.widthMm ?? 210;
  const h = found?.heightMm ?? 297;
  return orientation === 'landscape' ? { widthMm: h, heightMm: w } : { widthMm: w, heightMm: h };
}

export function isDarkHexColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.45;
}

export function formatDimensions(widthMm: number, heightMm: number, unit: DisplayUnit): string {
  return `${mmToUnit(widthMm, unit)} × ${mmToUnit(heightMm, unit)} ${unit}`;
}

export function reorderItems<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) {
    next.splice(toIndex, 0, moved);
  }
  return next;
}

export function pickNeighborPageId(
  pages: ReadonlyArray<{ id: string }>,
  deletedId: string,
): string | null {
  const idx = pages.findIndex((p) => p.id === deletedId);
  const remaining = pages.filter((p) => p.id !== deletedId);
  if (remaining.length === 0) return null;
  if (idx >= remaining.length) return remaining[remaining.length - 1]?.id ?? null;
  return remaining[Math.max(0, idx)]?.id ?? null;
}

/**
 * Screens at or wider than 1440px open two facing notebook pages side-by-side
 * like a physical book spread (when viewing portrait pages).
 */
export const BOOK_SPREAD_MIN_WIDTH_PX = 1440;

export function getSpreadIndices(
  activeIndex: number,
  totalPages: number,
): { spreadStart: number; leftIndex: number; rightIndex: number | null } {
  if (totalPages <= 0 || activeIndex < 0) {
    return { spreadStart: 0, leftIndex: -1, rightIndex: null };
  }
  const safeIndex = Math.min(activeIndex, totalPages - 1);
  const spreadStart = Math.floor(safeIndex / 2) * 2;
  const rightIndex = spreadStart + 1 < totalPages ? spreadStart + 1 : null;
  return { spreadStart, leftIndex: spreadStart, rightIndex };
}

export function resolveEffectiveHeaderFooter(
  notebookConfig?: { enabled: boolean; text: string; align: 'left' | 'center' | 'right' },
  pageOverride?: {
    mode: 'inherit' | 'custom' | 'none';
    text: string;
    align: 'left' | 'center' | 'right';
  },
): { visible: boolean; text: string; align: 'left' | 'center' | 'right' } {
  if (pageOverride?.mode === 'none') {
    return { visible: false, text: '', align: pageOverride.align ?? 'left' };
  }
  if (pageOverride?.mode === 'custom') {
    const text = pageOverride.text.trim();
    return { visible: text.length > 0, text, align: pageOverride.align ?? 'left' };
  }
  if (notebookConfig?.enabled && notebookConfig.text.trim().length > 0) {
    return {
      visible: true,
      text: notebookConfig.text.trim(),
      align: notebookConfig.align ?? 'left',
    };
  }
  return { visible: false, text: '', align: 'left' };
}
