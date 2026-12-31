'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Plus, X } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { createTopic, updateTopic } from '../api';
import {
  normalizeTagInput,
  toDateInputValue,
  TOPIC_COLOR_OPTIONS,
  TOPIC_ICON_OPTIONS,
  TOPIC_STATUS_OPTIONS,
} from '../constants';
import { type TopicFormValues, topicFormSchema } from '../schemas';
import type { Topic } from '../types';
import { TopicIcon } from './topic-icon';

interface TopicDrawerProps {
  open: boolean;
  topic: Topic | null;
  onClose: () => void;
  onSaved: (topic: Topic, mode: 'create' | 'edit') => void;
}

function getDefaultValues(topic: Topic | null): TopicFormValues {
  if (!topic) {
    return {
      title: '',
      description: '',
      status: 'not_started',
      startDate: new Date().toISOString().slice(0, 10),
      targetDate: '',
      tags: [],
      icon: 'folder',
      color: 'sage',
    };
  }
  return {
    title: topic.title,
    description: topic.description,
    status: topic.status,
    startDate: toDateInputValue(topic.startDate),
    targetDate: toDateInputValue(topic.targetDate),
    tags: [...topic.tags],
    icon: topic.icon,
    color: topic.color,
  };
}

export function TopicDrawer({ open, topic, onClose, onSaved }: TopicDrawerProps) {
  if (!open) return null;

  return (
    <TopicDrawerContent
      key={topic?.id ?? 'new'}
      topic={topic}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function TopicDrawerContent({
  topic,
  onClose,
  onSaved,
}: {
  topic: Topic | null;
  onClose: () => void;
  onSaved: (topic: Topic, mode: 'create' | 'edit') => void;
}) {
  const [tagDraft, setTagDraft] = React.useState('');
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<TopicFormValues>({
    resolver: zodResolver(topicFormSchema),
    defaultValues: getDefaultValues(topic),
  });

  const tags = useWatch({ control, name: 'tags' }) ?? [];
  const selectedIcon = useWatch({ control, name: 'icon' }) ?? 'folder';
  const watchedStatus = useWatch({ control, name: 'status' }) ?? 'not_started';
  const selectedColor = useWatch({ control, name: 'color' }) ?? 'sage';
  const descriptionValue = useWatch({ control, name: 'description' }) ?? '';

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isSubmitting, onClose]);

  const isEdit = Boolean(topic);

  const addTag = () => {
    const cleaned = normalizeTagInput(tagDraft);
    if (!cleaned) return;
    if (tags.includes(cleaned) || tags.length >= 12) {
      setTagDraft('');
      return;
    }
    setValue('tags', [...tags, cleaned], { shouldValidate: true });
    setTagDraft('');
  };

  const removeTag = (tagToRemove: string) => {
    setValue(
      'tags',
      tags.filter((t) => t !== tagToRemove),
      { shouldValidate: true },
    );
  };

  const onSubmit = async (values: TopicFormValues) => {
    setServerError(null);
    try {
      const saved = topic ? await updateTopic(topic.id, values) : await createTopic(values);
      onSaved(saved, topic ? 'edit' : 'create');
      onClose();
    } catch (error) {
      setServerError(error instanceof ApiClientError ? error.message : 'Could not save topic.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-background/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="topic-drawer-title"
    >
      <button
        type="button"
        aria-label="Close topic drawer"
        className="fixed inset-0"
        onClick={() => {
          if (!isSubmitting) onClose();
        }}
      />

      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-card shadow-2xl">
        <div className="flex items-center justify-between border-b border-border/70 px-6 py-4">
          <h2 id="topic-drawer-title" className="font-serif text-2xl font-medium tracking-tight">
            {isEdit ? 'Edit Topic' : 'Create Topic'}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close drawer"
            disabled={isSubmitting}
            onClick={onClose}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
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

            <div className="space-y-1.5">
              <Label htmlFor="topic-title">Title</Label>
              <Input
                id="topic-title"
                placeholder="e.g., System Design Fundamentals"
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

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="topic-description">Description</Label>
                <span className="text-xs text-muted-foreground">
                  {descriptionValue.length}/1000
                </span>
              </div>
              <textarea
                id="topic-description"
                rows={3}
                placeholder="What will you study or collect under this topic?"
                disabled={isSubmitting}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
                {...register('description')}
              />
              {errors.description ? (
                <p className="text-xs text-destructive" role="alert">
                  {errors.description.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="topic-status">Status</Label>
              <Select
                id="topic-status"
                value={watchedStatus}
                onValueChange={(val) =>
                  setValue('status', val as TopicFormValues['status'], { shouldDirty: true })
                }
                disabled={isSubmitting}
                ariaLabel="Status"
                options={TOPIC_STATUS_OPTIONS.map((opt) => ({
                  value: opt.value,
                  label: opt.label,
                }))}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="topic-startDate">Start date</Label>
                <Input
                  id="topic-startDate"
                  type="date"
                  aria-invalid={Boolean(errors.startDate)}
                  disabled={isSubmitting}
                  {...register('startDate')}
                />
                {errors.startDate ? (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.startDate.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="topic-targetDate">Target date (optional)</Label>
                <Input
                  id="topic-targetDate"
                  type="date"
                  aria-invalid={Boolean(errors.targetDate)}
                  disabled={isSubmitting}
                  {...register('targetDate')}
                />
                {errors.targetDate ? (
                  <p className="text-xs text-destructive" role="alert">
                    {errors.targetDate.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="topic-tag-input">Tags ({tags.length}/12)</Label>
              <div className="flex gap-2">
                <Input
                  id="topic-tag-input"
                  value={tagDraft}
                  placeholder="Add a tag and press Enter"
                  disabled={isSubmitting || tags.length >= 12}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Add tag"
                  disabled={isSubmitting || !tagDraft.trim() || tags.length >= 12}
                  onClick={addTag}
                >
                  <Plus className="size-4" aria-hidden="true" />
                </Button>
              </div>
              {tags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs"
                    >
                      {tag}
                      <button
                        type="button"
                        aria-label={`Remove tag ${tag}`}
                        onClick={() => removeTag(tag)}
                        className="rounded-full text-muted-foreground hover:text-foreground"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
              {errors.tags ? (
                <p className="text-xs text-destructive" role="alert">
                  {errors.tags.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label>Icon</Label>
              <div className="grid grid-cols-5 gap-2">
                {TOPIC_ICON_OPTIONS.map((opt) => {
                  const active = selectedIcon === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      title={opt.label}
                      aria-label={opt.label}
                      aria-pressed={active}
                      onClick={() => setValue('icon', opt.value, { shouldDirty: true })}
                      className={cn(
                        'flex h-10 items-center justify-center rounded-lg border transition-colors',
                        active
                          ? 'border-primary bg-accent text-accent-foreground'
                          : 'border-border bg-background/60 text-muted-foreground hover:border-primary/40 hover:text-foreground',
                      )}
                    >
                      <TopicIcon icon={opt.value} className="size-4" />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Color</Label>
              <div className="grid grid-cols-4 gap-2">
                {TOPIC_COLOR_OPTIONS.map((opt) => {
                  const active = selectedColor === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setValue('color', opt.value, { shouldDirty: true })}
                      className={cn(
                        'flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors',
                        active
                          ? 'border-primary bg-accent/60'
                          : 'border-border bg-background/60 hover:border-primary/40',
                      )}
                    >
                      <span
                        className="size-3.5 shrink-0 rounded-full"
                        style={{ backgroundColor: opt.swatch }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border/70 px-6 py-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Saving…
                </>
              ) : isEdit ? (
                'Save changes'
              ) : (
                'Create topic'
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
