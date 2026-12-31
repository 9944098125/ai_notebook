'use client';

import React, { useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import {
  buildCropClipPath,
  clampObjectBounds,
  computeAspectLockedSize,
  computeSnappedPosition,
  pxToMm,
} from './coordinates';
import type { PageObject, UpdatePageObjectPayload } from './types';

interface PositionedObjectsLayerProps {
  objects: PageObject[];
  layer: 'above' | 'behind';
  pageWidthMm: number;
  pageHeightMm: number;
  selectedObjectId: string | null;
  snapToGrid: boolean;
  onSelectObject: (objectId: string | null) => void;
  onCommitObjectChange: (objectId: string, patch: UpdatePageObjectPayload) => void;
  onDeleteObject: (objectId: string) => void;
}

const SHADOW_CLASS_MAP: Record<PageObject['style']['shadow'], string> = {
  none: '',
  sm: 'shadow-sm',
  md: 'shadow-md',
  lg: 'shadow-xl',
};

export function PositionedObjectsLayer({
  objects,
  layer,
  pageWidthMm,
  pageHeightMm,
  selectedObjectId,
  snapToGrid,
  onSelectObject,
  onCommitObjectChange,
  onDeleteObject,
}: PositionedObjectsLayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [transient, setTransient] = useState<{
    id: string;
    xMm: number;
    yMm: number;
    widthMm: number;
    heightMm: number;
  } | null>(null);
  const [guides, setGuides] = useState<{ verticalMm: number | null; horizontalMm: number | null }>({
    verticalMm: null,
    horizontalMm: null,
  });

  const layerObjects = objects.filter((obj) => (obj.layer ?? 'above') === layer);
  if (layerObjects.length === 0) return null;

  const startDrag = (event: React.PointerEvent, obj: PageObject) => {
    if (obj.locked) {
      onSelectObject(obj.id);
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onSelectObject(obj.id);

    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const origX = obj.xMm;
    const origY = obj.yMm;
    let latest = { xMm: origX, yMm: origY };

    const onMove = (moveEvent: PointerEvent) => {
      const dxMm = pxToMm(moveEvent.clientX - startClientX, rect.width, pageWidthMm);
      const dyMm = pxToMm(moveEvent.clientY - startClientY, rect.height, pageHeightMm);
      const snapped = computeSnappedPosition({
        xMm: origX + dxMm,
        yMm: origY + dyMm,
        widthMm: obj.widthMm,
        heightMm: obj.heightMm,
        pageWidthMm,
        pageHeightMm,
        snapToGrid,
        snapToEdges: true,
      });
      latest = { xMm: snapped.xMm, yMm: snapped.yMm };
      setGuides(snapped.guides);
      setTransient({
        id: obj.id,
        xMm: snapped.xMm,
        yMm: snapped.yMm,
        widthMm: obj.widthMm,
        heightMm: obj.heightMm,
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setGuides({ verticalMm: null, horizontalMm: null });
      setTransient(null);
      if (latest.xMm !== origX || latest.yMm !== origY) {
        onCommitObjectChange(obj.id, {
          xMm: latest.xMm,
          yMm: latest.yMm,
          expectedRevision: obj.revision,
        });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (
    event: React.PointerEvent,
    obj: PageObject,
    corner: 'se' | 'sw' | 'ne' | 'nw',
  ) => {
    if (obj.locked) return;
    event.preventDefault();
    event.stopPropagation();

    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const orig = { xMm: obj.xMm, yMm: obj.yMm, widthMm: obj.widthMm, heightMm: obj.heightMm };
    let latest = { ...orig };

    const onMove = (moveEvent: PointerEvent) => {
      const dxMm = pxToMm(moveEvent.clientX - startClientX, rect.width, pageWidthMm);
      const dyMm = pxToMm(moveEvent.clientY - startClientY, rect.height, pageHeightMm);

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
      setTransient({ id: obj.id, ...latest });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setTransient(null);
      if (
        latest.xMm !== orig.xMm ||
        latest.yMm !== orig.yMm ||
        latest.widthMm !== orig.widthMm ||
        latest.heightMm !== orig.heightMm
      ) {
        onCommitObjectChange(obj.id, {
          ...latest,
          expectedRevision: obj.revision,
        });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      ref={containerRef}
      data-testid={`positioned-objects-layer-${layer}`}
      className={`pointer-events-none absolute inset-0 ${layer === 'behind' ? 'z-0' : 'z-20'}`}
    >
      {/* Alignment guide lines during active drag */}
      {guides.verticalMm !== null ? (
        <div
          aria-hidden="true"
          className="absolute inset-y-0 w-px bg-primary/70"
          style={{ left: `${(guides.verticalMm / pageWidthMm) * 100}%` }}
        />
      ) : null}
      {guides.horizontalMm !== null ? (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 h-px bg-primary/70"
          style={{ top: `${(guides.horizontalMm / pageHeightMm) * 100}%` }}
        />
      ) : null}

      {layerObjects.map((obj) => {
        const activeRect = transient?.id === obj.id ? transient : obj;
        const isSelected = selectedObjectId === obj.id;
        const clipPath = buildCropClipPath(obj.crop);

        return (
          <div
            key={obj.id}
            role="button"
            tabIndex={0}
            aria-label={obj.alt || obj.caption || 'Positioned page image'}
            onPointerDown={(e) => startDrag(e, obj)}
            onKeyDown={(e) => {
              if (obj.locked) return;
              const step = e.shiftKey ? 5 : 1;
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                onCommitObjectChange(obj.id, {
                  xMm: Math.max(0, obj.xMm - step),
                  expectedRevision: obj.revision,
                });
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                onCommitObjectChange(obj.id, {
                  xMm: Math.min(pageWidthMm - obj.widthMm, obj.xMm + step),
                  expectedRevision: obj.revision,
                });
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                onCommitObjectChange(obj.id, {
                  yMm: Math.max(0, obj.yMm - step),
                  expectedRevision: obj.revision,
                });
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                onCommitObjectChange(obj.id, {
                  yMm: Math.min(pageHeightMm - obj.heightMm, obj.yMm + step),
                  expectedRevision: obj.revision,
                });
              } else if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                onDeleteObject(obj.id);
              }
            }}
            style={{
              left: `${(activeRect.xMm / pageWidthMm) * 100}%`,
              top: `${(activeRect.yMm / pageHeightMm) * 100}%`,
              width: `${(activeRect.widthMm / pageWidthMm) * 100}%`,
              height: `${(activeRect.heightMm / pageHeightMm) * 100}%`,
              zIndex: obj.zIndex,
              touchAction: 'none',
            }}
            className={`pointer-events-auto absolute select-none focus:outline-none ${
              obj.locked ? 'cursor-default' : 'cursor-move'
            } ${isSelected ? 'ring-2 ring-primary' : 'hover:ring-1 hover:ring-primary/50'}`}
          >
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
                style={{ clipPath }}
              />
            </div>

            {obj.locked ? (
              <span className="absolute left-1 top-1 rounded bg-background/85 p-0.5 text-muted-foreground shadow">
                <Lock className="h-3 w-3" />
              </span>
            ) : null}

            {isSelected && !obj.locked ? (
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
      })}
    </div>
  );
}
