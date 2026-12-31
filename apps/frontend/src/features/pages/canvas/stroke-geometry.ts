import type {
  PageObject,
  PageObjectInkPoint,
  PageObjectInkTool,
  PageObjectLayer,
  PageObjectShapeKind,
} from '../objects/types';

function roundMm(value: number): number {
  return Math.round(value * 100) / 100;
}

function clampObjectBounds(
  xMm: number,
  yMm: number,
  widthMm: number,
  heightMm: number,
  pageWidthMm: number,
  pageHeightMm: number,
): { xMm: number; yMm: number; widthMm: number; heightMm: number } {
  const safeW = roundMm(Math.max(0.5, Math.min(widthMm, pageWidthMm)));
  const safeH = roundMm(Math.max(0.5, Math.min(heightMm, pageHeightMm)));
  const safeX = roundMm(Math.max(0, Math.min(xMm, Math.max(0, pageWidthMm - safeW))));
  const safeY = roundMm(Math.max(0, Math.min(yMm, Math.max(0, pageHeightMm - safeH))));
  return { xMm: safeX, yMm: safeY, widthMm: safeW, heightMm: safeH };
}

export interface PointMm {
  xMm: number;
  yMm: number;
  p?: number;
  tx?: number;
  ty?: number;
}

export function generateClientObjectId(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 12; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function normalizeInkPointsToBox(
  absPoints: readonly PointMm[],
  strokeWidthMm: number,
  pageWidthMm: number,
  pageHeightMm: number,
): {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  points: PageObjectInkPoint[];
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of absPoints) {
    if (pt.xMm < minX) minX = pt.xMm;
    if (pt.yMm < minY) minY = pt.yMm;
    if (pt.xMm > maxX) maxX = pt.xMm;
    if (pt.yMm > maxY) maxY = pt.yMm;
  }

  const pad = Math.max(0.5, strokeWidthMm / 2);
  const rawX = Math.max(0, minX - pad);
  const rawY = Math.max(0, minY - pad);
  const rawW = Math.max(1, maxX - minX + pad * 2);
  const rawH = Math.max(1, maxY - minY + pad * 2);
  const box = clampObjectBounds(rawX, rawY, rawW, rawH, pageWidthMm, pageHeightMm);

  const relPoints: PageObjectInkPoint[] = absPoints.map((pt) => ({
    xMm: roundMm(Math.max(0, Math.min(box.widthMm, pt.xMm - box.xMm))),
    yMm: roundMm(Math.max(0, Math.min(box.heightMm, pt.yMm - box.yMm))),
    ...(pt.p !== undefined ? { p: Math.round(Math.max(0, Math.min(1, pt.p)) * 1000) / 1000 } : {}),
    ...(pt.tx !== undefined ? { tx: roundMm(pt.tx) } : {}),
    ...(pt.ty !== undefined ? { ty: roundMm(pt.ty) } : {}),
  }));

  return { ...box, points: relPoints };
}

