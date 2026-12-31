import type { PageObjectCrop } from './types';

export const MIN_OBJECT_SIZE_MM = 5;

export function roundMm(value: number): number {
  return Math.round(value * 100) / 100;
}

export function pxToMm(px: number, containerPx: number, pageMm: number): number {
  if (containerPx <= 0 || pageMm <= 0) return 0;
  return roundMm((px / containerPx) * pageMm);
}

export function mmToPx(mm: number, containerPx: number, pageMm: number): number {
  if (containerPx <= 0 || pageMm <= 0) return 0;
  return (mm / pageMm) * containerPx;
}

export function clampObjectBounds(
  xMm: number,
  yMm: number,
  widthMm: number,
  heightMm: number,
  pageWidthMm: number,
  pageHeightMm: number,
): { xMm: number; yMm: number; widthMm: number; heightMm: number } {
  const safeW = roundMm(Math.max(MIN_OBJECT_SIZE_MM, Math.min(widthMm, pageWidthMm)));
  const safeH = roundMm(Math.max(MIN_OBJECT_SIZE_MM, Math.min(heightMm, pageHeightMm)));
  const safeX = roundMm(Math.max(0, Math.min(xMm, Math.max(0, pageWidthMm - safeW))));
  const safeY = roundMm(Math.max(0, Math.min(yMm, Math.max(0, pageHeightMm - safeH))));
  return { xMm: safeX, yMm: safeY, widthMm: safeW, heightMm: safeH };
}

export interface SnapOptions {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  pageWidthMm: number;
  pageHeightMm: number;
  snapToGrid?: boolean;
  gridSizeMm?: number;
  snapToEdges?: boolean;
  edgeThresholdMm?: number;
}

export interface SnapResult {
  xMm: number;
  yMm: number;
  guides: {
    verticalMm: number | null;
    horizontalMm: number | null;
  };
}

export function computeSnappedPosition(opts: SnapOptions): SnapResult {
  let x = opts.xMm;
  let y = opts.yMm;
  let verticalMm: number | null = null;
  let horizontalMm: number | null = null;

  if (opts.snapToGrid) {
    const grid = Math.max(1, opts.gridSizeMm ?? 5);
    x = Math.round(x / grid) * grid;
    y = Math.round(y / grid) * grid;
  }

  if (opts.snapToEdges !== false) {
    const threshold = opts.edgeThresholdMm ?? 3;
    const centerX = opts.pageWidthMm / 2;
    const centerY = opts.pageHeightMm / 2;
    const objCenterX = x + opts.widthMm / 2;
    const objCenterY = y + opts.heightMm / 2;

    if (Math.abs(x) <= threshold) {
      x = 0;
      verticalMm = 0;
    } else if (Math.abs(x + opts.widthMm - opts.pageWidthMm) <= threshold) {
      x = opts.pageWidthMm - opts.widthMm;
      verticalMm = opts.pageWidthMm;
    } else if (Math.abs(objCenterX - centerX) <= threshold) {
      x = centerX - opts.widthMm / 2;
      verticalMm = centerX;
    }

    if (Math.abs(y) <= threshold) {
      y = 0;
      horizontalMm = 0;
    } else if (Math.abs(y + opts.heightMm - opts.pageHeightMm) <= threshold) {
      y = opts.pageHeightMm - opts.heightMm;
      horizontalMm = opts.pageHeightMm;
    } else if (Math.abs(objCenterY - centerY) <= threshold) {
      y = centerY - opts.heightMm / 2;
      horizontalMm = centerY;
    }
  }

  const clamped = clampObjectBounds(
    x,
    y,
    opts.widthMm,
    opts.heightMm,
    opts.pageWidthMm,
    opts.pageHeightMm,
  );

  return {
    xMm: clamped.xMm,
    yMm: clamped.yMm,
    guides: {
      verticalMm: verticalMm !== null ? roundMm(verticalMm) : null,
      horizontalMm: horizontalMm !== null ? roundMm(horizontalMm) : null,
    },
  };
}

export function computeAspectLockedSize(
  origWidth: number,
  origHeight: number,
  nextWidth: number,
  nextHeight: number,
  changedAxis: 'width' | 'height',
): { widthMm: number; heightMm: number } {
  const safeOrigW = Math.max(MIN_OBJECT_SIZE_MM, origWidth);
  const safeOrigH = Math.max(MIN_OBJECT_SIZE_MM, origHeight);
  const ratio = safeOrigW / safeOrigH;
  if (changedAxis === 'width') {
    const w = Math.max(MIN_OBJECT_SIZE_MM, nextWidth);
    return { widthMm: roundMm(w), heightMm: roundMm(w / ratio) };
  }
  const h = Math.max(MIN_OBJECT_SIZE_MM, nextHeight);
  return { widthMm: roundMm(h * ratio), heightMm: roundMm(h) };
}

export function normalizeCrop(crop: PageObjectCrop | null | undefined): PageObjectCrop | null {
  if (!crop) return null;
  const x = Math.max(0, Math.min(95, crop.x));
  const y = Math.max(0, Math.min(95, crop.y));
  const width = Math.max(5, Math.min(100 - x, crop.width));
  const height = Math.max(5, Math.min(100 - y, crop.height));
  return {
    x: roundMm(x),
    y: roundMm(y),
    width: roundMm(width),
    height: roundMm(height),
  };
}

export function buildCropClipPath(crop: PageObjectCrop | null | undefined): string | undefined {
  const norm = normalizeCrop(crop);
  if (!norm) return undefined;
  const top = norm.y;
  const right = Math.max(0, 100 - (norm.x + norm.width));
  const bottom = Math.max(0, 100 - (norm.y + norm.height));
  const left = norm.x;
  return `inset(${top}% ${right}% ${bottom}% ${left}%)`;
}
