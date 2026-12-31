import { HttpStatus } from '@nestjs/common';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { PAGE_DOCUMENT_VERSION } from './pages.constants';

export const ALLOWED_NODE_TYPES = new Set([
  'doc',
  'paragraph',
  'heading',
  'text',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'blockquote',
  'horizontalRule',
  'hardBreak',
  'codeBlock',
  'inlineMath',
  'blockMath',
  'mediaEmbed',
  'pageBreak',
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
]);

export const ALLOWED_MARK_TYPES = new Set([
  'bold',
  'italic',
  'underline',
  'strike',
  'code',
  'link',
  'textStyle',
  'highlight',
]);

const ALLOWED_LEGACY_KINDS = new Set([
  'heading',
  'region',
  'checklist',
  'schedule',
  'columns',
  'meta',
]);

const ALLOWED_LEGACY_KEYS = new Set(['id', 'kind', 'label', 'placeholder', 'items', 'columns']);

const NODE_ALLOWED_ATTRS: Record<string, Set<string>> = {
  heading: new Set(['level', 'textAlign']),
  paragraph: new Set(['textAlign']),
  orderedList: new Set(['start', 'type']),
  codeBlock: new Set(['language']),
  inlineMath: new Set(['latex']),
  blockMath: new Set(['latex']),
  mediaEmbed: new Set([
    'assetId',
    'src',
    'alt',
    'caption',
    'widthPercent',
    'aspectLocked',
    'rotation',
    'flipX',
    'flipY',
    'crop',
    'opacity',
    'borderRadius',
    'borderWidth',
    'borderColor',
    'shadow',
    'layout',
    'align',
  ]),
  taskItem: new Set(['checked']),
  table: new Set(['class']),
  tableCell: new Set(['colspan', 'rowspan', 'colwidth', 'align', 'backgroundColor']),
  tableHeader: new Set(['colspan', 'rowspan', 'colwidth', 'align', 'backgroundColor']),
  bulletList: new Set([]),
  listItem: new Set([]),
  taskList: new Set([]),
  blockquote: new Set([]),
  horizontalRule: new Set([]),
  hardBreak: new Set([]),
  pageBreak: new Set([]),
  text: new Set([]),
  tableRow: new Set([]),
};

const MARK_ALLOWED_ATTRS: Record<string, Set<string>> = {
  link: new Set(['href', 'target', 'rel', 'class']),
  textStyle: new Set(['color', 'fontSize', 'fontFamily']),
  highlight: new Set(['color']),
  bold: new Set([]),
  italic: new Set([]),
  underline: new Set([]),
  strike: new Set([]),
  code: new Set([]),
};

const ALLOWED_ALIGNMENTS = new Set(['left', 'center', 'right', 'justify']);
const ALLOWED_TABLE_ALIGNMENTS = new Set(['left', 'center', 'right']);
const ALLOWED_LINK_TARGETS = new Set(['_blank', '_self']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const RGB_COLOR_RE =
  /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/;
const FONT_SIZE_RE = /^\d{1,3}(?:\.\d{1,2})?px$/;
const FONT_FAMILY_RE = /^[a-zA-Z0-9\s,'"-]{1,80}$/;
const ALLOWED_CODE_LANGUAGES = new Set([
  '',
  'plaintext',
  'text',
  'javascript',
  'js',
  'typescript',
  'ts',
  'html',
  'xml',
  'css',
  'json',
  'python',
  'py',
  'bash',
  'sh',
  'shell',
  'sql',
  'markdown',
  'md',
  'yaml',
  'yml',
]);
const SAFE_CLASS_RE = /^[a-zA-Z0-9_\s-]{0,120}$/;
const SAFE_REL_RE = /^[a-zA-Z0-9\s-]{0,80}$/;
const SAFE_ORDERED_LIST_TYPE_RE = /^[1aAiI]?$/;
const OBJECT_ID_HEX_RE = /^[0-9a-fA-F]{24}$/;
const MAX_MATH_LATEX_LENGTH = 2000;
const MAX_MEDIA_ALT_LENGTH = 200;
const MAX_MEDIA_CAPTION_LENGTH = 240;

const MAX_DEPTH = 24;
const MAX_NODES = 5000;
const MAX_DOCUMENT_BYTES = 512 * 1024;
const MAX_LEGACY_STRING_LENGTH = 240;
const MAX_LEGACY_ARRAY_ITEMS = 50;

function fail(message: string): never {
  throw new AppException(ApiErrorCode.VALIDATION_ERROR, message, HttpStatus.BAD_REQUEST);
}

export function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isSafeColor(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  return HEX_COLOR_RE.test(raw.trim()) || RGB_COLOR_RE.test(raw.trim());
}

function assertAllowedKeys(
  record: Record<string, unknown>,
  allowed: Set<string>,
  context: string,
): void {
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      fail(`Unsupported attribute "${key}" on ${context}.`);
    }
  }
}

