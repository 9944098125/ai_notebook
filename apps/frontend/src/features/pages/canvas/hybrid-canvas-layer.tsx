'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import {
  buildCropClipPath,
  clampObjectBounds,
  computeAspectLockedSize,
  computeSnappedPosition,
  pxToMm,
  roundMm,
} from '../objects/coordinates';
import type { PageObject } from '../objects/types';
import {
  type ActiveShapePreview,
  type ActiveStrokePreview,
  renderCanvasLayer,
} from './canvas-renderer';
import type { CanvasToolSettings } from './canvas-toolbar';
import {
  buildInkStrokeObject,
  buildShapeObject,
  getCombinedBoundingBox,
  hitTestCanvasObject,
  hitTestInkStroke,
  objectsInLasso,
  partialEraseInkStroke,
  type PointMm,
} from './stroke-geometry';

interface HybridCanvasLayerProps {
  notebookId: string;
  pageId: string;
  objects: PageObject[];
  layer: 'above' | 'behind';
  pageWidthMm: number;
  pageHeightMm: number;
  toolSettings: CanvasToolSettings;
  selectedObjectIds: string[];
  snapToGrid: boolean;
  onSelectObjects: (ids: string[]) => void;
  onCommitObjects: (nextObjects: PageObject[], recordHistory?: boolean) => void;
}

const SHADOW_CLASS_MAP: Record<PageObject['style']['shadow'], string> = {
  none: '',
  sm: 'shadow-sm',
  md: 'shadow-md',
  lg: 'shadow-xl',
};

