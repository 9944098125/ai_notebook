import Link from 'next/link';
import { ArrowDown, ArrowUp, GripVertical, Pencil, Star, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatWithPreferences } from '@/features/settings/constants';
import type { UserPreferences } from '@/features/settings/types';
import { cn } from '@/lib/utils';
import type { Notebook } from '../types';
import { NotebookCover } from './notebook-cover';

interface NotebookCardProps {
  notebook: Notebook;
  viewMode: 'grid' | 'list';
  regional: UserPreferences['regional'];
  busy?: boolean;
  reorderable?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  isDragging?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onDragStart?: () => void;
  onDragOver?: (event: React.DragEvent) => void;
  onDrop?: () => void;
  onDragEnd?: () => void;
  onEdit: (notebook: Notebook) => void;
  onToggleFavorite: (notebook: Notebook) => void;
  onDelete: (notebook: Notebook) => void;
}

export function NotebookCard({
  notebook,
  viewMode,
  regional,
  busy = false,
  reorderable = false,
  canMoveUp = false,
  canMoveDown = false,
  isDragging = false,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onEdit,
  onToggleFavorite,
  onDelete,
}: NotebookCardProps) {
  const activityLabel = notebook.lastOpenedAt
    ? `Opened ${formatWithPreferences(notebook.lastOpenedAt, regional)}`
    : `Updated ${formatWithPreferences(notebook.updatedAt, regional)}`;

  const handleReorderKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowUp' && canMoveUp) {
      event.preventDefault();
      onMoveUp?.();
    } else if (event.key === 'ArrowDown' && canMoveDown) {
      event.preventDefault();
      onMoveDown?.();
    }
  };

  if (viewMode === 'list') {
    return (
      <Card
        draggable={reorderable && !busy}
        onDragStart={reorderable ? onDragStart : undefined}
        onDragOver={reorderable ? onDragOver : undefined}
        onDrop={reorderable ? onDrop : undefined}
        onDragEnd={reorderable ? onDragEnd : undefined}
        className={cn(
          'transition-colors hover:border-primary/35',
          reorderable && 'cursor-grab active:cursor-grabbing',
          isDragging && 'border-dashed border-primary opacity-60 ring-2 ring-primary/30',
        )}
      >
        <CardContent className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            {reorderable ? (
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  aria-label={`Reorder ${notebook.title}. Use Arrow Up and Arrow Down keys to move.`}
                  disabled={busy}
                  onKeyDown={handleReorderKeyDown}
                  className="flex size-8 cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing"
                >
                  <GripVertical className="size-4" aria-hidden="true" />
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  aria-label={`Move ${notebook.title} up`}
                  disabled={busy || !canMoveUp}
                  onClick={onMoveUp}
                >
                  <ArrowUp className="size-3.5" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  aria-label={`Move ${notebook.title} down`}
                  disabled={busy || !canMoveDown}
                  onClick={onMoveDown}
                >
                  <ArrowDown className="size-3.5" aria-hidden="true" />
                </Button>
              </div>
            ) : null}
            <Link href={`/notebooks/${notebook.id}`}>
              <NotebookCover
                compact
                title={notebook.title}
                coverType={notebook.coverType}
                coverColor={notebook.coverColor}
                coverGradient={notebook.coverGradient}
                coverPattern={notebook.coverPattern}
                coverIcon={notebook.coverIcon}
                coverImageUrl={notebook.coverImageUrl}
              />
            </Link>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/notebooks/${notebook.id}`}
                  className="truncate font-serif text-base font-medium hover:text-primary"
                >
                  {notebook.title}
                </Link>
                {notebook.topicTitle ? (
                  <Badge variant="outline" className="text-[11px]">
                    {notebook.topicTitle}
                    {notebook.topicIsArchived ? ' (Archived)' : ''}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="text-[11px]">
                    Independent
                  </Badge>
                )}
              </div>
              {notebook.subtitle || notebook.description ? (
                <p className="truncate text-xs text-muted-foreground">
                  {notebook.subtitle || notebook.description}
                </p>
              ) : (
                <p className="truncate text-xs text-muted-foreground lg:hidden">{activityLabel}</p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <span className="mr-2 hidden text-[11px] text-muted-foreground lg:inline">
              {activityLabel}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={notebook.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              disabled={busy}
              onClick={() => onToggleFavorite(notebook)}
            >
              <Star
                className={cn(
                  'size-4',
                  notebook.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-muted-foreground',
                )}
                aria-hidden="true"
              />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Edit ${notebook.title}`}
              disabled={busy}
              onClick={() => onEdit(notebook)}
            >
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Delete ${notebook.title}`}
              disabled={busy}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => onDelete(notebook)}
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card
      draggable={reorderable && !busy}
      onDragStart={reorderable ? onDragStart : undefined}
      onDragOver={reorderable ? onDragOver : undefined}
      onDrop={reorderable ? onDrop : undefined}
      onDragEnd={reorderable ? onDragEnd : undefined}
      className={cn(
        'flex h-full flex-col overflow-hidden transition-colors hover:border-primary/35',
        reorderable && 'cursor-grab active:cursor-grabbing',
        isDragging && 'border-dashed border-primary opacity-60 ring-2 ring-primary/30',
      )}
    >
      <CardContent className="flex flex-1 flex-col gap-3.5 p-4">
        {reorderable ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/40 px-2 py-1">
            <button
              type="button"
              aria-label={`Reorder ${notebook.title}. Use Arrow Up and Arrow Down keys to move.`}
              disabled={busy}
              onKeyDown={handleReorderKeyDown}
              className="inline-flex cursor-grab items-center gap-1.5 rounded px-1 py-0.5 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring active:cursor-grabbing"
            >
              <GripVertical className="size-3.5" aria-hidden="true" />
              <span>Drag or Arrow keys</span>
            </button>
            <div className="flex items-center gap-0.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={`Move ${notebook.title} up`}
                disabled={busy || !canMoveUp}
                onClick={onMoveUp}
              >
                <ArrowUp className="size-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label={`Move ${notebook.title} down`}
                disabled={busy || !canMoveDown}
                onClick={onMoveDown}
              >
                <ArrowDown className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null}
        <div className="relative">
          <Link href={`/notebooks/${notebook.id}`} className="block">
            <NotebookCover
              title={notebook.title}
              subtitle={notebook.subtitle}
              coverType={notebook.coverType}
              coverColor={notebook.coverColor}
              coverGradient={notebook.coverGradient}
              coverPattern={notebook.coverPattern}
              coverIcon={notebook.coverIcon}
              coverImageUrl={notebook.coverImageUrl}
            />
          </Link>
          <button
            type="button"
            aria-label={notebook.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            disabled={busy}
            onClick={() => onToggleFavorite(notebook)}
            className="absolute right-2.5 top-2.5 z-20 flex size-8 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-xs transition-colors hover:bg-black/55"
          >
            <Star
              className={cn('size-4', notebook.isFavorite && 'fill-amber-300 text-amber-300')}
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {notebook.topicTitle ? (
              <Badge variant="outline" className="text-[11px]">
                {notebook.topicTitle}
                {notebook.topicIsArchived ? ' (Archived)' : ''}
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-[11px]">
                Independent
              </Badge>
            )}
          </div>
          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {notebook.description || 'No description added yet.'}
          </p>
          <p className="mt-auto pt-1 text-[11px] text-muted-foreground">{activityLabel}</p>
        </div>

        <div className="flex items-center gap-1 border-t border-border/70 pt-3">
          <Button asChild variant="outline" size="sm">
            <Link href={`/notebooks/${notebook.id}`}>Open</Link>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => onEdit(notebook)}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
            Edit
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            className="ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => onDelete(notebook)}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