function isLegacyCandidate(node: unknown): boolean {
  if (typeof node !== 'object' || node === null || Array.isArray(node)) return false;
  const rec = node as Record<string, unknown>;
  return typeof rec.kind === 'string' && rec.type === undefined;
}

function validateLegacyStringArray(value: unknown, field: string): void {
  if (!Array.isArray(value)) {
    fail(`Legacy section field "${field}" must be an array of strings.`);
  }
  if (value.length > MAX_LEGACY_ARRAY_ITEMS) {
    fail(`Legacy section field "${field}" exceeds ${MAX_LEGACY_ARRAY_ITEMS} items.`);
  }
  for (const entry of value) {
    if (typeof entry !== 'string' || entry.length > MAX_LEGACY_STRING_LENGTH) {
      fail(`Legacy section field "${field}" contains an invalid entry.`);
    }
  }
}

/**
 * Validates a legitimate Prompt 08 template-section node strictly against the
 * exact section contract (`id`, `kind`, `label`, optional `placeholder`, `items`, `columns`).
 * Extra/unknown fields are rejected so legacy detection cannot bypass validation.
 */
function validateLegacySectionNode(node: unknown): void {
  if (typeof node !== 'object' || node === null || Array.isArray(node)) {
    fail('Document contains a malformed legacy section node.');
  }
  const rec = node as Record<string, unknown>;
  assertAllowedKeys(rec, ALLOWED_LEGACY_KEYS, 'legacy section');

  if (typeof rec.id !== 'string' || !rec.id.trim() || rec.id.length > 80) {
    fail('Legacy section requires a valid string "id".');
  }
  if (typeof rec.kind !== 'string' || !ALLOWED_LEGACY_KINDS.has(rec.kind)) {
    fail(`Unsupported legacy section kind "${String(rec.kind)}".`);
  }
  if (typeof rec.label !== 'string' || !rec.label.trim() || rec.label.length > 160) {
    fail('Legacy section requires a valid string "label".');
  }
  if (
    rec.placeholder !== undefined &&
    (typeof rec.placeholder !== 'string' || rec.placeholder.length > MAX_LEGACY_STRING_LENGTH)
  ) {
    fail('Legacy section "placeholder" must be a bounded string.');
  }
  if (rec.items !== undefined) {
    validateLegacyStringArray(rec.items, 'items');
  }
  if (rec.columns !== undefined) {
    validateLegacyStringArray(rec.columns, 'columns');
  }
}

