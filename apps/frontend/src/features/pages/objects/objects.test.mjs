import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildCropClipPath,
  clampObjectBounds,
  computeAspectLockedSize,
  computeSnappedPosition,
  mmToPx,
  normalizeCrop,
  pxToMm,
} from './coordinates.ts';

test('pxToMm and mmToPx convert accurately relative to canonical page dimensions', () => {
  const mm = pxToMm(340, 680, 210);
  assert.equal(mm, 105);
  const px = mmToPx(105, 680, 210);
  assert.equal(px, 340);
});

test('clampObjectBounds keeps objects within canonical mm page boundaries', () => {
  const clamped = clampObjectBounds(200, 290, 50, 40, 210, 297);
  assert.deepEqual(clamped, { xMm: 160, yMm: 257, widthMm: 50, heightMm: 40 });
});

test('computeSnappedPosition snaps to grid and page center with alignment guides', () => {
  const centerSnap = computeSnappedPosition({
    xMm: 64,
    yMm: 1.5,
    widthMm: 80,
    heightMm: 60,
    pageWidthMm: 210,
    pageHeightMm: 297,
    snapToGrid: false,
    snapToEdges: true,
  });
  assert.equal(centerSnap.xMm, 65);
  assert.equal(centerSnap.yMm, 0);
  assert.equal(centerSnap.guides.verticalMm, 105);
  assert.equal(centerSnap.guides.horizontalMm, 0);

  const gridSnap = computeSnappedPosition({
    xMm: 12.4,
    yMm: 17.8,
    widthMm: 50,
    heightMm: 40,
    pageWidthMm: 210,
    pageHeightMm: 297,
    snapToGrid: true,
    gridSizeMm: 5,
    snapToEdges: false,
  });
  assert.equal(gridSnap.xMm, 10);
  assert.equal(gridSnap.yMm, 20);
});

test('computeAspectLockedSize preserves proportions across width/height edits', () => {
  const locked = computeAspectLockedSize(80, 40, 120, 40, 'width');
  assert.deepEqual(locked, { widthMm: 120, heightMm: 60 });
});

test('normalizeCrop and buildCropClipPath clamp percentages and build inset CSS', () => {
  const norm = normalizeCrop({ x: 10, y: 20, width: 60, height: 50 });
  assert.deepEqual(norm, { x: 10, y: 20, width: 60, height: 50 });
  assert.equal(buildCropClipPath(norm), 'inset(20% 30% 30% 10%)');
});
