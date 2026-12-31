'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ImageUp, Loader2, Trash2, X } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import type { Topic } from '@/features/topics/types';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  createNotebook,
  createNotebookWithCover,
  deleteNotebookCover,
  updateNotebook,
  uploadNotebookCover,
} from '../api';
import {
  COVER_COLOR_META,
  COVER_GRADIENT_META,
  COVER_ICON_META,
  COVER_PATTERN_META,
} from '../constants';
import {
  type NotebookFormValues,
  notebookFormSchema,
  validateCoverFile,
  validateCoverFileMagicBytes,
} from '../schemas';
import type { Notebook } from '../types';
import { NotebookCover } from './notebook-cover';

interface NotebookDrawerProps {
  open: boolean;
  notebook: Notebook | null;
  topics: Topic[];
  defaultTopicId?: string | null;
  onClose: () => void;
  onSaved: (notebook: Notebook, mode: 'create' | 'edit') => void;
}

function defaultValuesFor(
  notebook: Notebook | null,
  defaultTopicId?: string | null,
): NotebookFormValues {
  if (!notebook) {
    return {
      title: '',
      subtitle: '',
      description: '',
      topicId: defaultTopicId ?? '',
      coverType: 'gradient',
      coverColor: 'sage',
      coverGradient: 'forest',
      coverPattern: 'dots',
      coverIcon: 'book',
      defaultHeader: { enabled: false, text: '', align: 'left' },
      defaultFooter: { enabled: false, text: '', align: 'center' },
    };
  }
  return {
    title: notebook.title,
    subtitle: notebook.subtitle,
    description: notebook.description,
    topicId: notebook.topicId ?? '',
    coverType: notebook.coverType,
    coverColor: notebook.coverColor,
    coverGradient: notebook.coverGradient,
    coverPattern: notebook.coverPattern,
    coverIcon: notebook.coverIcon,
    defaultHeader: notebook.defaultHeader ?? { enabled: false, text: '', align: 'left' },
    defaultFooter: notebook.defaultFooter ?? { enabled: false, text: '', align: 'center' },
  };
}

export function NotebookDrawer(props: NotebookDrawerProps) {
  if (!props.open) return null;
  return (
    <NotebookDrawerContent
      key={props.notebook?.id ?? `new-${props.defaultTopicId ?? 'ind'}`}
      {...props}
    />
  );
}