function validateMark(mark: unknown): void {
  if (typeof mark !== 'object' || mark === null || Array.isArray(mark)) {
    fail('Document contains a malformed mark.');
  }
  const rec = mark as Record<string, unknown>;
  if (typeof rec.type !== 'string' || !ALLOWED_MARK_TYPES.has(rec.type)) {
    fail(`Unsupported mark type "${String(rec.type)}".`);
  }

  const attrs = rec.attrs;
  if (attrs === undefined || attrs === null) return;
  if (typeof attrs !== 'object' || Array.isArray(attrs)) {
    fail(`Malformed attributes for mark "${rec.type}".`);
  }
  const attrRec = attrs as Record<string, unknown>;
  const allowedAttrs = MARK_ALLOWED_ATTRS[rec.type] ?? new Set<string>();
  assertAllowedKeys(attrRec, allowedAttrs, `mark "${rec.type}"`);

  if (rec.type === 'link') {
    if (!isSafeHttpUrl(attrRec.href)) {
      fail('Links must use a valid http:// or https:// URL.');
    }
    if (
      attrRec.target !== undefined &&
      attrRec.target !== null &&
      (typeof attrRec.target !== 'string' || !ALLOWED_LINK_TARGETS.has(attrRec.target))
    ) {
      fail('Invalid link target attribute.');
    }
    if (
      attrRec.rel !== undefined &&
      attrRec.rel !== null &&
      (typeof attrRec.rel !== 'string' || !SAFE_REL_RE.test(attrRec.rel))
    ) {
      fail('Invalid link rel attribute.');
    }
    if (
      attrRec.class !== undefined &&
      attrRec.class !== null &&
      (typeof attrRec.class !== 'string' || !SAFE_CLASS_RE.test(attrRec.class))
    ) {
      fail('Invalid link class attribute.');
    }
  } else if (rec.type === 'textStyle') {
    if (attrRec.color !== undefined && attrRec.color !== null && !isSafeColor(attrRec.color)) {
      fail('Invalid textStyle color value.');
    }
    if (
      attrRec.fontSize !== undefined &&
      attrRec.fontSize !== null &&
      (typeof attrRec.fontSize !== 'string' || !FONT_SIZE_RE.test(attrRec.fontSize.trim()))
    ) {
      fail('Invalid fontSize value.');
    }
    if (
      attrRec.fontFamily !== undefined &&
      attrRec.fontFamily !== null &&
      (typeof attrRec.fontFamily !== 'string' || !FONT_FAMILY_RE.test(attrRec.fontFamily.trim()))
    ) {
      fail('Invalid fontFamily value.');
    }
  } else if (rec.type === 'highlight') {
    if (attrRec.color !== undefined && attrRec.color !== null && !isSafeColor(attrRec.color)) {
      fail('Invalid highlight color value.');
    }
  }
}

function validateSpanInt(value: unknown, field: string): void {
  if (value === undefined || value === null) return;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 20) {
    fail(`Invalid table ${field} value.`);
  }
}

function validateColwidth(value: unknown): void {
  if (value === undefined || value === null) return;
  if (!Array.isArray(value) || value.length > 20) {
    fail('Invalid table colwidth attribute.');
  }
  for (const width of value) {
    if (
      width !== null &&
      (typeof width !== 'number' || !Number.isFinite(width) || width <= 0 || width > 5000)
    ) {
      fail('Invalid table colwidth entry.');
    }
  }
}

