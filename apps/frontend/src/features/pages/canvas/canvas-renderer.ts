import type { PageObject } from '../objects/types';
import type { PointMm } from './stroke-geometry';

export interface ActiveStrokePreview {
  tool: 'pen' | 'highlighter';
  color: string;
  strokeWidthMm: number;
  opacity: number;
  points: PointMm[];
}

export interface ActiveShapePreview {
  kind: 'rect' | 'ellipse' | 'line' | 'arrow';
  strokeColor: string;
  strokeWidthMm: number;
  fillColor: string;
  opacity: number;
  startMm: PointMm;
  endMm: PointMm;
}

export function renderInkPoints(
  ctx: CanvasRenderingContext2D,
  points: readonly PointMm[],
  color: string,
  strokeWidthPx: number,
  opacity: number,
  isHighlighter: boolean,
  scaleX: number,
  scaleY: number,
): void {
  if (points.length === 0) return;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  if (isHighlighter) {
    ctx.globalCompositeOperation = 'multiply';
  }

  if (points.length === 1) {
    const p0 = points[0]!;
    const r = Math.max(1, (strokeWidthPx * (p0.p ?? 0.6)) / 2);
    ctx.beginPath();
    ctx.arc(p0.xMm * scaleX, p0.yMm * scaleY, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Smooth quadratic Bezier segments with optional stylus pressure modulation.
  const hasPressure = !isHighlighter && points.some((pt) => typeof pt.p === 'number');
  if (!hasPressure) {
    ctx.lineWidth = Math.max(1, strokeWidthPx);
    ctx.beginPath();
    ctx.moveTo(points[0]!.xMm * scaleX, points[0]!.yMm * scaleY);
    for (let i = 1; i < points.length - 1; i += 1) {
      const curr = points[i]!;
      const next = points[i + 1]!;
      const midX = ((curr.xMm + next.xMm) / 2) * scaleX;
      const midY = ((curr.yMm + next.yMm) / 2) * scaleY;
      ctx.quadraticCurveTo(curr.xMm * scaleX, curr.yMm * scaleY, midX, midY);
    }
    const last = points[points.length - 1]!;
    ctx.lineTo(last.xMm * scaleX, last.yMm * scaleY);
    ctx.stroke();
    ctx.restore();
    return;
  }

  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const p = ((a.p ?? 0.5) + (b.p ?? 0.5)) / 2;
    ctx.lineWidth = Math.max(0.75, strokeWidthPx * (0.45 + p * 0.95));
    ctx.beginPath();
    ctx.moveTo(a.xMm * scaleX, a.yMm * scaleY);
    ctx.lineTo(b.xMm * scaleX, b.yMm * scaleY);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderShapeObject(
  ctx: CanvasRenderingContext2D,
  obj: PageObject,
  scaleX: number,
  scaleY: number,
): void {
  if (obj.type !== 'shape' || !obj.shape) return;
  const { kind, strokeColor, strokeWidthMm, fillColor, cornerRadiusMm } = obj.shape;
  const x = obj.xMm * scaleX;
  const y = obj.yMm * scaleY;
  const w = obj.widthMm * scaleX;
  const h = obj.heightMm * scaleY;
  const cx = x + w / 2;
  const cy = y + h / 2;

  ctx.save();
  ctx.globalAlpha = obj.opacity ?? 1;
  ctx.translate(cx, cy);
  if (obj.rotation) {
    ctx.rotate((obj.rotation * Math.PI) / 180);
  }
  ctx.translate(-cx, -cy);

  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(1, strokeWidthMm * scaleX);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const hasFill = fillColor && fillColor !== 'transparent';
  if (hasFill) ctx.fillStyle = fillColor;

  if (kind === 'rect') {
    const r = Math.min((cornerRadiusMm ?? 0) * scaleX, w / 2, h / 2);
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (hasFill) ctx.fill();
    ctx.stroke();
  } else if (kind === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
    if (hasFill) ctx.fill();
    ctx.stroke();
  } else {
    const x1 = obj.flipX ? x + w : x;
    const y1 = obj.flipY ? y + h : y;
    const x2 = obj.flipX ? x : x + w;
    const y2 = obj.flipY ? y : y + h;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    if (kind === 'arrow') {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = Math.max(8, ctx.lineWidth * 3.2);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(
        x2 - headLen * Math.cos(angle - Math.PI / 6),
        y2 - headLen * Math.sin(angle - Math.PI / 6),
      );
      ctx.moveTo(x2, y2);
      ctx.lineTo(
        x2 - headLen * Math.cos(angle + Math.PI / 6),
        y2 - headLen * Math.sin(angle + Math.PI / 6),
      );
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function renderCanvasLayer(params: {
  canvas: HTMLCanvasElement;
  objects: readonly PageObject[];
  layer: 'above' | 'behind';
  pageWidthMm: number;
  pageHeightMm: number;
  activeStroke?: ActiveStrokePreview | null;
  activeShape?: ActiveShapePreview | null;
  lassoPolygon?: readonly PointMm[] | null;
}): void {
  const { canvas, objects, layer, pageWidthMm, pageHeightMm } = params;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const cssW = canvas.clientWidth;
  const cssH = canvas.clientHeight;
  if (cssW <= 0 || cssH <= 0) return;

  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const scaleX = cssW / pageWidthMm;
  const scaleY = cssH / pageHeightMm;

  const layerObjects = objects
    .filter((o) => (o.layer ?? 'above') === layer && (o.type === 'ink' || o.type === 'shape'))
    .sort((a, b) => a.zIndex - b.zIndex);

  for (const obj of layerObjects) {
    if (obj.type === 'ink' && obj.ink) {
      const absPoints = obj.ink.points.map((pt) => ({
        xMm: obj.xMm + pt.xMm,
        yMm: obj.yMm + pt.yMm,
        p: pt.p,
      }));
      renderInkPoints(
        ctx,
        absPoints,
        obj.ink.color,
        obj.ink.strokeWidthMm * scaleX,
        obj.opacity ?? (obj.ink.tool === 'highlighter' ? 0.35 : 1),
        obj.ink.tool === 'highlighter',
        scaleX,
        scaleY,
      );
    } else if (obj.type === 'shape') {
      renderShapeObject(ctx, obj, scaleX, scaleY);
    }
  }

  if (layer === 'above' && params.activeStroke && params.activeStroke.points.length > 0) {
    renderInkPoints(
      ctx,
      params.activeStroke.points,
      params.activeStroke.color,
      params.activeStroke.strokeWidthMm * scaleX,
      params.activeStroke.opacity,
      params.activeStroke.tool === 'highlighter',
      scaleX,
      scaleY,
    );
  }

  if (layer === 'above' && params.activeShape) {
    const s = params.activeShape;
    const previewObj: PageObject = {
      id: 'preview',
      notebookId: '',
      pageId: '',
      type: 'shape',
      assetId: null,
      src: '',
      xMm: Math.min(s.startMm.xMm, s.endMm.xMm),
      yMm: Math.min(s.startMm.yMm, s.endMm.yMm),
      widthMm: Math.max(1, Math.abs(s.endMm.xMm - s.startMm.xMm)),
      heightMm: Math.max(1, Math.abs(s.endMm.yMm - s.startMm.yMm)),
      rotation: 0,
      zIndex: 9999,
      layer: 'above',
      opacity: s.opacity,
      flipX: s.endMm.xMm < s.startMm.xMm,
      flipY: s.endMm.yMm < s.startMm.yMm,
      aspectLocked: false,
      crop: null,
      style: { borderRadius: 0, borderWidth: 0, borderColor: 'transparent', shadow: 'none' },
      ink: null,
      shape: {
        kind: s.kind,
        strokeColor: s.strokeColor,
        strokeWidthMm: s.strokeWidthMm,
        fillColor: s.fillColor,
        cornerRadiusMm: s.kind === 'rect' ? 2 : 0,
      },
      alt: '',
      caption: '',
      groupId: null,
      locked: false,
      revision: 1,
      createdAt: '',
      updatedAt: '',
    };
    renderShapeObject(ctx, previewObj, scaleX, scaleY);
  }

  if (layer === 'above' && params.lassoPolygon && params.lassoPolygon.length > 1) {
    ctx.save();
    ctx.strokeStyle = '#2563eb';
    ctx.fillStyle = 'rgba(37, 99, 235, 0.1)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(params.lassoPolygon[0]!.xMm * scaleX, params.lassoPolygon[0]!.yMm * scaleY);
    for (let i = 1; i < params.lassoPolygon.length; i += 1) {
      ctx.lineTo(params.lassoPolygon[i]!.xMm * scaleX, params.lassoPolygon[i]!.yMm * scaleY);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
