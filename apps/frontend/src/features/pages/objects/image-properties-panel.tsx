'use client';

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Copy,
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  Lock,
  LockOpen,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ImageCropDialog } from './image-crop-dialog';
import type {
  PageObjectCrop,
  PageObjectLayer,
  PageObjectShadow,
  PageObjectZOrderAction,
} from './types';

export type FlowImageLayout = 'inline' | 'block' | 'wrap-left' | 'wrap-right';
export type FlowImageAlign = 'left' | 'center' | 'right';

export interface ImageInspectorValues {
  kind: 'flow' | 'floating';
  src: string;
  alt: string;
  caption: string;
  widthPercent?: number;
  widthMm?: number;
  heightMm?: number;
  aspectLocked: boolean;
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  crop: PageObjectCrop | null;
  opacity: number;
  borderRadius: number;
  borderWidth: number;
  borderColor: string;
  shadow: PageObjectShadow;
  layout?: FlowImageLayout;
  align?: FlowImageAlign;
  layer?: PageObjectLayer;
  locked?: boolean;
}

interface ImagePropertiesPanelProps {
  values: ImageInspectorValues;
  snapToGrid?: boolean;
  onToggleSnapToGrid?: () => void;
  onChange: (patch: Partial<ImageInspectorValues>) => void;
  onResetTransformations: () => void;
  onReplaceFromLibrary: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onZOrder?: (action: PageObjectZOrderAction) => void;
  onConvertToFloating?: () => void;
  onClose: () => void;
}

const BORDER_COLOR_PRESETS = ['transparent', '#94a3b8', '#2563eb', '#059669', '#d97706', '#e11d48'];