function validateNode(node: unknown, depth: number, counter: { count: number }): void {
  if (depth > MAX_DEPTH) {
    fail('Document nesting exceeds maximum allowed depth.');
  }
  counter.count += 1;
  if (counter.count > MAX_NODES) {
    fail('Document exceeds maximum allowed node count.');
  }
  if (typeof node !== 'object' || node === null || Array.isArray(node)) {
    fail('Document contains a malformed node.');
  }
  const rec = node as Record<string, unknown>;
  if (typeof rec.type !== 'string' || !ALLOWED_NODE_TYPES.has(rec.type)) {
    fail(`Unsupported node type "${String(rec.type)}".`);
  }

  if (rec.type === 'text' && rec.text !== undefined && typeof rec.text !== 'string') {
    fail('Text node content must be a string.');
  }

  if (
    rec.type === 'mediaEmbed' &&
    (!rec.attrs || typeof rec.attrs !== 'object' || Array.isArray(rec.attrs))
  ) {
    fail('mediaEmbed requires valid attributes.');
  }

  if (rec.attrs !== undefined && rec.attrs !== null) {
    if (typeof rec.attrs !== 'object' || Array.isArray(rec.attrs)) {
      fail(`Malformed attributes for node "${rec.type}".`);
    }
    const attrs = rec.attrs as Record<string, unknown>;
    const allowedAttrs = NODE_ALLOWED_ATTRS[rec.type] ?? new Set<string>();
    assertAllowedKeys(attrs, allowedAttrs, `node "${rec.type}"`);

    if (rec.type === 'heading' && attrs.level !== undefined) {
      const lvl = attrs.level;
      if (typeof lvl !== 'number' || !Number.isInteger(lvl) || lvl < 1 || lvl > 6) {
        fail('Heading level must be an integer between 1 and 6.');
      }
    }
    if (attrs.textAlign !== undefined && attrs.textAlign !== null) {
      if (typeof attrs.textAlign !== 'string' || !ALLOWED_ALIGNMENTS.has(attrs.textAlign)) {
        fail('Invalid textAlign value.');
      }
    }
    if (rec.type === 'orderedList') {
      if (
        attrs.start !== undefined &&
        attrs.start !== null &&
        (typeof attrs.start !== 'number' ||
          !Number.isInteger(attrs.start) ||
          attrs.start < 1 ||
          attrs.start > 10_000)
      ) {
        fail('Invalid orderedList start value.');
      }
      if (
        attrs.type !== undefined &&
        attrs.type !== null &&
        (typeof attrs.type !== 'string' || !SAFE_ORDERED_LIST_TYPE_RE.test(attrs.type))
      ) {
        fail('Invalid orderedList type value.');
      }
    }
    if (rec.type === 'codeBlock') {
      if (
        attrs.language !== undefined &&
        attrs.language !== null &&
        (typeof attrs.language !== 'string' ||
          !ALLOWED_CODE_LANGUAGES.has(attrs.language.trim().toLowerCase()))
      ) {
        fail('Unsupported codeBlock language identifier.');
      }
    }
    if (rec.type === 'taskItem') {
      if (attrs.checked !== undefined && typeof attrs.checked !== 'boolean') {
        fail('taskItem checked attribute must be a boolean.');
      }
    }
    if (rec.type === 'inlineMath' || rec.type === 'blockMath') {
      if (
        attrs.latex !== undefined &&
        (typeof attrs.latex !== 'string' ||
          attrs.latex.length > MAX_MATH_LATEX_LENGTH ||
          attrs.latex.includes('\0'))
      ) {
        fail(`Invalid ${rec.type} latex expression.`);
      }
    }
    if (rec.type === 'mediaEmbed') {
      if (typeof attrs.assetId !== 'string' || !OBJECT_ID_HEX_RE.test(attrs.assetId)) {
        fail('mediaEmbed requires a valid assetId.');
      }
      if (!isSafeHttpUrl(attrs.src)) {
        fail('mediaEmbed requires a valid http:// or https:// src URL.');
      }
      if (
        attrs.alt !== undefined &&
        attrs.alt !== null &&
        (typeof attrs.alt !== 'string' || attrs.alt.length > MAX_MEDIA_ALT_LENGTH)
      ) {
        fail('Invalid mediaEmbed alt attribute.');
      }
      if (
        attrs.caption !== undefined &&
        attrs.caption !== null &&
        (typeof attrs.caption !== 'string' || attrs.caption.length > MAX_MEDIA_CAPTION_LENGTH)
      ) {
        fail('Invalid mediaEmbed caption attribute.');
      }
      if (
        attrs.widthPercent !== undefined &&
        attrs.widthPercent !== null &&
        (typeof attrs.widthPercent !== 'number' ||
          !Number.isFinite(attrs.widthPercent) ||
          attrs.widthPercent < 10 ||
          attrs.widthPercent > 100)
      ) {
        fail('mediaEmbed widthPercent must be a number between 10 and 100.');
      }
      if (
        attrs.aspectLocked !== undefined &&
        attrs.aspectLocked !== null &&
        typeof attrs.aspectLocked !== 'boolean'
      ) {
        fail('mediaEmbed aspectLocked must be a boolean.');
      }
      if (
        attrs.rotation !== undefined &&
        attrs.rotation !== null &&
        (typeof attrs.rotation !== 'number' ||
          !Number.isFinite(attrs.rotation) ||
          attrs.rotation < -360 ||
          attrs.rotation > 360)
      ) {
        fail('mediaEmbed rotation must be between -360 and 360 degrees.');
      }
      if (attrs.flipX !== undefined && attrs.flipX !== null && typeof attrs.flipX !== 'boolean') {
        fail('mediaEmbed flipX must be a boolean.');
      }
      if (attrs.flipY !== undefined && attrs.flipY !== null && typeof attrs.flipY !== 'boolean') {
        fail('mediaEmbed flipY must be a boolean.');
      }
      if (attrs.crop !== undefined && attrs.crop !== null) {
        if (typeof attrs.crop !== 'object' || Array.isArray(attrs.crop)) {
          fail('mediaEmbed crop must be an object or null.');
        }
        const c = attrs.crop as Record<string, unknown>;
        assertAllowedKeys(c, new Set(['x', 'y', 'width', 'height']), 'mediaEmbed crop');
        if (
          typeof c.x !== 'number' ||
          typeof c.y !== 'number' ||
          typeof c.width !== 'number' ||
          typeof c.height !== 'number' ||
          !Number.isFinite(c.x) ||
          !Number.isFinite(c.y) ||
          !Number.isFinite(c.width) ||
          !Number.isFinite(c.height) ||
          c.x < 0 ||
          c.y < 0 ||
          c.width <= 0 ||
          c.height <= 0 ||
          c.x + c.width > 100.01 ||
          c.y + c.height > 100.01
        ) {
          fail('Invalid mediaEmbed crop coordinates.');
        }
      }
      if (
        attrs.opacity !== undefined &&
        attrs.opacity !== null &&
        (typeof attrs.opacity !== 'number' ||
          !Number.isFinite(attrs.opacity) ||
          attrs.opacity < 0.1 ||
          attrs.opacity > 1)
      ) {
        fail('mediaEmbed opacity must be between 0.1 and 1.');
      }
      if (
        attrs.borderRadius !== undefined &&
        attrs.borderRadius !== null &&
        (typeof attrs.borderRadius !== 'number' ||
          !Number.isFinite(attrs.borderRadius) ||
          attrs.borderRadius < 0 ||
          attrs.borderRadius > 48)
      ) {
        fail('mediaEmbed borderRadius must be between 0 and 48.');
      }
      if (
        attrs.borderWidth !== undefined &&
        attrs.borderWidth !== null &&
        (typeof attrs.borderWidth !== 'number' ||
          !Number.isFinite(attrs.borderWidth) ||
          attrs.borderWidth < 0 ||
          attrs.borderWidth > 12)
      ) {
        fail('mediaEmbed borderWidth must be between 0 and 12.');
      }
      if (
        attrs.borderColor !== undefined &&
        attrs.borderColor !== null &&
        (typeof attrs.borderColor !== 'string' ||
          (attrs.borderColor !== 'transparent' &&
            !HEX_COLOR_RE.test(attrs.borderColor) &&
            !RGB_COLOR_RE.test(attrs.borderColor)))
      ) {
        fail('Invalid mediaEmbed borderColor.');
      }
      if (
        attrs.shadow !== undefined &&
        attrs.shadow !== null &&
        (typeof attrs.shadow !== 'string' || !new Set(['none', 'sm', 'md', 'lg']).has(attrs.shadow))
      ) {
        fail('Invalid mediaEmbed shadow preset.');
      }
      if (
        attrs.layout !== undefined &&
        attrs.layout !== null &&
        (typeof attrs.layout !== 'string' ||
          !new Set(['inline', 'block', 'wrap-left', 'wrap-right']).has(attrs.layout))
      ) {
        fail('Invalid mediaEmbed layout mode.');
      }
      if (
        attrs.align !== undefined &&
        attrs.align !== null &&
        (typeof attrs.align !== 'string' || !ALLOWED_TABLE_ALIGNMENTS.has(attrs.align))
      ) {
        fail('Invalid mediaEmbed alignment.');
      }
    }
    if (rec.type === 'table') {
      if (
        attrs.class !== undefined &&
        attrs.class !== null &&
        (typeof attrs.class !== 'string' || !SAFE_CLASS_RE.test(attrs.class))
      ) {
        fail('Invalid table class attribute.');
      }
    }
    if (rec.type === 'tableCell' || rec.type === 'tableHeader') {
      validateSpanInt(attrs.colspan, 'colspan');
      validateSpanInt(attrs.rowspan, 'rowspan');
      validateColwidth(attrs.colwidth);
      if (
        attrs.align !== undefined &&
        attrs.align !== null &&
        (typeof attrs.align !== 'string' || !ALLOWED_TABLE_ALIGNMENTS.has(attrs.align))
      ) {
        fail('Invalid table cell align value.');
      }
      if (
        attrs.backgroundColor !== undefined &&
        attrs.backgroundColor !== null &&
        attrs.backgroundColor !== '' &&
        !isSafeColor(attrs.backgroundColor)
      ) {
        fail('Invalid table cell backgroundColor value.');
      }
    }
  }

  if (rec.marks !== undefined) {
    if (!Array.isArray(rec.marks)) {
      fail('Node marks must be an array.');
    }
    for (const mark of rec.marks) {
      validateMark(mark);
    }
  }

  if (rec.content !== undefined) {
    if (!Array.isArray(rec.content)) {
      fail('Node content must be an array.');
    }
    if (rec.type === 'taskList') {
      for (const child of rec.content) {
        if (
          typeof child !== 'object' ||
          child === null ||
          (child as { type?: unknown }).type !== 'taskItem'
        ) {
          fail('taskList may only contain taskItem nodes.');
        }
      }
    }
    for (const child of rec.content) {
      validateNode(child, depth + 1, counter);
    }
  }
}