export function HybridCanvasLayer({
  notebookId,
  pageId,
  objects,
  layer,
  pageWidthMm,
  pageHeightMm,
  toolSettings,
  selectedObjectIds,
  snapToGrid,
  onSelectObjects,
  onCommitObjects,
}: HybridCanvasLayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Transient drawing state kept in refs + rAF to avoid React re-renders on pointermove.
  const activeStrokeRef = useRef<ActiveStrokePreview | null>(null);
  const activeShapeRef = useRef<ActiveShapePreview | null>(null);
  const eraserPathRef = useRef<PointMm[]>([]);
  const lassoRef = useRef<PointMm[]>([]);
  const activePointerIdRef = useRef<number | null>(null);
  const activePointerTypeRef = useRef<string | null>(null);
  const rafPendingRef = useRef(false);

  const [transientOffsets, setTransientOffsets] = useState<
    Record<string, { xMm: number; yMm: number; widthMm: number; heightMm: number }>
  >({});
  const [guides, setGuides] = useState<{ verticalMm: number | null; horizontalMm: number | null }>({
    verticalMm: null,
    horizontalMm: null,
  });

  const scheduleCanvasRedraw = React.useCallback(() => {
    if (rafPendingRef.current) return;
    rafPendingRef.current = true;
    window.requestAnimationFrame(() => {
      rafPendingRef.current = false;
      const canvas = canvasRef.current;
      if (!canvas) return;
      renderCanvasLayer({
        canvas,
        objects,
        layer,
        pageWidthMm,
        pageHeightMm,
        activeStroke: activeStrokeRef.current,
        activeShape: activeShapeRef.current,
        lassoPolygon: lassoRef.current.length > 1 ? lassoRef.current : null,
      });
    });
  }, [objects, layer, pageWidthMm, pageHeightMm]);

  useEffect(() => {
    scheduleCanvasRedraw();
  }, [scheduleCanvasRedraw, transientOffsets]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const obs = new ResizeObserver(() => scheduleCanvasRedraw());
    obs.observe(canvas);
    return () => obs.disconnect();
  }, [scheduleCanvasRedraw]);

  const toPagePointMm = (
    clientX: number,
    clientY: number,
    pointerType?: string,
    event?: React.PointerEvent,
  ): PointMm | null => {
    const container = containerRef.current;
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const xMm = Math.max(
      0,
      Math.min(pageWidthMm, pxToMm(clientX - rect.left, rect.width, pageWidthMm)),
    );
    const yMm = Math.max(
      0,
      Math.min(pageHeightMm, pxToMm(clientY - rect.top, rect.height, pageHeightMm)),
    );
    const pt: PointMm = { xMm, yMm };
    if (pointerType === 'pen' && event) {
      if (event.pressure > 0) pt.p = event.pressure;
      if (typeof event.tiltX === 'number') pt.tx = event.tiltX;
      if (typeof event.tiltY === 'number') pt.ty = event.tiltY;
    }
    return pt;
  };

  const nextZIndex = objects.reduce((max, o) => Math.max(max, o.zIndex), 0) + 1;

  const isDrawingTool = layer === 'above' && toolSettings.tool !== 'select';

  const handleCanvasPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDrawingTool) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    // Practical palm rejection: ignore touch events while an active stylus ('pen') stroke is in progress.
    if (activePointerIdRef.current !== null) {
      if (activePointerTypeRef.current === 'pen' && event.pointerType === 'touch') {
        return;
      }
      return;
    }

    const pt = toPagePointMm(event.clientX, event.clientY, event.pointerType, event);
    if (!pt) return;

    event.preventDefault();
    event.stopPropagation();
    activePointerIdRef.current = event.pointerId;
    activePointerTypeRef.current = event.pointerType;
    event.currentTarget.setPointerCapture(event.pointerId);

    if (toolSettings.tool === 'pen' || toolSettings.tool === 'highlighter') {
      activeStrokeRef.current = {
        tool: toolSettings.tool,
        color: toolSettings.color,
        strokeWidthMm: toolSettings.strokeWidthMm,
        opacity: toolSettings.tool === 'highlighter' ? toolSettings.highlighterOpacity : 1,
        points: [pt],
      };
      scheduleCanvasRedraw();
    } else if (toolSettings.tool.startsWith('shape-')) {
      const kind = toolSettings.tool.replace('shape-', '') as 'rect' | 'ellipse' | 'line' | 'arrow';
      activeShapeRef.current = {
        kind,
        strokeColor: toolSettings.color,
        strokeWidthMm: toolSettings.strokeWidthMm,
        fillColor: toolSettings.fillColor,
        opacity: 1,
        startMm: pt,
        endMm: pt,
      };
      scheduleCanvasRedraw();
    } else if (toolSettings.tool === 'eraser-stroke' || toolSettings.tool === 'eraser-partial') {
      eraserPathRef.current = [pt];
    } else if (toolSettings.tool === 'lasso') {
      lassoRef.current = [pt];
      scheduleCanvasRedraw();
    }
  };

  const handleCanvasPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    const pt = toPagePointMm(event.clientX, event.clientY, event.pointerType, event);
    if (!pt) return;

    if (activeStrokeRef.current) {
      const pts = activeStrokeRef.current.points;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(pt.xMm - last.xMm, pt.yMm - last.yMm) >= 0.35) {
        pts.push(pt);
        scheduleCanvasRedraw();
      }
    } else if (activeShapeRef.current) {
      activeShapeRef.current.endMm = pt;
      scheduleCanvasRedraw();
    } else if (toolSettings.tool === 'eraser-stroke' || toolSettings.tool === 'eraser-partial') {
      eraserPathRef.current.push(pt);
    } else if (toolSettings.tool === 'lasso') {
      lassoRef.current.push(pt);
      scheduleCanvasRedraw();
    }
  };

  const finishCanvasPointer = (event: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    activePointerIdRef.current = null;
    activePointerTypeRef.current = null;

    if (cancelled) {
      activeStrokeRef.current = null;
      activeShapeRef.current = null;
      eraserPathRef.current = [];
      lassoRef.current = [];
      scheduleCanvasRedraw();
      return;
    }

    if (activeStrokeRef.current) {
      const stroke = activeStrokeRef.current;
      activeStrokeRef.current = null;
      if (stroke.points.length > 0) {
        const obj = buildInkStrokeObject({
          notebookId,
          pageId,
          absPoints: stroke.points,
          tool: stroke.tool,
          color: stroke.color,
          strokeWidthMm: stroke.strokeWidthMm,
          opacity: stroke.opacity,
          zIndex: nextZIndex,
          layer: toolSettings.layer,
          pageWidthMm,
          pageHeightMm,
        });
        onCommitObjects([...objects, obj], true);
      }
      scheduleCanvasRedraw();
      return;
    }

    if (activeShapeRef.current) {
      const shape = activeShapeRef.current;
      activeShapeRef.current = null;
      const dist = Math.hypot(
        shape.endMm.xMm - shape.startMm.xMm,
        shape.endMm.yMm - shape.startMm.yMm,
      );
      if (dist >= 1.5) {
        const obj = buildShapeObject({
          notebookId,
          pageId,
          kind: shape.kind,
          startMm: shape.startMm,
          endMm: shape.endMm,
          strokeColor: shape.strokeColor,
          strokeWidthMm: shape.strokeWidthMm,
          fillColor: shape.fillColor,
          opacity: shape.opacity,
          zIndex: nextZIndex,
          layer: toolSettings.layer,
          pageWidthMm,
          pageHeightMm,
        });
        onCommitObjects([...objects, obj], true);
        onSelectObjects([obj.id]);
      }
      scheduleCanvasRedraw();
      return;
    }

    if (toolSettings.tool === 'eraser-stroke') {
      const path = eraserPathRef.current;
      eraserPathRef.current = [];
      const radiusMm = Math.max(2, toolSettings.strokeWidthMm);
      const remaining = objects.filter((obj) => {
        if (obj.type !== 'ink' || obj.locked) return true;
        return !path.some((pt) => hitTestInkStroke(obj, pt, radiusMm));
      });
      if (remaining.length !== objects.length) {
        onCommitObjects(remaining, true);
      }
      return;
    }

    if (toolSettings.tool === 'eraser-partial') {
      const path = eraserPathRef.current;
      eraserPathRef.current = [];
      const radiusMm = Math.max(2, toolSettings.strokeWidthMm);
      let anyChanged = false;
      const nextList: PageObject[] = [];
      for (const obj of objects) {
        if (obj.type !== 'ink' || obj.locked) {
          nextList.push(obj);
          continue;
        }
        const res = partialEraseInkStroke(obj, path, radiusMm, pageWidthMm, pageHeightMm);
        if (res.changed) anyChanged = true;
        nextList.push(...res.replacements);
      }
      if (anyChanged) {
        onCommitObjects(nextList, true);
      }
      return;
    }

    if (toolSettings.tool === 'lasso') {
      const poly = lassoRef.current;
      lassoRef.current = [];
      const matched = objectsInLasso(objects, poly).map((o) => o.id);
      onSelectObjects(matched);
      scheduleCanvasRedraw();
    }
  };

  // Expand selection to include all members of any selected group.
  const expandSelectionWithGroups = (ids: string[]): string[] => {
    const groupIds = new Set(
      objects.filter((o) => ids.includes(o.id) && o.groupId).map((o) => o.groupId as string),
    );
    if (groupIds.size === 0) return ids;
    const expanded = new Set(ids);
    for (const o of objects) {
      if (o.groupId && groupIds.has(o.groupId)) {
        expanded.add(o.id);
      }
    }
    return Array.from(expanded);
  };

  const selectSingleOrToggle = (event: React.PointerEvent, obj: PageObject) => {
    if (event.shiftKey) {
      const exists = selectedObjectIds.includes(obj.id);
      const base = exists
        ? selectedObjectIds.filter((id) => id !== obj.id)
        : [...selectedObjectIds, obj.id];
      onSelectObjects(expandSelectionWithGroups(base));
    } else if (!selectedObjectIds.includes(obj.id)) {
      onSelectObjects(expandSelectionWithGroups([obj.id]));
    }
  };

  const startGroupDrag = (event: React.PointerEvent, clickedObj: PageObject) => {
    if (toolSettings.tool !== 'select') return;
    event.preventDefault();
    event.stopPropagation();

    const activeIds = selectedObjectIds.includes(clickedObj.id)
      ? expandSelectionWithGroups(selectedObjectIds)
      : expandSelectionWithGroups([clickedObj.id]);
    if (!selectedObjectIds.includes(clickedObj.id)) {
      onSelectObjects(activeIds);
    }

    const movable = objects.filter((o) => activeIds.includes(o.id) && !o.locked);
    if (movable.length === 0) return;

    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const combined = getCombinedBoundingBox(movable);
    if (!combined) return;

    let latestDx = 0;
    let latestDy = 0;

    const onMove = (moveEvent: PointerEvent) => {
      const rawDx = pxToMm(moveEvent.clientX - startX, rect.width, pageWidthMm);
      const rawDy = pxToMm(moveEvent.clientY - startY, rect.height, pageHeightMm);
      const snapped = computeSnappedPosition({
        xMm: combined.xMm + rawDx,
        yMm: combined.yMm + rawDy,
        widthMm: combined.widthMm,
        heightMm: combined.heightMm,
        pageWidthMm,
        pageHeightMm,
        snapToGrid,
        snapToEdges: true,
      });
      latestDx = roundMm(snapped.xMm - combined.xMm);
      latestDy = roundMm(snapped.yMm - combined.yMm);
      setGuides(snapped.guides);
      const nextOffsets: Record<
        string,
        { xMm: number; yMm: number; widthMm: number; heightMm: number }
      > = {};
      for (const m of movable) {
        nextOffsets[m.id] = {
          xMm: roundMm(m.xMm + latestDx),
          yMm: roundMm(m.yMm + latestDy),
          widthMm: m.widthMm,
          heightMm: m.heightMm,
        };
      }
      setTransientOffsets(nextOffsets);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setGuides({ verticalMm: null, horizontalMm: null });
      setTransientOffsets({});
      if (latestDx !== 0 || latestDy !== 0) {
        const movableIds = new Set(movable.map((m) => m.id));
        const nextObjects = objects.map((o) =>
          movableIds.has(o.id)
            ? {
                ...o,
                ...clampObjectBounds(
                  o.xMm + latestDx,
                  o.yMm + latestDy,
                  o.widthMm,
                  o.heightMm,
                  pageWidthMm,
                  pageHeightMm,
                ),
              }
            : o,
        );
        onCommitObjects(nextObjects, true);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (
    event: React.PointerEvent,
    obj: PageObject,
    corner: 'nw' | 'ne' | 'sw' | 'se',
  ) => {
    if (obj.locked) return;
    event.preventDefault();
    event.stopPropagation();

    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const orig = { xMm: obj.xMm, yMm: obj.yMm, widthMm: obj.widthMm, heightMm: obj.heightMm };
    let latest = { ...orig };

    const onMove = (moveEvent: PointerEvent) => {
      const dxMm = pxToMm(moveEvent.clientX - startX, rect.width, pageWidthMm);
      const dyMm = pxToMm(moveEvent.clientY - startY, rect.height, pageHeightMm);
      let nextW = orig.widthMm + (corner === 'se' || corner === 'ne' ? dxMm : -dxMm);
      let nextH = orig.heightMm + (corner === 'se' || corner === 'sw' ? dyMm : -dyMm);
      if (obj.aspectLocked) {
        const locked = computeAspectLockedSize(orig.widthMm, orig.heightMm, nextW, nextH, 'width');
        nextW = locked.widthMm;
        nextH = locked.heightMm;
      }
      const nextX =
        corner === 'sw' || corner === 'nw' ? orig.xMm + (orig.widthMm - nextW) : orig.xMm;
      const nextY =
        corner === 'nw' || corner === 'ne' ? orig.yMm + (orig.heightMm - nextH) : orig.yMm;
      latest = clampObjectBounds(nextX, nextY, nextW, nextH, pageWidthMm, pageHeightMm);
      setTransientOffsets({ [obj.id]: latest });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setTransientOffsets({});
      if (
        latest.xMm !== orig.xMm ||
        latest.yMm !== orig.yMm ||
        latest.widthMm !== orig.widthMm ||
        latest.heightMm !== orig.heightMm
      ) {
        const nextObjects = objects.map((o) => (o.id === obj.id ? { ...o, ...latest } : o));
        onCommitObjects(nextObjects, true);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const layerObjects = objects.filter((o) => (o.layer ?? 'above') === layer);
  const selectedInLayer = layerObjects.filter((o) => selectedObjectIds.includes(o.id));
  const combinedSelectionBox =
    selectedInLayer.length > 1 ? getCombinedBoundingBox(selectedInLayer) : null;

  return (
    <div
      ref={containerRef}
      data-testid={`positioned-objects-layer-${layer}`}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onPointerUp={(e) => finishCanvasPointer(e, false)}
      onPointerCancel={(e) => finishCanvasPointer(e, true)}
      style={{ touchAction: isDrawingTool ? 'none' : 'auto' }}
      className={`absolute inset-0 ${layer === 'behind' ? 'z-0' : 'z-20'} ${
        isDrawingTool ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
      }`}
    >
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      {guides.verticalMm !== null ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-px bg-primary/70"
          style={{ left: `${(guides.verticalMm / pageWidthMm) * 100}%` }}
        />
      ) : null}
      {guides.horizontalMm !== null ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 h-px bg-primary/70"
          style={{ top: `${(guides.horizontalMm / pageHeightMm) * 100}%` }}
        />
      ) : null}

      {combinedSelectionBox ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded border border-dashed border-primary bg-primary/5"
          style={{
            left: `${(combinedSelectionBox.xMm / pageWidthMm) * 100}%`,
            top: `${(combinedSelectionBox.yMm / pageHeightMm) * 100}%`,
            width: `${(combinedSelectionBox.widthMm / pageWidthMm) * 100}%`,
            height: `${(combinedSelectionBox.heightMm / pageHeightMm) * 100}%`,
          }}
        />
      ) : null}

      {toolSettings.tool === 'select'
        ? layerObjects.map((obj) => {
            const box = transientOffsets[obj.id] ?? obj;
            const isSelected = selectedObjectIds.includes(obj.id);
            const isImage = obj.type === 'image';

            return (
              <div
                key={obj.id}
                role="button"
                tabIndex={0}
                aria-label={obj.alt || obj.caption || `${obj.type} object`}
                onPointerDown={(e) => {
                  if (!isImage) {
                    const pt = toPagePointMm(e.clientX, e.clientY);
                    if (pt && !hitTestCanvasObject(obj, pt, 4)) return;
                  }
                  selectSingleOrToggle(e, obj);
                  startGroupDrag(e, obj);
                }}
                onKeyDown={(e) => {
                  if (obj.locked) return;
                  const step = e.shiftKey ? 5 : 1;
                  let dx = 0;
                  let dy = 0;
                  if (e.key === 'ArrowLeft') dx = -step;
                  else if (e.key === 'ArrowRight') dx = step;
                  else if (e.key === 'ArrowUp') dy = -step;
                  else if (e.key === 'ArrowDown') dy = step;
                  else if (e.key === 'Delete' || e.key === 'Backspace') {
                    e.preventDefault();
                    onCommitObjects(
                      objects.filter((o) => !selectedObjectIds.includes(o.id)),
                      true,
                    );
                    onSelectObjects([]);
                    return;
                  } else {
                    return;
                  }
                  e.preventDefault();
                  const next = objects.map((o) =>
                    selectedObjectIds.includes(o.id) && !o.locked
                      ? {
                          ...o,
                          ...clampObjectBounds(
                            o.xMm + dx,
                            o.yMm + dy,
                            o.widthMm,
                            o.heightMm,
                            pageWidthMm,
                            pageHeightMm,
                          ),
                        }
                      : o,
                  );
                  onCommitObjects(next, true);
                }}
                style={{
                  left: `${(box.xMm / pageWidthMm) * 100}%`,
                  top: `${(box.yMm / pageHeightMm) * 100}%`,
                  width: `${(box.widthMm / pageWidthMm) * 100}%`,
                  height: `${(box.heightMm / pageHeightMm) * 100}%`,
                  zIndex: obj.zIndex,
                  touchAction: 'none',
                }}
                className={`pointer-events-auto absolute select-none focus:outline-none ${
                  obj.locked ? 'cursor-default' : 'cursor-move'
                } ${isSelected ? 'ring-2 ring-primary' : isImage ? 'hover:ring-1 hover:ring-primary/50' : ''}`}
              >
                {isImage ? (
                  <div
                    className={`h-full w-full overflow-hidden ${SHADOW_CLASS_MAP[obj.style?.shadow ?? 'none']}`}
                    style={{
                      opacity: obj.opacity ?? 1,
                      borderRadius: `${obj.style?.borderRadius ?? 8}px`,
                      borderWidth: `${obj.style?.borderWidth ?? 0}px`,
                      borderStyle: (obj.style?.borderWidth ?? 0) > 0 ? 'solid' : 'none',
                      borderColor: obj.style?.borderColor ?? 'transparent',
                      transform: `rotate(${obj.rotation ?? 0}deg) scaleX(${obj.flipX ? -1 : 1}) scaleY(${obj.flipY ? -1 : 1})`,
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={obj.src}
                      alt={obj.alt || obj.caption || 'Positioned image'}
                      draggable={false}
                      className="h-full w-full object-fill"
                      style={{ clipPath: buildCropClipPath(obj.crop) }}
                    />
                  </div>
                ) : null}

                {obj.locked && isSelected ? (
                  <span className="absolute left-1 top-1 rounded bg-background/85 p-0.5 text-muted-foreground shadow">
                    <Lock className="h-3 w-3" />
                  </span>
                ) : null}

                {isSelected && !obj.locked && selectedInLayer.length === 1 ? (
                  <>
                    {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                      <button
                        key={corner}
                        type="button"
                        aria-label={`Resize ${corner}`}
                        onPointerDown={(e) => startResize(e, obj, corner)}
                        className={`absolute h-3 w-3 rounded-full border border-primary bg-background shadow ${
                          corner === 'nw'
                            ? '-left-1.5 -top-1.5 cursor-nwse-resize'
                            : corner === 'ne'
                              ? '-right-1.5 -top-1.5 cursor-nesw-resize'
                              : corner === 'sw'
                                ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                                : '-bottom-1.5 -right-1.5 cursor-nwse-resize'
                        }`}
                      />
                    ))}
                  </>
                ) : null}
              </div>
            );
          })
        : null}
    </div>
  );
}