export function buildInkStrokeObject(params: {
  notebookId: string;
  pageId: string;
  absPoints: readonly PointMm[];
  tool: PageObjectInkTool;
  color: string;
  strokeWidthMm: number;
  opacity: number;
  zIndex: number;
  layer: PageObjectLayer;
  pageWidthMm: number;
  pageHeightMm: number;
  groupId?: string | null;
}): PageObject {
  const box = normalizeInkPointsToBox(
    params.absPoints,
    params.strokeWidthMm,
    params.pageWidthMm,
    params.pageHeightMm,
  );
  const now = new Date().toISOString();
  return {
    id: generateClientObjectId(),
    notebookId: params.notebookId,
    pageId: params.pageId,
    type: 'ink',
    assetId: null,
    src: '',
    xMm: box.xMm,
    yMm: box.yMm,
    widthMm: box.widthMm,
    heightMm: box.heightMm,
    rotation: 0,
    zIndex: params.zIndex,
    layer: params.layer,
    opacity: params.opacity,
    flipX: false,
    flipY: false,
    aspectLocked: false,
    crop: null,
    style: { borderRadius: 0, borderWidth: 0, borderColor: 'transparent', shadow: 'none' },
    ink: {
      tool: params.tool,
      color: params.color,
      strokeWidthMm: roundMm(params.strokeWidthMm),
      points: box.points,
    },
    shape: null,
    alt: params.tool === 'highlighter' ? 'Highlighter stroke' : 'Handwritten stroke',
    caption: '',
    groupId: params.groupId ?? null,
    locked: false,
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildShapeObject(params: {
  notebookId: string;
  pageId: string;
  kind: PageObjectShapeKind;
  startMm: PointMm;
  endMm: PointMm;
  strokeColor: string;
  strokeWidthMm: number;
  fillColor: string;
  opacity: number;
  zIndex: number;
  layer: PageObjectLayer;
  pageWidthMm: number;
  pageHeightMm: number;
}): PageObject {
  const x = Math.min(params.startMm.xMm, params.endMm.xMm);
  const y = Math.min(params.startMm.yMm, params.endMm.yMm);
  const w = Math.max(2, Math.abs(params.endMm.xMm - params.startMm.xMm));
  const h = Math.max(2, Math.abs(params.endMm.yMm - params.startMm.yMm));
  const box = clampObjectBounds(x, y, w, h, params.pageWidthMm, params.pageHeightMm);
  const now = new Date().toISOString();

  // Preserve line/arrow direction via flipX / flipY when drawn right-to-left or bottom-to-top.
  const flipX = params.endMm.xMm < params.startMm.xMm;
  const flipY = params.endMm.yMm < params.startMm.yMm;

  return {
    id: generateClientObjectId(),
    notebookId: params.notebookId,
    pageId: params.pageId,
    type: 'shape',
    assetId: null,
    src: '',
    xMm: box.xMm,
    yMm: box.yMm,
    widthMm: box.widthMm,
    heightMm: box.heightMm,
    rotation: 0,
    zIndex: params.zIndex,
    layer: params.layer,
    opacity: params.opacity,
    flipX,
    flipY,
    aspectLocked: false,
    crop: null,
    style: { borderRadius: 0, borderWidth: 0, borderColor: 'transparent', shadow: 'none' },
    ink: null,
    shape: {
      kind: params.kind,
      strokeColor: params.strokeColor,
      strokeWidthMm: roundMm(params.strokeWidthMm),
      fillColor: params.fillColor,
      cornerRadiusMm: params.kind === 'rect' ? 2 : 0,
    },
    alt: `${params.kind} shape`,
    caption: '',
    groupId: null,
    locked: false,
    revision: 1,
    createdAt: now,
    updatedAt: now,
  };
}

export function distancePointToSegmentMm(p: PointMm, a: PointMm, b: PointMm): number {
  const dx = b.xMm - a.xMm;
  const dy = b.yMm - a.yMm;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(p.xMm - a.xMm, p.yMm - a.yMm);
  }
  const t = Math.max(0, Math.min(1, ((p.xMm - a.xMm) * dx + (p.yMm - a.yMm) * dy) / lenSq));
  const projX = a.xMm + t * dx;
  const projY = a.yMm + t * dy;
  return Math.hypot(p.xMm - projX, p.yMm - projY);
}

export function getAbsoluteInkPoints(obj: PageObject): PointMm[] {
  if (obj.type !== 'ink' || !obj.ink) return [];
  return obj.ink.points.map((pt) => ({
    xMm: obj.xMm + pt.xMm,
    yMm: obj.yMm + pt.yMm,
    ...(pt.p !== undefined ? { p: pt.p } : {}),
    ...(pt.tx !== undefined ? { tx: pt.tx } : {}),
    ...(pt.ty !== undefined ? { ty: pt.ty } : {}),
  }));
}

export function hitTestInkStroke(obj: PageObject, pointMm: PointMm, toleranceMm: number): boolean {
  if (obj.type !== 'ink' || !obj.ink) return false;
  const threshold = toleranceMm + obj.ink.strokeWidthMm / 2;
  if (
    pointMm.xMm < obj.xMm - threshold ||
    pointMm.xMm > obj.xMm + obj.widthMm + threshold ||
    pointMm.yMm < obj.yMm - threshold ||
    pointMm.yMm > obj.yMm + obj.heightMm + threshold
  ) {
    return false;
  }

  const pts = getAbsoluteInkPoints(obj);
  if (pts.length === 0) return false;
  if (pts.length === 1) {
    const p0 = pts[0]!;
    return Math.hypot(pointMm.xMm - p0.xMm, pointMm.yMm - p0.yMm) <= threshold;
  }
  for (let i = 0; i < pts.length - 1; i += 1) {
    if (distancePointToSegmentMm(pointMm, pts[i]!, pts[i + 1]!) <= threshold) {
      return true;
    }
  }
  return false;
}

/**
 * Splits an ink stroke by removing points intersected by the eraser path,
 * returning 0, 1, or multiple valid sub-stroke PageObjects.
 */
export function partialEraseInkStroke(
  obj: PageObject,
  eraserPointsMm: readonly PointMm[],
  eraserRadiusMm: number,
  pageWidthMm: number,
  pageHeightMm: number,
): { changed: boolean; replacements: PageObject[] } {
  if (obj.type !== 'ink' || !obj.ink || obj.locked || eraserPointsMm.length === 0) {
    return { changed: false, replacements: [obj] };
  }

  const absPts = getAbsoluteInkPoints(obj);
  if (absPts.length === 0) return { changed: false, replacements: [] };

  const threshold = eraserRadiusMm + obj.ink.strokeWidthMm / 2;
  const keptFlags = absPts.map((pt) => {
    for (let i = 0; i < eraserPointsMm.length; i += 1) {
      const e0 = eraserPointsMm[i]!;
      if (Math.hypot(pt.xMm - e0.xMm, pt.yMm - e0.yMm) <= threshold) {
        return false;
      }
      if (i < eraserPointsMm.length - 1) {
        const e1 = eraserPointsMm[i + 1]!;
        if (distancePointToSegmentMm(pt, e0, e1) <= threshold) {
          return false;
        }
      }
    }
    return true;
  });

  if (keptFlags.every(Boolean)) {
    return { changed: false, replacements: [obj] };
  }

  const segments: PointMm[][] = [];
  let current: PointMm[] = [];
  for (let i = 0; i < absPts.length; i += 1) {
    if (keptFlags[i]) {
      current.push(absPts[i]!);
    } else if (current.length > 0) {
      segments.push(current);
      current = [];
    }
  }
  if (current.length > 0) {
    segments.push(current);
  }

  const replacements = segments
    .filter((seg) => seg.length >= 1)
    .map((seg, idx) => {
      const built = buildInkStrokeObject({
        notebookId: obj.notebookId,
        pageId: obj.pageId,
        absPoints: seg,
        tool: obj.ink!.tool,
        color: obj.ink!.color,
        strokeWidthMm: obj.ink!.strokeWidthMm,
        opacity: obj.opacity,
        zIndex: obj.zIndex,
        layer: obj.layer,
        pageWidthMm,
        pageHeightMm,
        groupId: obj.groupId,
      });
      if (idx === 0) {
        built.id = obj.id;
      }
      return built;
    });

  return { changed: true, replacements };
}

export function hitTestCanvasObject(obj: PageObject, pointMm: PointMm, toleranceMm = 3): boolean {
  if (obj.type === 'ink') {
    return hitTestInkStroke(obj, pointMm, toleranceMm);
  }
  return (
    pointMm.xMm >= obj.xMm - toleranceMm &&
    pointMm.xMm <= obj.xMm + obj.widthMm + toleranceMm &&
    pointMm.yMm >= obj.yMm - toleranceMm &&
    pointMm.yMm <= obj.yMm + obj.heightMm + toleranceMm
  );
}

export function pointInPolygon(point: PointMm, polygon: readonly PointMm[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i]!.xMm;
    const yi = polygon[i]!.yMm;
    const xj = polygon[j]!.xMm;
    const yj = polygon[j]!.yMm;
    const intersect =
      yi > point.yMm !== yj > point.yMm &&
      point.xMm < ((xj - xi) * (point.yMm - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function objectsInLasso(
  objects: readonly PageObject[],
  polygonMm: readonly PointMm[],
): PageObject[] {
  if (polygonMm.length < 3) return [];
  return objects.filter((obj) => {
    const center: PointMm = {
      xMm: obj.xMm + obj.widthMm / 2,
      yMm: obj.yMm + obj.heightMm / 2,
    };
    if (pointInPolygon(center, polygonMm)) return true;
    if (obj.type === 'ink') {
      const pts = getAbsoluteInkPoints(obj);
      return pts.some((pt) => pointInPolygon(pt, polygonMm));
    }
    return false;
  });
}

export function getCombinedBoundingBox(
  objects: readonly PageObject[],
): { xMm: number; yMm: number; widthMm: number; heightMm: number } | null {
  if (objects.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const obj of objects) {
    if (obj.xMm < minX) minX = obj.xMm;
    if (obj.yMm < minY) minY = obj.yMm;
    if (obj.xMm + obj.widthMm > maxX) maxX = obj.xMm + obj.widthMm;
    if (obj.yMm + obj.heightMm > maxY) maxY = obj.yMm + obj.heightMm;
  }
  return {
    xMm: roundMm(minX),
    yMm: roundMm(minY),
    widthMm: roundMm(Math.max(1, maxX - minX)),
    heightMm: roundMm(Math.max(1, maxY - minY)),
  };
}