/**
 * Extracts all unique `mediaEmbed.attrs.assetId` values referenced in a validated document
 * so services can enforce backend asset ownership.
 */
export function extractEmbeddedAssetIds(raw: unknown): string[] {
  const ids = new Set<string>();
  const walk = (node: unknown, depth: number): void => {
    if (depth > MAX_DEPTH || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }
    const rec = node as Record<string, unknown>;
    if (rec.type === 'mediaEmbed' && rec.attrs && typeof rec.attrs === 'object') {
      const assetId = (rec.attrs as Record<string, unknown>).assetId;
      if (typeof assetId === 'string' && OBJECT_ID_HEX_RE.test(assetId)) {
        ids.add(assetId);
      }
    }
    if (Array.isArray(rec.content)) {
      for (const child of rec.content) walk(child, depth + 1);
    }
  };
  walk(raw, 0);
  return Array.from(ids);
}

/**
 * Validates either a canonical Tiptap/ProseMirror JSON document or a strict
 * legacy Prompt 08 template-section document. Rejects malformed JSON,
 * unsupported nodes/marks/attributes, extra legacy fields, unsafe URLs,
 * excessive nesting/node counts, and oversized payloads.
 */
export function validatePageDocument(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    fail('Document must be a JSON object.');
  }

  let serializedSize = 0;
  try {
    serializedSize = Buffer.byteLength(JSON.stringify(raw), 'utf8');
  } catch {
    fail('Document must be serializable JSON.');
  }
  if (serializedSize > MAX_DOCUMENT_BYTES) {
    fail(`Document exceeds the maximum allowed size of ${MAX_DOCUMENT_BYTES / 1024} KB.`);
  }

  const doc = raw as Record<string, unknown>;
  if (doc.type !== 'doc') {
    fail('Root document node must have type "doc".');
  }

  const version =
    typeof doc.version === 'number' && Number.isInteger(doc.version) && doc.version >= 1
      ? doc.version
      : PAGE_DOCUMENT_VERSION;

  const content = doc.content;
  if (!Array.isArray(content)) {
    fail('Root document content must be an array.');
  }

  const isLegacy = content.length > 0 && content.every(isLegacyCandidate);
  if (isLegacy) {
    if (content.length > MAX_LEGACY_ARRAY_ITEMS) {
      fail(`Legacy document exceeds ${MAX_LEGACY_ARRAY_ITEMS} sections.`);
    }
    for (const section of content) {
      validateLegacySectionNode(section);
    }
  } else {
    const counter = { count: 0 };
    for (const child of content) {
      validateNode(child, 1, counter);
    }
  }

  return {
    type: 'doc',
    version,
    content,
  };
}
