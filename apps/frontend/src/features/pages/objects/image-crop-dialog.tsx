'use client';

import React, { useState } from 'react';
import { Crop, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { buildCropClipPath, normalizeCrop } from './coordinates';
import type { PageObjectCrop } from './types';

interface ImageCropDialogProps {
  open: boolean;
  src: string;
  initialCrop: PageObjectCrop | null;
  onClose: () => void;
  onApply: (crop: PageObjectCrop | null) => void;
}

export function ImageCropDialog({
  open,
  src,
  initialCrop,
  onClose,
  onApply,
}: ImageCropDialogProps) {
  const [x, setX] = useState(initialCrop?.x ?? 0);
  const [y, setY] = useState(initialCrop?.y ?? 0);
  const [width, setWidth] = useState(initialCrop?.width ?? 100);
  const [height, setHeight] = useState(initialCrop?.height ?? 100);

  const normalized = normalizeCrop({ x, y, width, height });
  const clipPath = buildCropClipPath(normalized);

  const handleReset = () => {
    setX(0);
    setY(0);
    setWidth(100);
    setHeight(100);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-primary" />
            <span>Non-Destructive Crop</span>
          </DialogTitle>
          <DialogDescription>
            Adjust the visible region in percentages. Your original uploaded image is preserved.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="relative flex h-56 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40 p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt="Crop preview"
              className="max-h-full max-w-full object-contain transition-all"
              style={{ clipPath }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="flex justify-between text-muted-foreground">
                <span>Left (X)</span>
                <span>{Math.round(x)}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={90}
                value={x}
                onChange={(e) => {
                  const nextX = Number(e.target.value);
                  setX(nextX);
                  if (nextX + width > 100) setWidth(Math.max(5, 100 - nextX));
                }}
                className="w-full accent-primary"
              />
            </label>

            <label className="space-y-1">
              <span className="flex justify-between text-muted-foreground">
                <span>Top (Y)</span>
                <span>{Math.round(y)}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={90}
                value={y}
                onChange={(e) => {
                  const nextY = Number(e.target.value);
                  setY(nextY);
                  if (nextY + height > 100) setHeight(Math.max(5, 100 - nextY));
                }}
                className="w-full accent-primary"
              />
            </label>

            <label className="space-y-1">
              <span className="flex justify-between text-muted-foreground">
                <span>Width</span>
                <span>{Math.round(width)}%</span>
              </span>
              <input
                type="range"
                min={10}
                max={100 - x}
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </label>

            <label className="space-y-1">
              <span className="flex justify-between text-muted-foreground">
                <span>Height</span>
                <span>{Math.round(height)}%</span>
              </span>
              <input
                type="range"
                min={10}
                max={100 - y}
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </label>
          </div>
        </div>

        <DialogFooter className="flex items-center justify-between sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            className="cursor-pointer gap-1"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Crop</span>
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose} className="cursor-pointer">
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                const isFull = x === 0 && y === 0 && width === 100 && height === 100;
                onApply(isFull ? null : normalized);
                onClose();
              }}
              className="cursor-pointer"
            >
              Apply Crop
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
