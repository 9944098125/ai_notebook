'use client';

import React from 'react';
import {
  ArrowUpRight,
  Circle,
  Eraser,
  Group,
  Highlighter,
  Lasso,
  Lock,
  LockOpen,
  Minus,
  MousePointer2,
  PenTool,
  Redo2,
  ScanText,
  Scissors,
  Square,
  Trash2,
  Undo2,
  Ungroup,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { CanvasToolId, PageObjectLayer } from '../objects/types';

export interface CanvasToolSettings {
  tool: CanvasToolId;
  color: string;
  strokeWidthMm: number;
  highlighterOpacity: number;
  fillColor: string;
  layer: PageObjectLayer;
}

interface CanvasToolbarProps {
  settings: CanvasToolSettings;
  onChangeSettings: (patch: Partial<CanvasToolSettings>) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  selectedCount: number;
  selectedInkCount: number;
  hasGroupSelected: boolean;
  anyLockedSelected: boolean;
  onGroup: () => void;
  onUngroup: () => void;
  onToggleLock: () => void;
  onDeleteSelected: () => void;
  onRecognizeHandwriting: () => void;
}

const PEN_COLORS = [
  { label: 'Ink Black', value: '#0f172a' },
  { label: 'Royal Blue', value: '#2563eb' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Crimson', value: '#dc2626' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Violet', value: '#7c3aed' },
  { label: 'Highlighter Yellow', value: '#fde047' },
] as const;

const WIDTH_PRESETS = [
  { label: 'Fine (1mm)', value: 1 },
  { label: 'Medium (2mm)', value: 2 },
  { label: 'Bold (4mm)', value: 4 },
  { label: 'Marker (8mm)', value: 8 },
] as const;

function ToolButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip content={label}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        disabled={disabled}
        onClick={onClick}
        className={cn(
          'inline-flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-md px-2 text-xs transition-colors disabled:pointer-events-none disabled:opacity-40',
          active
            ? 'bg-primary text-primary-foreground'
            : 'text-foreground/80 hover:bg-accent hover:text-accent-foreground',
        )}
      >
        {children}
      </button>
    </Tooltip>
  );
}

