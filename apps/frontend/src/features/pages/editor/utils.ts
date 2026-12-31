import type { TiptapDoc, TiptapNode } from './types';

export const DEFAULT_DOCUMENT_VERSION = 1;

export const EDITOR_FONT_SIZES: ReadonlyArray<{ label: string; value: string }> = [
  { label: 'Default', value: '' },
  { label: '12px', value: '12px' },
  { label: '14px', value: '14px' },
  { label: '16px', value: '16px' },
  { label: '18px', value: '18px' },
  { label: '22px', value: '22px' },
  { label: '26px', value: '26px' },
  { label: '32px', value: '32px' },
];

export const EDITOR_FONT_FAMILIES: ReadonlyArray<{ label: string; value: string }> = [
  { label: 'Sans', value: '' },
  { label: 'Serif', value: 'Georgia, Cambria, serif' },
  { label: 'Mono', value: 'ui-monospace, SFMono-Regular, monospace' },
  { label: 'Edu QLD Hand', value: '"Edu QLD Hand", cursive' },
  { label: 'Fira Code', value: '"Fira Code", monospace' },
];

export const EDITOR_TEXT_COLORS: ReadonlyArray<{ label: string; value: string }> = [
  { label: 'Default', value: '' },
  { label: 'Slate', value: '#334155' },
  { label: 'Emerald', value: '#047857' },
  { label: 'Indigo', value: '#3730a3' },
  { label: 'Amber', value: '#b45309' },
  { label: 'Rose', value: '#be123c' },
  { label: 'Purple', value: '#6d28d9' },
  { label: 'Light Ink', value: '#f1f5f9' },
];

export const EDITOR_HIGHLIGHT_COLORS: ReadonlyArray<{ label: string; value: string }> = [
  { label: 'None', value: '' },
  { label: 'Yellow', value: '#fef08a' },
  { label: 'Green', value: '#bbf7d0' },
  { label: 'Blue', value: '#bfdbfe' },
  { label: 'Pink', value: '#fbcfe8' },
  { label: 'Amber', value: '#fde68a' },
];

const LEGACY_SECTION_KINDS = new Set([
  'heading',
  'region',
  'checklist',
  'schedule',
  'columns',
  'meta',
]);

const ALLOWED_CLIENT_NODE_TYPES = new Set([
  'doc',
  'paragraph',
  'heading',
  'text',
  'bulletList',
  'orderedList',
  'listItem',
  'blockquote',
  'horizontalRule',
  'hardBreak',
  'codeBlock',
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
]);

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeLinkUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return isSafeHttpUrl(trimmed) ? trimmed : null;
  }
  const candidate = `https://${trimmed}`;
  return isSafeHttpUrl(candidate) ? candidate : null;
}

function paragraph(text?: string): TiptapNode {
  return text
    ? { type: 'paragraph', content: [{ type: 'text', text }] }
    : { type: 'paragraph', content: [] };
}

function heading(level: number, text: string): TiptapNode {
  return {
    type: 'heading',
    attrs: { level },
    content: [{ type: 'text', text }],
  };
}

interface LegacySectionLike {
  id: string;
  kind: string;
  label: string;
  placeholder?: string;
  items?: string[];
  columns?: string[];
}

function isLegacySectionNode(node: unknown): node is LegacySectionLike {
  if (typeof node !== 'object' || node === null || Array.isArray(node)) return false;
  const rec = node as Record<string, unknown>;
  return (
    typeof rec.id === 'string' &&
    typeof rec.kind === 'string' &&
    LEGACY_SECTION_KINDS.has(rec.kind) &&
    typeof rec.label === 'string'
  );
}

export function isEmptyTiptapDoc(doc: TiptapDoc): boolean {
  if (doc.content.length === 0) return true;
  return doc.content.every(
    (node) => node.type === 'paragraph' && (!node.content || node.content.length === 0),
  );
}

