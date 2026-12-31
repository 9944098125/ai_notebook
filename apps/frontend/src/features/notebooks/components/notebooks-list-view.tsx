'use client';

import * as React from 'react';
import { ArrowUpDown, BookOpen, LayoutGrid, List, Plus, Search, Star, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { listTopics } from '@/features/topics/api';
import type { Topic } from '@/features/topics/types';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { ApiClientError } from '@/lib/api-client';
import { WORKSPACE_DATA_CHANGED_EVENT } from '@/lib/workspace-events';
import { deleteNotebook, listNotebooks, reorderNotebooks, setNotebookFavorite } from '../api';
import { NOTEBOOK_SORT_CHOICES } from '../constants';
import type { Notebook, NotebookSortOption, PaginatedNotebooksResponse } from '../types';
import { NotebookCard } from './notebook-card';
import { NotebookDrawer } from './notebook-drawer';

interface NotebooksListViewProps {
  mode: 'all' | 'independent' | 'favorites';
}

const MODE_COPY = {
  all: {
    title: 'All Notebooks',
    description: 'Browse topic-linked and independent notebooks across your workspace.',
    emptyTitle: 'No notebooks yet',
    emptyDescription:
      'Create your first notebook to organize future notes, pages, and study materials.',
  },
  independent: {
    title: 'Independent Notebooks',
    description: 'Standalone notebooks not attached to any topic.',
    emptyTitle: 'No independent notebooks yet',
    emptyDescription: 'Create a standalone notebook for quick drafts or uncategorized ideas.',
  },
  favorites: {
    title: 'Favorites',
    description: 'Your pinned favorite notebooks for quick access.',
    emptyTitle: 'No favorite notebooks yet',
    emptyDescription: 'Star any notebook to keep it pinned here for instant access.',
  },
} as const;

export function NotebooksListView({ mode }: NotebooksListViewProps) {
  const { preferences } = useWorkspace();
  const regional = preferences?.regional ?? {
    timezone: 'UTC',
    language: 'en' as const,
    dateFormat: 'DD MMM YYYY' as const,
    timeFormat: '12h' as const,
  };

  const [viewMode, setViewMode] = React.useState<'grid' | 'list'>('grid');
  const [searchInput, setSearchInput] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');
  const [topicFilter, setTopicFilter] = React.useState('');
  const [favoritesOnly, setFavoritesOnly] = React.useState(mode === 'favorites');
  const [includeArchived, setIncludeArchived] = React.useState(false);
  const [sort, setSort] = React.useState<NotebookSortOption>('updated_desc');
  const [page, setPage] = React.useState(1);

  const [topics, setTopics] = React.useState<Topic[]>([]);
  const [data, setData] = React.useState<PaginatedNotebooksResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editingNotebook, setEditingNotebook] = React.useState<Notebook | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Notebook | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [isReordering, setIsReordering] = React.useState(false);
  const [savingOrder, setSavingOrder] = React.useState(false);
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);

  React.useEffect(() => {
    const onWorkspaceChanged = () => setReloadTick((prev) => prev + 1);
    window.addEventListener(WORKSPACE_DATA_CHANGED_EVENT, onWorkspaceChanged);
    return () => window.removeEventListener(WORKSPACE_DATA_CHANGED_EVENT, onWorkspaceChanged);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    listTopics({ isArchived: false, sort: 'title_asc', page: 1, limit: 50 })
      .then((res) => {
        if (!cancelled) setTopics(res.items);
      })
      .catch(() => {
        // Non-fatal: topic dropdown stays minimal.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  React.useEffect(() => {
    let cancelled = false;
    listNotebooks({
      independent: mode === 'independent' ? true : undefined,
      topicId: mode === 'all' && topicFilter ? topicFilter : undefined,
      isFavorite: mode === 'favorites' || favoritesOnly ? true : undefined,
      includeArchivedTopics: mode === 'all' ? includeArchived : undefined,
      search: debouncedSearch || undefined,
      sort,
      page,
      limit: 12,
    })
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : 'Failed to load notebooks.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, topicFilter, favoritesOnly, includeArchived, debouncedSearch, sort, page, reloadTick]);

  const refresh = () => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  };

  const handleToggleFavorite = async (notebook: Notebook) => {
    if (!data) return;
    const nextFav = !notebook.isFavorite;
    const previousItems = data.items;

    // Optimistic UI update with rollback on failure.
    setData({
      ...data,
      items:
        mode === 'favorites' && !nextFav
          ? data.items.filter((item) => item.id !== notebook.id)
          : data.items.map((item) =>
              item.id === notebook.id ? { ...item, isFavorite: nextFav } : item,
            ),
    });

    setBusyId(notebook.id);
    try {
      await setNotebookFavorite(notebook.id, nextFav);
    } catch (err) {
      setData({ ...data, items: previousItems });
      setFeedback({
        ok: false,
        text: err instanceof ApiClientError ? err.message : 'Could not update favorite status.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await deleteNotebook(deleteTarget.id);
      setFeedback({ ok: true, text: `"${deleteTarget.title}" permanently deleted.` });
      setDeleteTarget(null);
      refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiClientError ? err.message : 'Could not delete notebook.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleReorder = () => {
    setFeedback(null);
    if (isReordering) {
      setIsReordering(false);
      setDragIndex(null);
      return;
    }
    setIsReordering(true);
    if (sort !== 'custom') {
      setSort('custom');
      setPage(1);
      setLoading(true);
    }
  };

  const handleMoveNotebook = async (fromIndex: number, toIndex: number) => {
    if (!data || fromIndex === toIndex || toIndex < 0 || toIndex >= data.items.length) return;
    const previousItems = data.items;
    const nextItems = [...previousItems];
    const [moved] = nextItems.splice(fromIndex, 1);
    if (!moved) return;
    nextItems.splice(toIndex, 0, moved);

    // Optimistic reorder with rollback if persistence fails.
    setData({ ...data, items: nextItems });
    setSavingOrder(true);
    setFeedback(null);
    try {
      await reorderNotebooks(nextItems.map((item) => item.id));
      setFeedback({ ok: true, text: 'Notebook order saved.' });
    } catch (err) {
      setData({ ...data, items: previousItems });
      setFeedback({
        ok: false,
        text: err instanceof ApiClientError ? err.message : 'Could not save notebook order.',
      });
    } finally {
      setSavingOrder(false);
    }
  };

  const copy = MODE_COPY[mode];
  const items = data?.items ?? [];
  const meta = data?.meta;
  const hasFilters =
    Boolean(debouncedSearch) ||
    Boolean(topicFilter) ||
    (mode !== 'favorites' && favoritesOnly) ||
    includeArchived;
  const canReorder =
    isReordering && items.length > 1 && !hasFilters && (meta?.totalPages ?? 1) <= 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border/70 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight">{copy.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{copy.description}</p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setEditingNotebook(null);
            setDrawerOpen(true);
          }}
        >
          <Plus className="size-4" aria-hidden="true" />
          Create Notebook
        </Button>
      </div>

      {feedback ? (
        <div
          role={feedback.ok ? 'status' : 'alert'}
          className={
            feedback.ok
              ? 'flex items-center justify-between rounded-lg border border-primary/30 bg-accent/50 px-4 py-2.5 text-sm'
              : 'flex items-center justify-between rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setFeedback(null)}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Controls */}
      <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card/80 p-4 backdrop-blur-xs">
        <div className="grid gap-3 md:grid-cols-[1fr_200px_190px_auto]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={searchInput}
              placeholder="Search notebooks…"
              aria-label="Search notebooks"
              className="pl-9"
              onChange={(e) => {
                setSearchInput(e.target.value);
                setLoading(true);
              }}
            />
          </div>

          {mode === 'all' ? (
            <Select
              value={topicFilter}
              ariaLabel="Filter by topic"
              onValueChange={(val) => {
                setTopicFilter(val);
                setPage(1);
                setLoading(true);
              }}
              options={[
                { value: '', label: 'All topics' },
                ...topics.map((t) => ({ value: t.id, label: t.title })),
              ]}
            />
          ) : (
            <div />
          )}

          <Select
            value={sort}
            ariaLabel="Sort notebooks"
            onValueChange={(val) => {
              setSort(val as NotebookSortOption);
              setPage(1);
              setLoading(true);
            }}
            options={NOTEBOOK_SORT_CHOICES.map((opt) => ({
              value: opt.value,
              label: opt.label,
            }))}
          />

          <div className="flex items-center gap-1 rounded-md border border-border p-1">
            <Button
              type="button"
              size="icon"
              variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
              className="size-8"
            >
              <LayoutGrid className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant={viewMode === 'list' ? 'secondary' : 'ghost'}
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className="size-8"
            >
              <List className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {mode !== 'favorites' ? (
            <Button
              type="button"
              size="sm"
              variant={favoritesOnly ? 'default' : 'outline'}
              onClick={() => {
                setFavoritesOnly((prev) => !prev);
                setPage(1);
                setLoading(true);
              }}
            >
              <Star className="size-3.5" aria-hidden="true" />
              Favorites only
            </Button>
          ) : null}
          {mode === 'all' ? (
            <Button
              type="button"
              size="sm"
              variant={includeArchived ? 'secondary' : 'ghost'}
              onClick={() => {
                setIncludeArchived((prev) => !prev);
                setPage(1);
                setLoading(true);
              }}
            >
              {includeArchived ? 'Including archived topics' : 'Include archived topics'}
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant={isReordering ? 'default' : 'outline'}
            aria-pressed={isReordering}
            onClick={handleToggleReorder}
            className="ml-auto"
          >
            <ArrowUpDown className="size-3.5" aria-hidden="true" />
            {isReordering ? 'Done reordering' : 'Reorder'}
          </Button>
        </div>

        {isReordering ? (
          <p className="text-xs text-muted-foreground" role="status">
            {hasFilters || (meta?.totalPages ?? 1) > 1
              ? 'Clear search/filters so reordering applies cleanly to your full custom order.'
              : savingOrder
                ? 'Saving custom order…'
                : 'Drag notebooks or use the Move up / Move down buttons (or Arrow keys on the handle) to reorder. Changes save automatically.'}
          </p>
        ) : null}
      </div>

      {/* Content */}
      {loading ? (
        <div
          className={
            viewMode === 'grid' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'flex flex-col gap-3'
          }
          role="status"
          aria-label="Loading notebooks"
        >
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className={
                viewMode === 'grid'
                  ? 'h-72 animate-pulse rounded-xl bg-muted/60'
                  : 'h-20 animate-pulse rounded-xl bg-muted/60'
              }
            />
          ))}
        </div>
      ) : error ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 p-8">
            <p className="text-sm text-destructive">{error}</p>
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
              {mode === 'favorites' ? (
                <Star className="size-6" aria-hidden="true" />
              ) : (
                <BookOpen className="size-6" aria-hidden="true" />
              )}
            </div>
            <h2 className="font-serif text-xl font-medium">
              {hasFilters ? 'No matching notebooks' : copy.emptyTitle}
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              {hasFilters
                ? 'Try adjusting your search or filter selections.'
                : copy.emptyDescription}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div
            className={
              viewMode === 'grid'
                ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'
                : 'flex flex-col gap-3'
            }
          >
            {items.map((nb, index) => (
              <NotebookCard
                key={nb.id}
                notebook={nb}
                viewMode={viewMode}
                regional={regional}
                busy={busyId === nb.id || savingOrder}
                reorderable={canReorder}
                canMoveUp={index > 0}
                canMoveDown={index < items.length - 1}
                isDragging={dragIndex === index}
                onMoveUp={() => void handleMoveNotebook(index, index - 1)}
                onMoveDown={() => void handleMoveNotebook(index, index + 1)}
                onDragStart={() => setDragIndex(index)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== index) {
                    void handleMoveNotebook(dragIndex, index);
                  }
                  setDragIndex(null);
                }}
                onDragEnd={() => setDragIndex(null)}
                onEdit={(item) => {
                  setEditingNotebook(item);
                  setDrawerOpen(true);
                }}
                onToggleFavorite={handleToggleFavorite}
                onDelete={(item) => setDeleteTarget(item)}
              />
            ))}
          </div>

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-border/70 pt-4 text-sm">
              <span className="text-muted-foreground">
                Page {meta.page} of {meta.totalPages} ({meta.totalItems} notebooks)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!meta.hasPreviousPage}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    setLoading(true);
                  }}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!meta.hasNextPage}
                  onClick={() => {
                    setPage((p) => p + 1);
                    setLoading(true);
                  }}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <NotebookDrawer
        open={drawerOpen}
        notebook={editingNotebook}
        topics={topics}
        defaultTopicId={mode === 'independent' ? '' : undefined}
        onClose={() => setDrawerOpen(false)}
        onSaved={(saved, saveMode) => {
          setFeedback({
            ok: true,
            text: saveMode === 'create' ? `"${saved.title}" created.` : `"${saved.title}" updated.`,
          });
          refresh();
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Permanently delete notebook?"
        description={
          deleteTarget
            ? `This permanently deletes "${deleteTarget.title}", its cover image, and all future pages/content. This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete permanently"
        destructive
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