export function ImagePropertiesPanel({
  values,
  snapToGrid,
  onToggleSnapToGrid,
  onChange,
  onResetTransformations,
  onReplaceFromLibrary,
  onDuplicate,
  onDelete,
  onZOrder,
  onConvertToFloating,
  onClose,
}: ImagePropertiesPanelProps) {
  const [cropOpen, setCropOpen] = useState(false);

  return (
    <aside
      aria-label="Image properties"
      className="flex w-full flex-col gap-3 rounded-xl border border-border bg-card p-3.5 text-xs shadow-lg lg:w-72"
    >
      <div className="flex items-center justify-between border-b border-border/70 pb-2">
        <span className="font-semibold uppercase tracking-wider text-muted-foreground">
          {values.kind === 'floating' ? 'Floating Image (mm)' : 'Embedded Image'}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close image inspector"
          className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Size & Aspect Lock */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-medium text-foreground">Size</span>
          <button
            type="button"
            onClick={() => onChange({ aspectLocked: !values.aspectLocked })}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[10px] hover:bg-accent"
            title={values.aspectLocked ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
          >
            {values.aspectLocked ? (
              <Lock className="h-3 w-3 text-primary" />
            ) : (
              <LockOpen className="h-3 w-3 text-muted-foreground" />
            )}
            <span>{values.aspectLocked ? 'Aspect Locked' : 'Free Aspect'}</span>
          </button>
        </div>

        {values.kind === 'flow' ? (
          <label className="block space-y-1">
            <span className="flex justify-between text-[11px] text-muted-foreground">
              <span>Width</span>
              <span>{Math.round(values.widthPercent ?? 100)}%</span>
            </span>
            <input
              type="range"
              min={15}
              max={100}
              value={values.widthPercent ?? 100}
              onChange={(e) => onChange({ widthPercent: Number(e.target.value) })}
              className="w-full accent-primary"
            />
          </label>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-muted-foreground">Width (mm)</span>
              <input
                type="number"
                min={5}
                max={500}
                step={1}
                value={Math.round(values.widthMm ?? 80)}
                onChange={(e) => onChange({ widthMm: Math.max(5, Number(e.target.value) || 5) })}
                className="w-full rounded border border-input bg-background px-2 py-1 text-xs"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-muted-foreground">Height (mm)</span>
              <input
                type="number"
                min={5}
                max={500}
                step={1}
                value={Math.round(values.heightMm ?? 60)}
                onChange={(e) => onChange({ heightMm: Math.max(5, Number(e.target.value) || 5) })}
                className="w-full rounded border border-input bg-background px-2 py-1 text-xs"
              />
            </label>
          </div>
        )}
      </div>

      {/* Rotate, Flip & Crop */}
      <div className="space-y-2 border-t border-border/60 pt-2">
        <span className="font-medium text-foreground">Transform</span>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onChange({ rotation: (values.rotation - 90) % 360 })}
            className="h-7 cursor-pointer px-2"
            title="Rotate counterclockwise 90°"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onChange({ rotation: (values.rotation + 90) % 360 })}
            className="h-7 cursor-pointer px-2"
            title="Rotate clockwise 90°"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant={values.flipX ? 'default' : 'outline'}
            onClick={() => onChange({ flipX: !values.flipX })}
            className="h-7 cursor-pointer px-2"
            title="Flip horizontal"
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant={values.flipY ? 'default' : 'outline'}
            onClick={() => onChange({ flipY: !values.flipY })}
            className="h-7 cursor-pointer px-2"
            title="Flip vertical"
          >
            <FlipVertical2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant={values.crop ? 'default' : 'outline'}
            onClick={() => setCropOpen(true)}
            className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
          >
            <Crop className="h-3.5 w-3.5" />
            <span>Crop</span>
          </Button>
        </div>

        <label className="block space-y-1">
          <span className="flex justify-between text-[11px] text-muted-foreground">
            <span>Rotation</span>
            <span>{Math.round(values.rotation)}°</span>
          </span>
          <input
            type="range"
            min={-180}
            max={180}
            value={values.rotation}
            onChange={(e) => onChange({ rotation: Number(e.target.value) })}
            className="w-full accent-primary"
          />
        </label>
      </div>

      {/* Style: Opacity, Radius, Border, Shadow */}
      <div className="space-y-2 border-t border-border/60 pt-2">
        <span className="font-medium text-foreground">Appearance</span>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="flex justify-between text-[11px] text-muted-foreground">
              <span>Opacity</span>
              <span>{Math.round(values.opacity * 100)}%</span>
            </span>
            <input
              type="range"
              min={10}
              max={100}
              value={Math.round(values.opacity * 100)}
              onChange={(e) => onChange({ opacity: Number(e.target.value) / 100 })}
              className="w-full accent-primary"
            />
          </label>
          <label className="space-y-1">
            <span className="flex justify-between text-[11px] text-muted-foreground">
              <span>Radius</span>
              <span>{values.borderRadius}px</span>
            </span>
            <input
              type="range"
              min={0}
              max={48}
              value={values.borderRadius}
              onChange={(e) => onChange({ borderRadius: Number(e.target.value) })}
              className="w-full accent-primary"
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span>Border</span>
            <input
              type="number"
              min={0}
              max={12}
              value={values.borderWidth}
              onChange={(e) =>
                onChange({ borderWidth: Math.max(0, Math.min(12, Number(e.target.value) || 0)) })
              }
              className="w-12 rounded border border-input bg-background px-1.5 py-0.5 text-xs text-foreground"
            />
          </label>
          <div className="flex items-center gap-1">
            {BORDER_COLOR_PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onChange({ borderColor: c })}
                className={`h-4 w-4 cursor-pointer rounded-full border ${
                  values.borderColor === c ? 'ring-2 ring-primary' : 'border-border'
                }`}
                style={{ backgroundColor: c === 'transparent' ? 'transparent' : c }}
                title={`Border color: ${c}`}
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {(['none', 'sm', 'md', 'lg'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onChange({ shadow: s })}
              className={`cursor-pointer rounded border px-1.5 py-1 text-[10px] uppercase transition-colors ${
                values.shadow === s
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border hover:bg-accent'
              }`}
            >
              {s === 'none' ? 'Flat' : s}
            </button>
          ))}
        </div>
      </div>

      {/* Layout / Wrapping OR Layer & Z-Order */}
      <div className="space-y-2 border-t border-border/60 pt-2">
        {values.kind === 'flow' ? (
          <>
            <span className="font-medium text-foreground">Text Wrapping &amp; Layout</span>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  { id: 'block', label: 'Block' },
                  { id: 'inline', label: 'Inline' },
                  { id: 'wrap-left', label: 'Wrap Left' },
                  { id: 'wrap-right', label: 'Wrap Right' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ layout: opt.id })}
                  className={`cursor-pointer rounded border px-2 py-1 text-[11px] transition-colors ${
                    (values.layout ?? 'block') === opt.id
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border hover:bg-accent'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {onConvertToFloating ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onConvertToFloating}
                className="h-7 w-full cursor-pointer text-[11px]"
              >
                Float on Page (Free Position)
              </Button>
            ) : null}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <span className="font-medium text-foreground">Layer &amp; Order</span>
              {onToggleSnapToGrid ? (
                <button
                  type="button"
                  onClick={onToggleSnapToGrid}
                  className={`cursor-pointer rounded border px-1.5 py-0.5 text-[10px] ${
                    snapToGrid ? 'border-primary bg-primary/15 text-primary' : 'border-border'
                  }`}
                >
                  {snapToGrid ? 'Grid Snap: On' : 'Grid Snap: Off'}
                </button>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-1">
              {(['above', 'behind'] as const).map((layer) => (
                <button
                  key={layer}
                  type="button"
                  onClick={() => onChange({ layer })}
                  className={`cursor-pointer rounded border px-2 py-1 text-[11px] capitalize ${
                    (values.layer ?? 'above') === layer
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border hover:bg-accent'
                  }`}
                >
                  {layer === 'above' ? 'Above Text' : 'Behind Text'}
                </button>
              ))}
            </div>
            {onZOrder ? (
              <div className="grid grid-cols-4 gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onZOrder('bring-to-front')}
                  className="h-7 cursor-pointer px-1"
                  title="Bring to front"
                >
                  <ArrowUpToLine className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onZOrder('bring-forward')}
                  className="h-7 cursor-pointer px-1"
                  title="Bring forward"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onZOrder('send-backward')}
                  className="h-7 cursor-pointer px-1"
                  title="Send backward"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onZOrder('send-to-back')}
                  className="h-7 cursor-pointer px-1"
                  title="Send to back"
                >
                  <ArrowDownToLine className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Caption & Alt */}
      <div className="space-y-1.5 border-t border-border/60 pt-2">
        <input
          type="text"
          value={values.caption}
          maxLength={300}
          placeholder="Caption..."
          onChange={(e) => onChange({ caption: e.target.value })}
          className="w-full rounded border border-input bg-background px-2 py-1 text-xs"
        />
        <input
          type="text"
          value={values.alt}
          maxLength={240}
          placeholder="Accessible alt text..."
          onChange={(e) => onChange({ alt: e.target.value })}
          className="w-full rounded border border-input bg-background px-2 py-1 text-xs"
        />
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onReplaceFromLibrary}
          className="h-7 flex-1 cursor-pointer gap-1 text-[11px]"
        >
          <RefreshCw className="h-3 w-3" />
          <span>Replace</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onDuplicate}
          className="h-7 cursor-pointer gap-1 px-2 text-[11px]"
          title="Duplicate"
        >
          <Copy className="h-3 w-3" />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onResetTransformations}
          className="h-7 cursor-pointer px-2 text-[11px]"
          title="Reset transformations"
        >
          <RotateCcw className="h-3 w-3" />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onDelete}
          className="h-7 cursor-pointer px-2 text-destructive hover:bg-destructive/10"
          title="Remove image"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>

      <ImageCropDialog
        key={`${values.src}-${cropOpen ? 'open' : 'closed'}`}
        open={cropOpen}
        src={values.src}
        initialCrop={values.crop}
        onClose={() => setCropOpen(false)}
        onApply={(crop) => onChange({ crop })}
      />
    </aside>
  );
}
