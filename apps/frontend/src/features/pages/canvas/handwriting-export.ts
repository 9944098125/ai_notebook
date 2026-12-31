import type { PageObject } from '../objects/types';
import { renderInkPoints } from './canvas-renderer';

export interface TiptapTextParagraphNode {
  type: 'paragraph';
  content?: Array<{ type: 'text'; text: string }>;
}

/**
 * Converts plain-text OCR output into safe Tiptap paragraph nodes without
 * ever interpreting provider text as HTML.
 */
export function plainTextToTiptapNodes(rawText: string): TiptapTextParagraphNode[] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\0/g, '').trim();
  if (!normalized) return [];
  return normalized.split('\n').map((line) => {
    const cleanLine = line.trimEnd();
    return cleanLine.length > 0
      ? { type: 'paragraph', content: [{ type: 'text', text: cleanLine }] }
      : { type: 'paragraph' };
  });
}

/**
 * Renders only the selected `ink` objects onto an offscreen white-background PNG
 * at high resolution (capped at 1600px), preserving spatial relationships and stroke order.
 */
export function renderSelectedStrokesToPngDataUrl(
  strokes: readonly PageObject[],
  pageWidthMm: number,
  pageHeightMm: number,
): string | null {
  const inkStrokes = strokes
    .filter((obj) => obj.type === 'ink' && obj.ink && obj.ink.points.length > 0)
    .sort((a, b) => a.zIndex - b.zIndex);

  if (inkStrokes.length === 0 || typeof document === 'undefined') {
    return null;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of inkStrokes) {
    if (s.xMm < minX) minX = s.xMm;
    if (s.yMm < minY) minY = s.yMm;
    if (s.xMm + s.widthMm > maxX) maxX = s.xMm + s.widthMm;
    if (s.yMm + s.heightMm > maxY) maxY = s.yMm + s.heightMm;
  }

  const padMm = 6;
  const cropX = Math.max(0, minX - padMm);
  const cropY = Math.max(0, minY - padMm);
  const cropW = Math.min(pageWidthMm - cropX, Math.max(10, maxX - minX + padMm * 2));
  const cropH = Math.min(pageHeightMm - cropY, Math.max(10, maxY - minY + padMm * 2));

  const targetScale = Math.min(6, Math.max(2.5, 1200 / Math.max(cropW, cropH)));
  const widthPx = Math.min(1600, Math.max(120, Math.round(cropW * targetScale)));
  const heightPx = Math.min(1600, Math.max(120, Math.round(cropH * targetScale)));

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, widthPx, heightPx);

  const scaleX = widthPx / cropW;
  const scaleY = heightPx / cropH;

  for (const obj of inkStrokes) {
    if (!obj.ink) continue;
    const pts = obj.ink.points.map((pt) => ({
      xMm: obj.xMm - cropX + pt.xMm,
      yMm: obj.yMm - cropY + pt.yMm,
      p: pt.p,
    }));
    renderInkPoints(
      ctx,
      pts,
      obj.ink.color,
      obj.ink.strokeWidthMm * scaleX,
      obj.opacity ?? (obj.ink.tool === 'highlighter' ? 0.35 : 1),
      obj.ink.tool === 'highlighter',
      scaleX,
      scaleY,
    );
  }

  const dataUrl = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return dataUrl;
}