function NotebookDrawerContent({
  notebook,
  topics,
  defaultTopicId,
  onClose,
  onSaved,
}: NotebookDrawerProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [coverImageUrl, setCoverImageUrl] = React.useState<string | null>(
    notebook?.coverImageUrl ?? null,
  );
  const [pendingFile, setPendingFile] = React.useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = React.useState<string | null>(null);
  const [coverBusy, setCoverBusy] = React.useState(false);
  const [pendingEditValues, setPendingEditValues] = React.useState<NotebookFormValues | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<NotebookFormValues>({
    resolver: zodResolver(notebookFormSchema),
    defaultValues: defaultValuesFor(notebook, defaultTopicId),
  });

  const watched = useWatch({ control });
  const isEdit = Boolean(notebook);

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting && !pendingEditValues) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isSubmitting, pendingEditValues, onClose]);

  React.useEffect(() => {
    return () => {
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    };
  }, [pendingPreviewUrl]);

  const executeSave = async (values: NotebookFormValues) => {
    setServerError(null);
    try {
      let saved: Notebook;
      if (notebook) {
        saved = await updateNotebook(notebook.id, values, Boolean(coverImageUrl));
      } else if (pendingFile) {
        saved = await createNotebookWithCover(values, pendingFile);
      } else {
        saved = await createNotebook(values);
      }
      onSaved(saved, notebook ? 'edit' : 'create');
      onClose();
    } catch (error) {
      setServerError(error instanceof ApiClientError ? error.message : 'Could not save notebook.');
    } finally {
      setPendingEditValues(null);
    }
  };

  const onFormSubmit = async (values: NotebookFormValues) => {
    if (isEdit) {
      // Prompt 7 rule: confirm before applying edits to notebook metadata.
      setPendingEditValues(values);
      return;
    }
    await executeSave(values);
  };

  const handleCoverFilePicked = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setServerError(null);
    const invalid = validateCoverFile(file);
    if (invalid) {
      setServerError(invalid);
      return;
    }

    const magicError = await validateCoverFileMagicBytes(file);
    if (magicError) {
      setServerError(magicError);
      return;
    }

    if (notebook) {
      setCoverBusy(true);
      try {
        const updated = await uploadNotebookCover(notebook.id, file);
        setCoverImageUrl(updated.coverImageUrl);
        setValue('coverType', 'image');
        onSaved(updated, 'edit');
      } catch (error) {
        setServerError(
          error instanceof ApiClientError ? error.message : 'Failed to upload cover image.',
        );
      } finally {
        setCoverBusy(false);
      }
      return;
    }

    // For brand-new notebooks, preview locally and upload right after creation.
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    setPendingFile(file);
    setPendingPreviewUrl(URL.createObjectURL(file));
    setValue('coverType', 'image');
  };

  const handleRemoveCoverImage = async () => {
    if (notebook && coverImageUrl) {
      setCoverBusy(true);
      setServerError(null);
      try {
        const updated = await deleteNotebookCover(notebook.id);
        setCoverImageUrl(null);
        setValue('coverType', updated.coverType);
        onSaved(updated, 'edit');
      } catch (error) {
        setServerError(error instanceof ApiClientError ? error.message : 'Failed to remove cover.');
      } finally {
        setCoverBusy(false);
      }
      return;
    }
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    setPendingPreviewUrl(null);
    setPendingFile(null);
    setValue('coverType', 'gradient');
  };

  const displayImageUrl = pendingPreviewUrl ?? coverImageUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-background/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notebook-drawer-title"
    >
      <button
        type="button"
        aria-label="Close notebook drawer"
        className="fixed inset-0"
        onClick={() => {
          if (!isSubmitting && !coverBusy) onClose();
        }}
      />

      <div className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border/70 px-6 py-4">
          <h2 id="notebook-drawer-title" className="font-serif text-2xl font-medium tracking-tight">
            {isEdit ? 'Edit Notebook' : 'Create Notebook'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close drawer"
            disabled={isSubmitting || coverBusy}
            onClick={onClose}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <form
          onSubmit={handleSubmit(onFormSubmit)}
          className="flex flex-1 flex-col overflow-hidden"
          noValidate
        >
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {serverError ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {serverError}
              </div>
            ) : null}

            {/* Live cover preview */}
            <div className="mx-auto max-w-[260px]">
              <NotebookCover
                title={watched.title || 'Untitled Notebook'}
                subtitle={watched.subtitle}
                coverType={watched.coverType ?? 'gradient'}
                coverColor={watched.coverColor ?? 'sage'}
                coverGradient={watched.coverGradient ?? 'forest'}
                coverPattern={watched.coverPattern ?? 'dots'}
                coverIcon={watched.coverIcon ?? 'book'}
                coverImageUrl={displayImageUrl}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="nb-title">Title</Label>
              <Input
                id="nb-title"
                placeholder="e.g., Operating Systems Notes"
                aria-invalid={Boolean(errors.title)}
                disabled={isSubmitting}
                {...register('title')}
              />
              {errors.title ? (
                <p className="text-xs text-destructive" role="alert">
                  {errors.title.message}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="nb-subtitle">Subtitle (optional)</Label>
                <Input
                  id="nb-subtitle"
                  placeholder="Semester 5 · CS"
                  disabled={isSubmitting}
                  {...register('subtitle')}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="nb-topic">Topic</Label>
                <Select
                  id="nb-topic"
                  value={watched.topicId ?? ''}
                  onValueChange={(val) => setValue('topicId', val, { shouldDirty: true })}
                  disabled={isSubmitting}
                  ariaLabel="Topic"
                  options={[
                    { value: '', label: 'Independent (no topic)' },
                    ...(notebook?.topicId && !topics.some((t) => t.id === notebook.topicId)
                      ? [
                          {
                            value: notebook.topicId,
                            label: `${notebook.topicTitle ?? 'Current topic'} (Archived)`,
                          },
                        ]
                      : []),
                    ...topics.map((topic) => ({ value: topic.id, label: topic.title })),
                  ]}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="nb-description">Description (optional)</Label>
              <textarea
                id="nb-description"
                rows={2}
                placeholder="What belongs in this notebook?"
                disabled={isSubmitting}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
                {...register('description')}
              />
            </div>

            {/* Cover customization */}
            <div className="space-y-4 rounded-xl border border-border/70 bg-background/50 p-4">
              <div className="flex items-center justify-between gap-2">
                <Label>Cover Style</Label>
                <div className="flex gap-1">
                  {(['gradient', 'color', 'pattern'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setValue('coverType', type)}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors',
                        watched.coverType === type
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              {watched.coverType === 'gradient' ? (
                <div className="grid grid-cols-3 gap-2">
                  {COVER_GRADIENT_META.map((g) => (
                    <button
                      key={g.value}
                      type="button"
                      onClick={() => setValue('coverGradient', g.value)}
                      className={cn(
                        'rounded-md border p-2 text-xs font-medium transition-colors',
                        watched.coverGradient === g.value
                          ? 'border-primary ring-2 ring-primary/30'
                          : 'border-border',
                      )}
                      style={{ background: g.css, color: g.lightText ? '#fff' : '#111' }}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-2">
                  {COVER_COLOR_META.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      title={c.label}
                      aria-label={c.label}
                      onClick={() => setValue('coverColor', c.value)}
                      className={cn(
                        'h-8 rounded-md border transition-transform',
                        watched.coverColor === c.value
                          ? 'scale-105 border-primary ring-2 ring-primary/40'
                          : 'border-black/15',
                      )}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="nb-pattern" className="text-xs">
                    Pattern
                  </Label>
                  <Select
                    id="nb-pattern"
                    value={watched.coverPattern ?? COVER_PATTERN_META[0]?.value ?? 'none'}
                    onValueChange={(val) =>
                      setValue('coverPattern', val as NonNullable<typeof watched.coverPattern>, {
                        shouldDirty: true,
                      })
                    }
                    options={COVER_PATTERN_META.map((p) => ({ value: p.value, label: p.label }))}
                    ariaLabel="Pattern"
                    className="h-9 px-2.5 text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="nb-icon" className="text-xs">
                    Icon
                  </Label>
                  <Select
                    id="nb-icon"
                    value={watched.coverIcon ?? COVER_ICON_META[0]?.value ?? 'book'}
                    onValueChange={(val) =>
                      setValue('coverIcon', val as NonNullable<typeof watched.coverIcon>, {
                        shouldDirty: true,
                      })
                    }
                    options={COVER_ICON_META.map((ic) => ({ value: ic.value, label: ic.label }))}
                    ariaLabel="Icon"
                    className="h-9 px-2.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-border/70 pt-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleCoverFilePicked}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={coverBusy || isSubmitting}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {coverBusy ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImageUp className="size-4" aria-hidden="true" />
                  )}
                  {displayImageUrl ? 'Replace cover image' : 'Upload cover image'}
                </Button>
                {displayImageUrl ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={coverBusy || isSubmitting}
                    onClick={handleRemoveCoverImage}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    Remove image
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-border/70 bg-background/50 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Default Page Header &amp; Footer
              </p>

              <div className="space-y-1.5">
                <label className="flex cursor-pointer items-center justify-between text-xs font-medium">
                  <span>Show default header on pages</span>
                  <input
                    type="checkbox"
                    checked={Boolean(watched.defaultHeader?.enabled)}
                    onChange={(e) =>
                      setValue('defaultHeader', {
                        enabled: e.target.checked,
                        text: watched.defaultHeader?.text ?? '',
                        align: watched.defaultHeader?.align ?? 'left',
                      })
                    }
                    className="size-4 accent-primary"
                  />
                </label>
                {watched.defaultHeader?.enabled ? (
                  <div className="flex items-center gap-2">
                    <Input
                      value={watched.defaultHeader.text}
                      onChange={(e) =>
                        setValue('defaultHeader', {
                          enabled: true,
                          text: e.target.value,
                          align: watched.defaultHeader?.align ?? 'left',
                        })
                      }
                      maxLength={120}
                      placeholder="Notebook header text..."
                      className="h-8 flex-1 text-xs"
                    />
                    <Select
                      ariaLabel="Default header alignment"
                      value={watched.defaultHeader.align ?? 'left'}
                      onValueChange={(v) =>
                        setValue('defaultHeader', {
                          enabled: true,
                          text: watched.defaultHeader?.text ?? '',
                          align: v as 'left' | 'center' | 'right',
                        })
                      }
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
                <label className="flex cursor-pointer items-center justify-between text-xs font-medium">
                  <span>Show default footer on pages</span>
                  <input
                    type="checkbox"
                    checked={Boolean(watched.defaultFooter?.enabled)}
                    onChange={(e) =>
                      setValue('defaultFooter', {
                        enabled: e.target.checked,
                        text: watched.defaultFooter?.text ?? '',
                        align: watched.defaultFooter?.align ?? 'center',
                      })
                    }
                    className="size-4 accent-primary"
                  />
                </label>
                {watched.defaultFooter?.enabled ? (
                  <div className="flex items-center gap-2">
                    <Input
                      value={watched.defaultFooter.text}
                      onChange={(e) =>
                        setValue('defaultFooter', {
                          enabled: true,
                          text: e.target.value,
                          align: watched.defaultFooter?.align ?? 'center',
                        })
                      }
                      maxLength={120}
                      placeholder="Notebook footer text..."
                      className="h-8 flex-1 text-xs"
                    />
                    <Select
                      ariaLabel="Default footer alignment"
                      value={watched.defaultFooter.align ?? 'center'}
                      onValueChange={(v) =>
                        setValue('defaultFooter', {
                          enabled: true,
                          text: watched.defaultFooter?.text ?? '',
                          align: v as 'left' | 'center' | 'right',
                        })
                      }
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
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting || coverBusy}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || coverBusy}>
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Saving…
                </>
              ) : isEdit ? (
                'Save changes'
              ) : (
                'Create notebook'
              )}
            </Button>
          </div>
        </form>
      </div>

      <ConfirmDialog
        open={pendingEditValues !== null}
        title="Save notebook changes?"
        description="Apply the updated metadata, topic association, and cover settings to this notebook."
        confirmLabel="Save changes"
        busy={isSubmitting}
        onConfirm={() => {
          if (pendingEditValues) void executeSave(pendingEditValues);
        }}
        onCancel={() => setPendingEditValues(null)}
      />
    </div>
  );
}
