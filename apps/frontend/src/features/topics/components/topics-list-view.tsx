'use client';

import * as React from 'react';
import { FolderKanban, Loader2, Plus, Search, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { ApiClientError } from '@/lib/api-client';
import { WORKSPACE_DATA_CHANGED_EVENT } from '@/lib/workspace-events';
import { archiveTopic, deleteTopic, listTopics, restoreTopic } from '../api';
import { TOPIC_SORT_CHOICES, TOPIC_STATUS_OPTIONS } from '../constants';
import type { PaginatedTopicsResponse, Topic, TopicSortOption, TopicStatus } from '../types';
import { TopicCard } from './topic-card';
import { TopicDrawer } from './topic-drawer';

export function TopicsListView() {
  const { preferences } = useWorkspace();
  const regional = preferences?.regional ?? {
    timezone: 'UTC',
    language: 'en' as const,
    dateFormat: 'DD MMM YYYY' as const,
    timeFormat: '12h' as const,
  };

  const [searchInput, setSearchInput] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<TopicStatus | 'all'>('all');
  const [showArchived, setShowArchived] = React.useState(false);
  const [tagFilter, setTagFilter] = React.useState('');
  const [sort, setSort] = React.useState<TopicSortOption>('updated_desc');
  const [page, setPage] = React.useState(1);

  const [data, setData] = React.useState<PaginatedTopicsResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [editingTopic, setEditingTopic] = React.useState<Topic | null>(null);
  const [busyTopicId, setBusyTopicId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Topic | null>(null);

  React.useEffect(() => {
    const onWorkspaceChanged = () => setReloadTick((prev) => prev + 1);
    window.addEventListener(WORKSPACE_DATA_CHANGED_EVENT, onWorkspaceChanged);
    return () => window.removeEventListener(WORKSPACE_DATA_CHANGED_EVENT, onWorkspaceChanged);
  }, []);
  const [deleting, setDeleting] = React.useState(false);

  // Debounce search so rapid typing does not trigger redundant API requests.
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  React.useEffect(() => {
    let cancelled = false;
    listTopics({
      status: statusFilter,
      isArchived: showArchived,
      search: debouncedSearch,
      tags: tagFilter.trim() || undefined,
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
          setError(err instanceof ApiClientError ? err.message : 'Failed to load topics.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [statusFilter, showArchived, debouncedSearch, tagFilter, sort, page, reloadTick]);

  const refresh = () => {
    setLoading(true);
    setReloadTick((t) => t + 1);
  };

  const hasActiveFilters =
    Boolean(debouncedSearch) || statusFilter !== 'all' || showArchived || Boolean(tagFilter.trim());

  const clearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('all');
    setShowArchived(false);
    setTagFilter('');
    setPage(1);
    setLoading(true);
  };

  const handleArchiveToggle = async (topic: Topic) => {
    setFeedback(null);
    setBusyTopicId(topic.id);
    try {
      if (topic.isArchived) {
        await restoreTopic(topic.id);
        setFeedback({ ok: true, text: `"${topic.title}" restored to active topics.` });
      } else {
        await archiveTopic(topic.id);
        setFeedback({ ok: true, text: `"${topic.title}" archived.` });
      }
      refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiClientError ? err.message : 'Could not update archive status.',
      });
    } finally {
      setBusyTopicId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await deleteTopic(deleteTarget.id);
      setFeedback({ ok: true, text: `"${deleteTarget.title}" permanently deleted.` });
      setDeleteTarget(null);
      refresh();
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiClientError ? err.message : 'Could not delete topic.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const items = data?.items ?? [];
  const meta = data?.meta;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-border/70 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-tight">Topics</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Organize your subjects, goals, and study areas. Notebooks will attach to topics in a
            later phase.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setEditingTopic(null);
            setDrawerOpen(true);
          }}
        >
          <Plus className="size-4" aria-hidden="true" />
          Create Topic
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
        <div className="grid gap-3 md:grid-cols-[1fr_180px_190px]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={searchInput}
              placeholder="Search topics by title or description…"
              aria-label="Search topics"
              className="pl-9"
              onChange={(e) => {
                setSearchInput(e.target.value);
                setLoading(true);
              }}
            />
          </div>

          <Input
            value={tagFilter}
            placeholder="Filter by tag…"
            aria-label="Filter by tag"
            onChange={(e) => {
              setTagFilter(e.target.value);
              setPage(1);
              setLoading(true);
            }}
          />

          <Select
            value={sort}
            ariaLabel="Sort topics"
            onValueChange={(val) => {
              setSort(val as TopicSortOption);
              setPage(1);
              setLoading(true);
            }}
            options={TOPIC_SORT_CHOICES.map((opt) => ({
              value: opt.value,
              label: opt.label,
            }))}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Status filter"
          >
            <Button
              type="button"
              size="sm"
              variant={statusFilter === 'all' ? 'default' : 'outline'}
              onClick={() => {
                setStatusFilter('all');
                setPage(1);
                setLoading(true);
              }}
            >
              All statuses
            </Button>
            {TOPIC_STATUS_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                type="button"
                size="sm"
                variant={statusFilter === opt.value ? 'default' : 'outline'}
                onClick={() => {
                  setStatusFilter(opt.value);
                  setPage(1);
                  setLoading(true);
                }}
              >
                {opt.label}
              </Button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={showArchived ? 'secondary' : 'ghost'}
              onClick={() => {
                setShowArchived((prev) => !prev);
                setPage(1);
                setLoading(true);
              }}
            >
              {showArchived ? 'Showing archived' : 'View archived'}
            </Button>
            {hasActiveFilters ? (
              <Button type="button" size="sm" variant="ghost" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Content states */}
      {loading ? (
        <div
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          role="status"
          aria-label="Loading topics"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-56 animate-pulse rounded-xl bg-muted/60" />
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
              <FolderKanban className="size-6" aria-hidden="true" />
            </div>
            <h2 className="font-serif text-xl font-medium">
              {hasActiveFilters ? 'No matching topics' : 'No topics yet'}
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              {hasActiveFilters
                ? 'Try adjusting your search, status filter, tag filter, or archive view.'
                : 'Create your first topic to organize subjects, goals, and future notebooks.'}
            </p>
            {hasActiveFilters ? (
              <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingTopic(null);
                  setDrawerOpen(true);
                }}
              >
                <Plus className="size-4" aria-hidden="true" />
                Create your first topic
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((topic) => (
              <TopicCard
                key={topic.id}
                topic={topic}
                regional={regional}
                busy={busyTopicId === topic.id}
                onEdit={(t) => {
                  setEditingTopic(t);
                  setDrawerOpen(true);
                }}
                onArchiveToggle={handleArchiveToggle}
                onDelete={(t) => setDeleteTarget(t)}
              />
            ))}
          </div>

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-border/70 pt-4 text-sm">
              <span className="text-muted-foreground">
                Page {meta.page} of {meta.totalPages} ({meta.totalItems} topics)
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

      {deleting ? (
        <div className="sr-only" role="status">
          <Loader2 className="size-4 animate-spin" />
          Deleting topic
        </div>
      ) : null}

      <TopicDrawer
        open={drawerOpen}
        topic={editingTopic}
        onClose={() => setDrawerOpen(false)}
        onSaved={(saved, mode) => {
          setFeedback({
            ok: true,
            text: mode === 'create' ? `"${saved.title}" created.` : `"${saved.title}" updated.`,
          });
          refresh();
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Permanently delete topic?"
        description={
          deleteTarget
            ? `This permanently deletes "${deleteTarget.title}". Once notebook features are enabled, deleting a topic will also permanently delete its associated notebooks and content. This action cannot be undone.`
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
