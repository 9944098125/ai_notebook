'use client';

import * as React from 'react';
import { Loader2, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  detectPresetId,
  DISPLAY_UNIT_OPTIONS,
  mmToUnit,
  PAGE_BACKGROUND_COLOR_PRESETS,
  PAGE_BACKGROUND_OPTIONS,
  PAGE_ORIENTATION_OPTIONS,
  PAGE_SIZE_PRESETS,
  presetDimensionsForOrientation,
  unitToMm,
} from '../constants';
import { pageSettingsSchema } from '../schemas';
import type {
  DisplayUnit,
  NotebookPage,
  PageBackgroundType,
  PageHeaderFooterAlign,
  PageHeaderFooterOverrideMode,
  PageOrientation,
  PageSizePresetId,
  UpdatePageSettingsPayload,
} from '../types';

interface PageSettingsDrawerProps {
  open: boolean;
  page: NotebookPage | null;
  onClose: () => void;
  onSave: (payload: UpdatePageSettingsPayload) => Promise<void>;
}

export function PageSettingsDrawer(props: PageSettingsDrawerProps) {
  if (!props.open || !props.page) return null;
  return <PageSettingsDrawerContent key={props.page.id} {...props} page={props.page} />;
}

function PageSettingsDrawerContent({
  page,
  onClose,
  onSave,
}: Omit<PageSettingsDrawerProps, 'page'> & { page: NotebookPage }) {
  const [title, setTitle] = React.useState(page.title);
  const [unit, setUnit] = React.useState<DisplayUnit>('mm');
  const [widthInput, setWidthInput] = React.useState(String(page.width));
  const [heightInput, setHeightInput] = React.useState(String(page.height));
  const [preset, setPreset] = React.useState<PageSizePresetId>(
    detectPresetId(page.width, page.height),
  );
  const [orientation, setOrientation] = React.useState<PageOrientation>(page.orientation);
  const [backgroundType, setBackgroundType] = React.useState<PageBackgroundType>(
    page.backgroundType,
  );
  const [backgroundColor, setBackgroundColor] = React.useState(page.backgroundColor);
  const [showPageNumber, setShowPageNumber] = React.useState(page.showPageNumber);
  const [headerMode, setHeaderMode] = React.useState<PageHeaderFooterOverrideMode>(
    page.headerOverride?.mode ?? 'inherit',
  );
  const [headerText, setHeaderText] = React.useState(page.headerOverride?.text ?? '');
  const [headerAlign, setHeaderAlign] = React.useState<PageHeaderFooterAlign>(
    page.headerOverride?.align ?? 'left',
  );
  const [footerMode, setFooterMode] = React.useState<PageHeaderFooterOverrideMode>(
    page.footerOverride?.mode ?? 'inherit',
  );
  const [footerText, setFooterText] = React.useState(page.footerOverride?.text ?? '');
  const [footerAlign, setFooterAlign] = React.useState<PageHeaderFooterAlign>(
    page.footerOverride?.align ?? 'center',
  );
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saving, onClose]);

  const handleUnitChange = (nextUnit: DisplayUnit) => {
    if (nextUnit === unit) return;
    const wMm = unitToMm(Number(widthInput), unit);
    const hMm = unitToMm(Number(heightInput), unit);
    setUnit(nextUnit);
    if (Number.isFinite(wMm) && Number.isFinite(hMm)) {
      setWidthInput(String(mmToUnit(wMm, nextUnit)));
      setHeightInput(String(mmToUnit(hMm, nextUnit)));
    }
  };

  const handlePresetChange = (nextPreset: PageSizePresetId) => {
    setPreset(nextPreset);
    if (nextPreset !== 'custom') {
      const dims = presetDimensionsForOrientation(nextPreset, orientation);
      setWidthInput(String(mmToUnit(dims.widthMm, unit)));
      setHeightInput(String(mmToUnit(dims.heightMm, unit)));
    }
    setError(null);
  };

  const handleOrientationChange = (nextOrientation: PageOrientation) => {
    if (nextOrientation === orientation) return;
    setOrientation(nextOrientation);
    const w = Number(widthInput);
    const h = Number(heightInput);
    if (Number.isFinite(w) && Number.isFinite(h)) {
      setWidthInput(String(h));
      setHeightInput(String(w));
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    const parsed = pageSettingsSchema.safeParse({
      title,
      width: Number(widthInput),
      height: Number(heightInput),
      unit,
      orientation,
      backgroundType,
      backgroundColor,
      showPageNumber,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid page settings.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        title: parsed.data.title.trim(),
        // Always submit canonical millimetres to the backend.
        width: unitToMm(parsed.data.width, parsed.data.unit),
        height: unitToMm(parsed.data.height, parsed.data.unit),
        orientation: parsed.data.orientation,
        backgroundType: parsed.data.backgroundType,
        backgroundColor: parsed.data.backgroundColor,
        showPageNumber: parsed.data.showPageNumber,
        headerOverride: {
          mode: headerMode,
          text: headerText.trim(),
          align: headerAlign,
        },
        footerOverride: {
          mode: footerMode,
          text: footerText.trim(),
          align: footerAlign,
        },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update page settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="page-settings-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-background/65 backdrop-blur-xs"
    >
      <button
        type="button"
        aria-label="Close page settings"
        className="fixed inset-0"
        onClick={() => {
          if (!saving) onClose();
        }}
      />

      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border/70 px-6 py-4">
          <div>
            <h2 id="page-settings-drawer-title" className="font-serif text-2xl font-medium">
              Page Settings
            </h2>
            <p className="text-xs text-muted-foreground">
              Page #{page.pageNumber} · Stored canonically in mm
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close drawer"
            disabled={saving}
            onClick={onClose}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden" noValidate>
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {error ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="ps-title">Page title</Label>
              <Input
                id="ps-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={saving}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ps-preset">Size preset</Label>
                <Select
                  id="ps-preset"
                  value={preset}
                  onValueChange={(val) => handlePresetChange(val as PageSizePresetId)}
                  options={PAGE_SIZE_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
                  ariaLabel="Size preset"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ps-unit">Display unit</Label>
                <Select
                  id="ps-unit"
                  value={unit}
                  onValueChange={(val) => handleUnitChange(val as DisplayUnit)}
                  options={DISPLAY_UNIT_OPTIONS.map((u) => ({ value: u.value, label: u.label }))}
                  ariaLabel="Display unit"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ps-width">Width ({unit})</Label>
                <Input
                  id="ps-width"
                  type="number"
                  step="0.1"
                  value={widthInput}
                  onChange={(e) => {
                    setPreset('custom');
                    setWidthInput(e.target.value);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ps-height">Height ({unit})</Label>
                <Input
                  id="ps-height"
                  type="number"
                  step="0.1"
                  value={heightInput}
                  onChange={(e) => {
                    setPreset('custom');
                    setHeightInput(e.target.value);
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Orientation</Label>
              <div className="grid grid-cols-2 gap-1 rounded-md border border-border p-1">
                {PAGE_ORIENTATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleOrientationChange(opt.value)}
                    className={cn(
                      'rounded px-2 py-1.5 text-xs font-medium transition-colors',
                      orientation === opt.value
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Background type</Label>
              <div className="grid grid-cols-3 gap-1 rounded-md border border-border p-1">
                {PAGE_BACKGROUND_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setBackgroundType(opt.value)}
                    className={cn(
                      'rounded px-2 py-1.5 text-xs font-medium transition-colors',
                      backgroundType === opt.value
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Background color</Label>
              <div className="flex flex-wrap gap-2">
                {PAGE_BACKGROUND_COLOR_PRESETS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    aria-label={c.label}
                    onClick={() => setBackgroundColor(c.value)}
                    className={cn(
                      'size-7 rounded-full border transition-transform',
                      backgroundColor.toLowerCase() === c.value.toLowerCase()
                        ? 'scale-110 border-primary ring-2 ring-primary/40'
                        : 'border-black/20',
                    )}
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border/70 bg-background/60 px-3.5 py-2.5 text-sm">
              <span>Show page number</span>
              <input
                type="checkbox"
                checked={showPageNumber}
                onChange={(e) => setShowPageNumber(e.target.checked)}
                className="size-4 accent-primary"
              />
            </label>

            <div className="space-y-3 rounded-lg border border-border/70 bg-background/50 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Page Header &amp; Footer Override
              </p>

              <div className="space-y-1.5">
                <Label className="text-xs">Header</Label>
                <div className="grid grid-cols-3 gap-1 rounded-md border border-border p-1">
                  {(['inherit', 'custom', 'none'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setHeaderMode(mode)}
                      className={cn(
                        'cursor-pointer rounded px-2 py-1 text-[11px] font-medium capitalize transition-colors',
                        headerMode === mode
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                {headerMode === 'custom' ? (
                  <div className="flex items-center gap-2 pt-1">
                    <Input
                      value={headerText}
                      onChange={(e) => setHeaderText(e.target.value)}
                      maxLength={120}
                      placeholder="Custom header text..."
                      className="h-8 flex-1 text-xs"
                    />
                    <Select
                      ariaLabel="Header alignment"
                      value={headerAlign}
                      onValueChange={(v) => setHeaderAlign(v as PageHeaderFooterAlign)}
                      options={[
                        { value: 'left', label: 'Left' },
                        { value: 'center', label: 'Center' },
                        { value: 'right', label: 'Right' },
                      ]}
                      className="h-8 w-24 text-xs"
                    />
                  </div>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Footer</Label>
                <div className="grid grid-cols-3 gap-1 rounded-md border border-border p-1">
                  {(['inherit', 'custom', 'none'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setFooterMode(mode)}
                      className={cn(
                        'cursor-pointer rounded px-2 py-1 text-[11px] font-medium capitalize transition-colors',
                        footerMode === mode
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                {footerMode === 'custom' ? (
                  <div className="flex items-center gap-2 pt-1">
                    <Input
                      value={footerText}
                      onChange={(e) => setFooterText(e.target.value)}
                      maxLength={120}
                      placeholder="Custom footer text..."
                      className="h-8 flex-1 text-xs"
                    />
                    <Select
                      ariaLabel="Footer alignment"
                      value={footerAlign}
                      onValueChange={(v) => setFooterAlign(v as PageHeaderFooterAlign)}
                      options={[
                        { value: 'left', label: 'Left' },
                        { value: 'center', label: 'Center' },
                        { value: 'right', label: 'Right' },
                      ]}
                      className="h-8 w-24 text-xs"
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border/70 px-6 py-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Saving…
                </>
              ) : (
                'Save settings'
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
