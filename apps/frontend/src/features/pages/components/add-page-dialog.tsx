'use client';

import * as React from 'react';
import { Loader2, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import type { UserPreferences } from '@/features/settings/types';
import { cn } from '@/lib/utils';
import {
  DISPLAY_UNIT_OPTIONS,
  mapPreferenceBackgroundToPageBackground,
  mmToUnit,
  PAGE_BACKGROUND_COLOR_PRESETS,
  PAGE_BACKGROUND_OPTIONS,
  PAGE_ORIENTATION_OPTIONS,
  PAGE_SIZE_PRESETS,
  presetDimensionsForOrientation,
  unitToMm,
} from '../constants';
import { validateDimensionsInUnit } from '../schemas';
import type {
  CreatePagePayload,
  DisplayUnit,
  PageBackgroundType,
  PageOrientation,
  PageSizePresetId,
  PageTemplate,
} from '../types';
import { PageSurface } from './page-surface';

interface AddPageDialogProps {
  open: boolean;
  templates: PageTemplate[];
  editorPreferences?: UserPreferences['editor'];
  onClose: () => void;
  onCreate: (payload: CreatePagePayload) => Promise<void>;
}

export function AddPageDialog(props: AddPageDialogProps) {
  if (!props.open) return null;
  return <AddPageDialogContent {...props} />;
}

function AddPageDialogContent({
  templates,
  editorPreferences,
  onClose,
  onCreate,
}: AddPageDialogProps) {
  const defaultTemplate = templates[0];
  const initialOrientation: PageOrientation =
    editorPreferences?.defaultOrientation ?? defaultTemplate?.defaultOrientation ?? 'portrait';
  const initialPreset = editorPreferences?.defaultPageSize ?? 'a4';
  const initialDims = presetDimensionsForOrientation(initialPreset, initialOrientation);
  const initialBackground: PageBackgroundType = editorPreferences
    ? mapPreferenceBackgroundToPageBackground(editorPreferences.defaultPageBackground)
    : (defaultTemplate?.defaultBackgroundType ?? 'plain');

  const [selectedId, setSelectedId] = React.useState(defaultTemplate?.id ?? 'blank');
  const [title, setTitle] = React.useState('');
  const [preset, setPreset] = React.useState<PageSizePresetId>(initialPreset);
  const [unit, setUnit] = React.useState<DisplayUnit>('mm');
  const [orientation, setOrientation] = React.useState<PageOrientation>(initialOrientation);
  const [widthInput, setWidthInput] = React.useState(String(initialDims.widthMm));
  const [heightInput, setHeightInput] = React.useState(String(initialDims.heightMm));
  const [backgroundType, setBackgroundType] = React.useState<PageBackgroundType>(initialBackground);
  const [backgroundColor, setBackgroundColor] = React.useState(
    defaultTemplate?.defaultBackgroundColor ?? '#fdfcf9',
  );
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const selectedTemplate = templates.find((t) => t.id === selectedId) ?? defaultTemplate;

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [submitting, onClose]);

  const applyTemplate = (tpl: PageTemplate) => {
    setSelectedId(tpl.id);
    setOrientation(tpl.defaultOrientation);
    setBackgroundType(tpl.defaultBackgroundType);
    setBackgroundColor(tpl.defaultBackgroundColor);
    const dimsMatchPreset =
      (tpl.defaultWidth === 210 && tpl.defaultHeight === 297) ||
      (tpl.defaultWidth === 297 && tpl.defaultHeight === 210)
        ? 'a4'
        : (tpl.defaultWidth === 148 && tpl.defaultHeight === 210) ||
            (tpl.defaultWidth === 210 && tpl.defaultHeight === 148)
          ? 'a5'
          : 'custom';
    setPreset(dimsMatchPreset);
    setWidthInput(String(mmToUnit(tpl.defaultWidth, unit)));
    setHeightInput(String(mmToUnit(tpl.defaultHeight, unit)));
    setError(null);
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
    const prevW = Number(widthInput);
    const prevH = Number(heightInput);
    if (Number.isFinite(prevW) && Number.isFinite(prevH)) {
      setWidthInput(String(prevH));
      setHeightInput(String(prevW));
    }
  };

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

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    const w = Number(widthInput);
    const h = Number(heightInput);
    const dimError = validateDimensionsInUnit(w, h, unit);
    if (dimError) {
      setError(dimError);
      return;
    }

    setSubmitting(true);
    try {
      await onCreate({
        title: title.trim() || undefined,
        templateId: selectedId,
        width: unitToMm(w, unit),
        height: unitToMm(h, unit),
        orientation,
        backgroundType,
        backgroundColor,
        showPageNumber: true,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create page.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-page-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-4 backdrop-blur-xs"
    >
      <button
        type="button"
        aria-label="Close add page dialog"
        className="fixed inset-0"
        onClick={() => {
          if (!submitting) onClose();
        }}
      />

      <div className="relative z-10 flex max-h-[90svh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border/70 px-6 py-4">
          <div>
            <h2 id="add-page-dialog-title" className="font-serif text-2xl font-medium">
              Add Page
            </h2>
            <p className="text-xs text-muted-foreground">
              Choose a template and configure dimensions, orientation, and paper background.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close dialog"
            disabled={submitting}
            onClick={onClose}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden" noValidate>
          <div className="grid flex-1 gap-6 overflow-y-auto p-6 lg:grid-cols-[1.25fr_0.9fr]">
            {/* Template catalogue */}
            <div className="space-y-3">
              <Label>Template ({templates.length})</Label>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {templates.map((tpl) => {
                  const active = tpl.id === selectedId;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      aria-pressed={active}
                      className={cn(
                        'flex flex-col gap-2 rounded-lg border p-2.5 text-left transition-colors',
                        active
                          ? 'border-primary bg-accent/55 ring-1 ring-primary/35'
                          : 'border-border/80 bg-background/60 hover:border-primary/40',
                      )}
                    >
                      <div className="mx-auto w-full max-w-[78px]">
                        <PageSurface
                          compact
                          title={tpl.name}
                          pageNumber={1}
                          widthMm={tpl.defaultWidth}
                          heightMm={tpl.defaultHeight}
                          backgroundType={tpl.defaultBackgroundType}
                          backgroundColor={tpl.defaultBackgroundColor}
                          showPageNumber={false}
                          templateId={tpl.id}
                        />
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold leading-tight">{tpl.name}</p>
                        <p className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                          {tpl.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Configuration */}
            <div className="space-y-4">
              {error ? (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {error}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="add-page-title">Page title (optional)</Label>
                <Input
                  id="add-page-title"
                  placeholder={selectedTemplate ? `${selectedTemplate.name}` : 'Page title'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="add-page-preset">Page size</Label>
                  <Select
                    id="add-page-preset"
                    value={preset}
                    onValueChange={(val) => handlePresetChange(val as PageSizePresetId)}
                    options={PAGE_SIZE_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
                    ariaLabel="Page size"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="add-page-unit">Unit</Label>
                  <Select
                    id="add-page-unit"
                    value={unit}
                    onValueChange={(val) => handleUnitChange(val as DisplayUnit)}
                    options={DISPLAY_UNIT_OPTIONS.map((u) => ({ value: u.value, label: u.label }))}
                    ariaLabel="Unit"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="add-page-width">Width ({unit})</Label>
                  <Input
                    id="add-page-width"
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
                  <Label htmlFor="add-page-height">Height ({unit})</Label>
                  <Input
                    id="add-page-height"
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

              <div className="grid gap-3 sm:grid-cols-2">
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
                  <Label>Background</Label>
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
              </div>

              <div className="space-y-1.5">
                <Label>Paper color</Label>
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
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border/70 px-6 py-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Creating…
                </>
              ) : (
                'Create page'
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