/**
 * Converts a legacy Prompt 08 template-section document into editable Tiptap JSON
 * so every template heading, column, checklist item, and schedule row remains editable.
 */
export function convertLegacySectionsToTiptap(
  sections: LegacySectionLike[],
  version = DEFAULT_DOCUMENT_VERSION,
): TiptapDoc {
  const content: TiptapNode[] = [];

  for (const section of sections) {
    if (section.kind === 'meta') {
      content.push(heading(3, section.label));
      for (const item of section.items ?? []) {
        content.push({
          type: 'paragraph',
          content: [{ type: 'text', text: `${item}: `, marks: [{ type: 'bold' }] }],
        });
      }
      continue;
    }

    if (section.kind === 'columns') {
      const cols = section.columns ?? [];
      if (cols.length > 0) {
        content.push({
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: cols.map((col) => ({
                type: 'tableHeader',
                content: [paragraph(col)],
              })),
            },
            {
              type: 'tableRow',
              content: cols.map(() => ({
                type: 'tableCell',
                content: [paragraph()],
              })),
            },
          ],
        });
      }
      continue;
    }

    if (section.kind === 'checklist') {
      content.push(heading(3, section.label));
      const items = section.items ?? [];
      content.push({
        type: 'bulletList',
        content: (items.length > 0 ? items : ['']).map((item) => ({
          type: 'listItem',
          content: [paragraph(item)],
        })),
      });
      continue;
    }

    if (section.kind === 'schedule') {
      content.push(heading(3, section.label));
      const rows = (section.items ?? []).map((slot) => ({
        type: 'tableRow',
        content: [
          { type: 'tableCell', content: [paragraph(slot)] },
          { type: 'tableCell', content: [paragraph()] },
        ],
      }));
      if (rows.length > 0) {
        content.push({ type: 'table', content: rows });
      }
      continue;
    }

    // region / heading
    content.push(heading(3, section.label));
    content.push(paragraph(section.placeholder ? '' : undefined));
  }

  return {
    type: 'doc',
    version,
    content: content.length > 0 ? content : [paragraph()],
  };
}

/**
 * Safely normalizes any stored NotebookPage.document into a valid Tiptap JSON doc.
 * Never throws on empty, legacy, or malformed documents.
 */
export function ensureValidTiptapDoc(raw: unknown): TiptapDoc {
  const empty: TiptapDoc = {
    type: 'doc',
    version: DEFAULT_DOCUMENT_VERSION,
    content: [paragraph()],
  };

  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return empty;
  }
  const rec = raw as Record<string, unknown>;
  if (rec.type !== 'doc' || !Array.isArray(rec.content)) {
    return empty;
  }

  const version =
    typeof rec.version === 'number' && Number.isInteger(rec.version) && rec.version >= 1
      ? rec.version
      : DEFAULT_DOCUMENT_VERSION;

  if (rec.content.length === 0) {
    return { type: 'doc', version, content: [paragraph()] };
  }

  if (rec.content.every(isLegacySectionNode)) {
    return convertLegacySectionsToTiptap(rec.content, version);
  }

  const validTopLevel = rec.content.filter(
    (node): node is TiptapNode =>
      typeof node === 'object' &&
      node !== null &&
      !Array.isArray(node) &&
      typeof (node as Record<string, unknown>).type === 'string' &&
      ALLOWED_CLIENT_NODE_TYPES.has((node as Record<string, unknown>).type as string),
  );

  if (validTopLevel.length === 0) {
    return { type: 'doc', version, content: [paragraph()] };
  }

  return { type: 'doc', version, content: validTopLevel };
}

export function serializeEditorDoc(json: unknown, version = DEFAULT_DOCUMENT_VERSION): TiptapDoc {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    return { type: 'doc', version, content: [paragraph()] };
  }
  const rec = json as Record<string, unknown>;
  const content = Array.isArray(rec.content) ? (rec.content as TiptapNode[]) : [paragraph()];
  return {
    type: 'doc',
    version,
    content,
  };
}
