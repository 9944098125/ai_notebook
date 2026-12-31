'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { deleteNotebook, listNotebooks, setNotebookFavorite } from '@/features/notebooks/api';
import { NotebookCard } from '@/features/notebooks/components/notebook-card';
import { NotebookDrawer } from '@/features/notebooks/components/notebook-drawer';
import type { Notebook } from '@/features/notebooks/types';
import { formatWithPreferences } from '@/features/settings/constants';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { ApiClientError } from '@/lib/api-client';
import { WORKSPACE_DATA_CHANGED_EVENT } from '@/lib/workspace-events';
import { cn } from '@/lib/utils';
import { archiveTopic, deleteTopic, fetchTopicById, listTopics, restoreTopic } from '../api';
import { getTopicColorMeta, TOPIC_STATUS_META } from '../constants';
import type { Topic } from '../types';
import { TopicDrawer } from './topic-drawer';
import { TopicIcon } from './topic-icon';

export function TopicDetailView({ topicId }: { topicId: string }) {
  const router = useRouter();
  const { preferences } = useWorkspace();
  const regional = preferences?.regional ?? {
    timezone: 'UTC',
    language: 'en' as const,
    dateFormat: 'DD MMM YYYY' as const,
    timeFormat: '12h' as const,
  };

  const [topic, setTopic] = React.useState<Topic | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const [notebooks, setNotebooks] = React.useState<Notebook[]>([]);
  const [notebooksTotal, setNotebooksTotal] = React.useState(0);
  const [notebooksLoading, setNotebooksLoading] = React.useState(true);
  const [notebooksError, setNotebooksError] = React.useState<string | null>(null);
  const [notebooksReloadTick, setNotebooksReloadTick] = React.useState(0);
  const [activeTopics, setActiveTopics] = React.useState<Topic[]>([]);
  const [notebookDrawerOpen, setNotebookDrawerOpen] = React.useState(false);
  const [editingNotebook, setEditingNotebook] = React.useState<Notebook | null>(null);
  const [notebookBusyId, setNotebookBusyId] = React.useState<string | null>(null);
  const [deleteNotebookTarget, setDeleteNotebookTarget] = React.useState<Notebook | null>(null);
  const [deletingNotebook, setDeletingNotebook] = React.useState(false);

  React.useEffect(() => {
    const onWorkspaceChanged = () => setNotebooksReloadTick((prev) => prev + 1);
    window.addEventListener(WORKSPACE_DATA_CHANGED_EVENT, onWorkspaceChanged);
    return () => window.removeEventListener(WORKSPACE_DATA_CHANGED_EVENT, onWorkspaceChanged);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    fetchTopicById(topicId)
      .then((item) => {
        if (!cancelled) {
          setTopic(item);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : 'Topic not found.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [topicId, notebooksReloadTick]);

  React.useEffect(() => {
    let cancelled = false;
    listNotebooks({ topicId, includeArchivedTopics: true, limit: 50 })
      .then((res) => {
        if (!cancelled) {
          setNotebooks(res.items);
          setNotebooksTotal(res.meta.totalItems);
          setNotebooksError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setNotebooksError(
            err instanceof ApiClientError ? err.message : 'Could not load notebooks.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setNotebooksLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [topicId, notebooksReloadTick]);

  React.useEffect(() => {
    let cancelled = false;
    listTopics({ isArchived: false, sort: 'title_asc', page: 1, limit: 50 })
      .then((res) => {
        if (!cancelled) setActiveTopics(res.items);
      })
      .catch(() => {
        // Non-fatal: topic dropdown falls back cleanly.
      });
    return () => {
      cancelled = true;
    };
  }, [topic?.isArchived]);

  const refreshNotebooks = () => {
    setNotebooksLoading(true);
    setNotebooksReloadTick((t) => t + 1);
  };

  const handleToggleNotebookFavorite = async (notebook: Notebook) => {
    const nextFav = !notebook.isFavorite;
    const previous = notebooks;
    setNotebooks((items) =>
      items.map((item) => (item.id === notebook.id ? { ...item, isFavorite: nextFav } : item)),
    );
    setNotebookBusyId(notebook.id);
    try {
      await setNotebookFavorite(notebook.id, nextFav);
    } catch (err) {
      setNotebooks(previous);
      setFeedback(
        err instanceof ApiClientError ? err.message : 'Could not update favorite status.',
      );
    } finally {
      setNotebookBusyId(null);
    }
  };

  const handleConfirmDeleteNotebook = async () => {
    if (!deleteNotebookTarget) return;
    setDeletingNotebook(true);
    try {
      await deleteNotebook(deleteNotebookTarget.id);
      setFeedback(`"${deleteNotebookTarget.title}" permanently deleted.`);
      setDeleteNotebookTarget(null);
      refreshNotebooks();
    } catch (err) {
      setFeedback(err instanceof ApiClientError ? err.message : 'Could not delete notebook.');
    } finally {
      setDeletingNotebook(false);
    }
  };

  const handleArchiveToggle = async () => {
    if (!topic) return;
    setBusy(true);
    setFeedback(null);
    try {
      const updated = topic.isArchived
        ? await restoreTopic(topic.id)
        : await archiveTopic(topic.id);
      setTopic(updated);
      setFeedback(updated.isArchived ? 'Topic archived.' : 'Topic restored to active list.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not update archive status.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!topic) return;
    setBusy(true);
    try {
      await deleteTopic(topic.id);
      router.replace('/topics');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not delete topic.');
      setBusy(false);
      setConfirmDeleteOpen(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground" role="status">
        <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
        Loading topic…
      </div>
    );
  }

  if (error || !topic) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardContent className="flex flex-col items-start gap-4 p-8">
          <p className="text-sm text-destructive">{error ?? 'Topic not found.'}</p>
          <Button asChild variant="outline" size="sm">
            <Link href="/topics">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to Topics
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const statusMeta = TOPIC_STATUS_META[topic.status];
  const colorMeta = getTopicColorMeta(topic.color);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/topics">
            <ArrowLeft className="size-4" aria-hidden="true" />
            All Topics
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => setDrawerOpen(true)}
          >
            <Pencil className="size-4" aria-hidden="true" />
            Edit
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={handleArchiveToggle}
          >
            {topic.isArchived ? (
              <>
                <ArchiveRestore className="size-4" aria-hidden="true" />
                Restore
              </>
            ) : (
              <>
                <Archive className="size-4" aria-hidden="true" />
                Archive
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={busy}
            onClick={() => setConfirmDeleteOpen(true)}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      {feedback ? (
        <div
          role="status"
          className="rounded-lg border border-primary/30 bg-accent/50 px-4 py-2.5 text-sm"
        >
          {feedback}
        </div>
      ) : null}

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex items-start gap-4">
            <span
              className={cn(
                'flex size-12 shrink-0 items-center justify-center rounded-xl',
                colorMeta.badgeClass,
              )}
            >
              <TopicIcon icon={topic.icon} className="size-6" />
            </span>
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className={statusMeta.className}>{statusMeta.label}</Badge>
                {topic.isArchived ? <Badge variant="outline">Archived</Badge> : null}
              </div>
              <CardTitle className="font-serif text-3xl font-medium tracking-tight">
                {topic.title}
              </CardTitle>
              <CardDescription className="text-sm leading-relaxed">
                {topic.description || 'No description provided for this topic yet.'}
              </CardDescription>
            </div>
          </div>

          {topic.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {topic.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-border bg-secondary px-2.5 py-0.5 text-xs"
                >
                  #{tag}
                </span>
              ))}
            </div>
          ) : null}
        </CardHeader>

        <CardContent>
          <dl className="grid gap-3 border-t border-border/70 pt-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border/70 bg-background/60 p-3">
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Calendar className="size-3.5" aria-hidden="true" />
                Start date
              </dt>
              <dd className="mt-1 font-medium">
                {formatWithPreferences(topic.startDate, regional)}
              </dd>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/60 p-3">
              <dt className="text-xs text-muted-foreground">Target date</dt>
              <dd className="mt-1 font-medium">
                {topic.targetDate ? formatWithPreferences(topic.targetDate, regional) : 'Not set'}
              </dd>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/60 p-3">
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                Completed
              </dt>
              <dd className="mt-1 font-medium">
                {topic.completedAt
                  ? formatWithPreferences(topic.completedAt, regional)
                  : 'Not completed'}
              </dd>
            </div>
            <div className="rounded-lg border border-border/70 bg-background/60 p-3">
              <dt className="text-xs text-muted-foreground">Last updated</dt>
              <dd className="mt-1 font-medium">
                {formatWithPreferences(topic.updatedAt, regional)}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <CardTitle className="font-serif text-2xl font-medium">Notebooks</CardTitle>
              <Badge variant="secondary" className="font-mono text-xs">
                {notebooksLoading ? '—' : notebooksTotal}
              </Badge>
            </div>
            <CardDescription>
              {topic.isArchived
                ? 'This topic is archived. Associated notebooks are preserved and hidden from the default listing until the topic is restored.'
                : 'Notebooks linked directly to this topic.'}
            </CardDescription>
          </div>

          <Button
            type="button"
            size="sm"
            disabled={topic.isArchived}
            title={
              topic.isArchived ? 'Restore this topic before creating a new notebook.' : undefined
            }
            onClick={() => {
              setEditingNotebook(null);
              setNotebookDrawerOpen(true);
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            Create Notebook
          </Button>
        </CardHeader>

        <CardContent>
          {notebooksLoading ? (
            <div
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
              role="status"
              aria-label="Loading topic notebooks"
            >
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-64 animate-pulse rounded-xl bg-muted/60" />
              ))}
            </div>
          ) : notebooksError ? (
            <div className="flex flex-col items-start gap-3 py-4">
              <p className="text-sm text-destructive">{notebooksError}</p>
              <Button type="button" variant="outline" size="sm" onClick={refreshNotebooks}>
                Retry
              </Button>
            </div>
          ) : notebooks.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <div className="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <BookOpen className="size-6" aria-hidden="true" />
              </div>
              <h3 className="font-serif text-lg font-medium">No notebooks in this topic yet</h3>
              <p className="max-w-md text-sm text-muted-foreground">
                {topic.isArchived
                  ? 'Restore this topic to create and attach new notebooks.'
                  : 'Create a notebook here to start organizing your notes for this topic.'}
              </p>
              {!topic.isArchived ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setEditingNotebook(null);
                    setNotebookDrawerOpen(true);
                  }}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Create Notebook
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {notebooks.map((nb) => (
                <NotebookCard
                  key={nb.id}
                  notebook={nb}
                  viewMode="grid"
                  regional={regional}
                  busy={notebookBusyId === nb.id}
                  onEdit={(item) => {
                    setEditingNotebook(item);
                    setNotebookDrawerOpen(true);
                  }}
                  onToggleFavorite={handleToggleNotebookFavorite}
                  onDelete={(item) => setDeleteNotebookTarget(item)}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <TopicDrawer
        open={drawerOpen}
        topic={topic}
        onClose={() => setDrawerOpen(false)}
        onSaved={(updated) => {
          setTopic(updated);
          setFeedback('Topic updated.');
        }}
      />

      <NotebookDrawer
        open={notebookDrawerOpen}
        notebook={editingNotebook}
        topics={activeTopics}
        defaultTopicId={topic.isArchived ? undefined : topic.id}
        onClose={() => setNotebookDrawerOpen(false)}
        onSaved={(saved, saveMode) => {
          setFeedback(
            saveMode === 'create' ? `"${saved.title}" created.` : `"${saved.title}" updated.`,
          );
          refreshNotebooks();
        }}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Permanently delete topic?"
        description={`This permanently deletes "${topic.title}" along with all ${notebooksTotal} associated notebook(s), their cover images, and any future pages/content. This action cannot be undone.`}
        confirmLabel="Delete permanently"
        destructive
        busy={busy}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />

      <ConfirmDialog
        open={deleteNotebookTarget !== null}
        title="Permanently delete notebook?"
        description={
          deleteNotebookTarget
            ? `This permanently deletes "${deleteNotebookTarget.title}", its cover image, and all future pages/content. This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete permanently"
        destructive
        busy={deletingNotebook}
        onConfirm={handleConfirmDeleteNotebook}
        onCancel={() => setDeleteNotebookTarget(null)}
      />
    </div>
  );
}
