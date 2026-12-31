import { SEARCH_MAX_INDEXED_TEXT_LENGTH, SEARCH_MAX_QUERY_LENGTH } from '../search.constants';

export interface ExtractedDocumentSearchFields {
  plainText: string;
  tableText: string;
  listText: string;
  inlineAssetKeywords: string;
  recognizedText: string;
}

export interface HighlightSegment {
  text: string;
  matched: boolean;
}

export function sanitizeSearchQuery(raw: string): string {
  return raw.replace(/\0/g, '').replace(/\s+/g, ' ').trim().slice(0, SEARCH_MAX_QUERY_LENGTH);
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeText(parts: string[]): string {
  return parts
    .join(' ')
    .replace(/\0/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, SEARCH_MAX_INDEXED_TEXT_LENGTH);
}

function extractFilenameFromSrc(src: unknown): string {
  if (typeof src !== 'string') return '';
  const trimmed = src.trim();
  if (!trimmed || trimmed.startsWith('data:')) return '';
  try {
    const parsed = new URL(trimmed);
    const segment = parsed.pathname.split('/').filter(Boolean).pop() ?? '';
    return decodeURIComponent(segment).slice(0, 120);
  } catch {
    return '';
  }
}

/**
 * Safely extracts searchable text segments from a Tiptap v3 JSON document.
 * Excludes formatting attributes, internal IDs, raw base64 data, and HTML.
 */
export function extractSearchableFieldsFromDocument(doc: unknown): ExtractedDocumentSearchFields {
  const plainParts: string[] = [];
  const tableParts: string[] = [];
  const listParts: string[] = [];
  const assetParts: string[] = [];
  const ocrParts: string[] = [];

  const walk = (
    node: unknown,
    context: { inTable: boolean; inList: boolean; inOcr: boolean },
  ): void => {
    if (!node || typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    const type = typeof record.type === 'string' ? record.type : '';
    const attrs =
      record.attrs && typeof record.attrs === 'object'
        ? (record.attrs as Record<string, unknown>)
        : undefined;

    const nextContext = {
      inTable:
        context.inTable ||
        type === 'table' ||
        type === 'tableRow' ||
        type === 'tableCell' ||
        type === 'tableHeader',
      inList:
        context.inList ||
        type === 'bulletList' ||
        type === 'orderedList' ||
        type === 'taskList' ||
        type === 'listItem' ||
        type === 'taskItem',
      inOcr:
        context.inOcr ||
        Boolean(attrs?.ocr) ||
        Boolean(attrs?.recognizedHandwriting) ||
        attrs?.source === 'ocr',
    };

    if (typeof record.text === 'string' && record.text.length > 0) {
      plainParts.push(record.text);
      if (nextContext.inTable) tableParts.push(record.text);
      if (nextContext.inList) listParts.push(record.text);
      if (nextContext.inOcr) ocrParts.push(record.text);
    }

    if (type === 'inlineMath' || type === 'blockMath') {
      if (attrs && typeof attrs.latex === 'string' && attrs.latex.trim()) {
        plainParts.push(attrs.latex.trim());
      }
    }

    if (type === 'mediaEmbed' || type === 'image') {
      if (attrs) {
        if (typeof attrs.alt === 'string' && attrs.alt.trim()) {
          assetParts.push(attrs.alt.trim());
          plainParts.push(attrs.alt.trim());
        }
        if (typeof attrs.caption === 'string' && attrs.caption.trim()) {
          assetParts.push(attrs.caption.trim());
          plainParts.push(attrs.caption.trim());
        }
        if (typeof attrs.filename === 'string' && attrs.filename.trim()) {
          assetParts.push(attrs.filename.trim());
        } else {
          const filename = extractFilenameFromSrc(attrs.src);
          if (filename) assetParts.push(filename);
        }
      }
    }

    if (Array.isArray(record.content)) {
      for (const child of record.content) {
        walk(child, nextContext);
      }
    }
  };

  walk(doc, { inTable: false, inList: false, inOcr: false });

  return {
    plainText: normalizeText(plainParts),
    tableText: normalizeText(tableParts),
    listText: normalizeText(listParts),
    inlineAssetKeywords: normalizeText(assetParts),
    recognizedText: normalizeText(ocrParts),
  };
}

/**
 * Splits text into safe structured highlight segments without producing HTML.
 */
export function buildHighlightSegments(text: string, query: string): HighlightSegment[] {
  if (!text) return [];
  const cleaned = sanitizeSearchQuery(query);
  if (!cleaned) return [{ text, matched: false }];

  const tokens = Array.from(
    new Set(
      cleaned
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0),
    ),
  );
  if (tokens.length === 0) return [{ text, matched: false }];

  const pattern = new RegExp(`(${tokens.map(escapeRegex).join('|')})`, 'gi');
  const parts = text.split(pattern);
  const lowerTokens = new Set(tokens.map((t) => t.toLowerCase()));

  const segments: HighlightSegment[] = [];
  for (const part of parts) {
    if (!part) continue;
    segments.push({
      text: part,
      matched: lowerTokens.has(part.toLowerCase()),
    });
  }
  return segments;
}

/**
 * Extracts a bounded snippet centered around the first matching query token.
 */
export function buildSafeSnippet(text: string, query: string, maxLength = 180): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  if (normalized.length <= maxLength) return normalized;

  const cleaned = sanitizeSearchQuery(query).toLowerCase();
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const lower = normalized.toLowerCase();

  let matchIndex = -1;
  for (const token of tokens) {
    const idx = lower.indexOf(token);
    if (idx !== -1 && (matchIndex === -1 || idx < matchIndex)) {
      matchIndex = idx;
    }
  }

  if (matchIndex === -1) {
    return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
  }

  const start = Math.max(0, matchIndex - Math.floor(maxLength * 0.3));
  const end = Math.min(normalized.length, start + maxLength);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < normalized.length ? '…' : '';
  return `${prefix}${normalized.slice(start, end).trim()}${suffix}`;
}