export function CanvasToolbar({
  settings,
  onChangeSettings,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  selectedCount,
  selectedInkCount,
  hasGroupSelected,
  anyLockedSelected,
  onGroup,
  onUngroup,
  onToggleLock,
  onDeleteSelected,
  onRecognizeHandwriting,
}: CanvasToolbarProps) {
  const isShapeActive = settings.tool.startsWith('shape-');

  return (
    <div
      role="toolbar"
      aria-label="Drawing and handwriting toolbar"
      className="flex flex-wrap items-center gap-1 border-b border-border/70 bg-card/95 px-3 py-1.5 backdrop-blur-xs sm:px-4"
    >
      <ToolButton
        label="Text & Select (Esc)"
        active={settings.tool === 'select'}
        onClick={() => onChangeSettings({ tool: 'select' })}
      >
        <MousePointer2 className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Select</span>
      </ToolButton>

      <ToolButton
        label="Pen"
        active={settings.tool === 'pen'}
        onClick={() =>
          onChangeSettings({ tool: 'pen', strokeWidthMm: Math.min(settings.strokeWidthMm, 4) })
        }
      >
        <PenTool className="h-3.5 w-3.5" />
        <span className="hidden md:inline">Pen</span>
      </ToolButton>

      <ToolButton
        label="Highlighter"
        active={settings.tool === 'highlighter'}
        onClick={() =>
          onChangeSettings({
            tool: 'highlighter',
            color: settings.color === '#0f172a' ? '#fde047' : settings.color,
            strokeWidthMm: Math.max(settings.strokeWidthMm, 6),
          })
        }
      >
        <Highlighter className="h-3.5 w-3.5" />
        <span className="hidden md:inline">Highlight</span>
      </ToolButton>

      <ToolButton
        label="Stroke Eraser"
        active={settings.tool === 'eraser-stroke'}
        onClick={() => onChangeSettings({ tool: 'eraser-stroke' })}
      >
        <Eraser className="h-3.5 w-3.5" />
        <span className="hidden lg:inline">Stroke Eraser</span>
      </ToolButton>

      <ToolButton
        label="Partial Eraser"
        active={settings.tool === 'eraser-partial'}
        onClick={() => onChangeSettings({ tool: 'eraser-partial' })}
      >
        <Scissors className="h-3.5 w-3.5" />
        <span className="hidden lg:inline">Partial Eraser</span>
      </ToolButton>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Tooltip content="Geometric shapes">
            <button
              type="button"
              aria-label="Geometric shapes"
              className={cn(
                'inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 text-xs transition-colors',
                isShapeActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-foreground/80 hover:bg-accent hover:text-accent-foreground',
              )}
            >
              <Square className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Shapes</span>
            </button>
          </Tooltip>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-40">
          <DropdownMenuItem onClick={() => onChangeSettings({ tool: 'shape-rect' })}>
            <Square className="mr-2 h-3.5 w-3.5" />
            Rectangle
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onChangeSettings({ tool: 'shape-ellipse' })}>
            <Circle className="mr-2 h-3.5 w-3.5" />
            Ellipse
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onChangeSettings({ tool: 'shape-line' })}>
            <Minus className="mr-2 h-3.5 w-3.5" />
            Line
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onChangeSettings({ tool: 'shape-arrow' })}>
            <ArrowUpRight className="mr-2 h-3.5 w-3.5" />
            Arrow
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ToolButton
        label="Lasso Select"
        active={settings.tool === 'lasso'}
        onClick={() => onChangeSettings({ tool: 'lasso' })}
      >
        <Lasso className="h-3.5 w-3.5" />
        <span className="hidden lg:inline">Lasso</span>
      </ToolButton>

      <span aria-hidden="true" className="mx-1 h-4 w-px bg-border" />

      {/* Color Swatches */}
      <div className="flex items-center gap-1" role="group" aria-label="Stroke color">
        {PEN_COLORS.map((c) => (
          <Tooltip key={c.value} content={c.label}>
            <button
              type="button"
              aria-label={c.label}
              onClick={() => onChangeSettings({ color: c.value })}
              className={cn(
                'h-4 w-4 cursor-pointer rounded-full border transition-transform',
                settings.color === c.value
                  ? 'scale-110 border-foreground ring-2 ring-primary/50'
                  : 'border-border/80',
              )}
              style={{ backgroundColor: c.value }}
            />
          </Tooltip>
        ))}
      </div>

      {/* Width Selector */}
      <div className="ml-1 flex items-center gap-0.5 rounded border border-border/70 bg-background p-0.5">
        {WIDTH_PRESETS.map((w) => (
          <Tooltip key={w.value} content={w.label}>
            <button
              type="button"
              aria-label={w.label}
              onClick={() => onChangeSettings({ strokeWidthMm: w.value })}
              className={cn(
                'cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                settings.strokeWidthMm === w.value
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {w.value}mm
            </button>
          </Tooltip>
        ))}
      </div>

      {settings.tool === 'highlighter' ? (
        <Tooltip
          content={`Highlighter opacity (${Math.round(settings.highlighterOpacity * 100)}%)`}
        >
          <label className="ml-1 flex items-center gap-1 text-[10px] text-muted-foreground">
            <span>Opacity</span>
            <input
              type="range"
              min={20}
              max={75}
              value={Math.round(settings.highlighterOpacity * 100)}
              onChange={(e) =>
                onChangeSettings({ highlighterOpacity: Number(e.target.value) / 100 })
              }
              className="w-14 accent-primary"
            />
          </label>
        </Tooltip>
      ) : null}

      <Tooltip content="Toggle drawing layer (above or behind text)">
        <button
          type="button"
          onClick={() =>
            onChangeSettings({ layer: settings.layer === 'above' ? 'behind' : 'above' })
          }
          className="ml-1 cursor-pointer rounded border border-border/70 bg-background px-2 py-0.5 text-[10px] font-medium text-muted-foreground hover:text-foreground"
        >
          Layer: {settings.layer === 'above' ? 'Above' : 'Behind'}
        </button>
      </Tooltip>

      {selectedCount > 0 ? (
        <>
          <span aria-hidden="true" className="mx-1 h-4 w-px bg-border" />
          {selectedCount >= 2 ? (
            <ToolButton label="Group selected objects" onClick={onGroup}>
              <Group className="h-3.5 w-3.5" />
            </ToolButton>
          ) : null}
          {hasGroupSelected ? (
            <ToolButton label="Ungroup objects" onClick={onUngroup}>
              <Ungroup className="h-3.5 w-3.5" />
            </ToolButton>
          ) : null}
          <ToolButton
            label={anyLockedSelected ? 'Unlock selected' : 'Lock selected'}
            onClick={onToggleLock}
          >
            {anyLockedSelected ? (
              <LockOpen className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
          </ToolButton>
          <ToolButton label="Delete selected" onClick={onDeleteSelected}>
            <Trash2 className="h-3.5 w-3.5 text-destructive" />
          </ToolButton>
          {selectedInkCount > 0 ? (
            <ToolButton label="Recognize selected handwriting" onClick={onRecognizeHandwriting}>
              <ScanText className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">Recognize</span>
            </ToolButton>
          ) : null}
        </>
      ) : null}

      <div className="ml-auto flex items-center gap-0.5">
        <ToolButton label="Undo drawing action" disabled={!canUndo} onClick={onUndo}>
          <Undo2 className="h-3.5 w-3.5" />
        </ToolButton>
        <ToolButton label="Redo drawing action" disabled={!canRedo} onClick={onRedo}>
          <Redo2 className="h-3.5 w-3.5" />
        </ToolButton>
      </div>
    </div>
  );
}
