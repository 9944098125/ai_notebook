'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, Pencil, Star, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { NotebookPagesWorkspace } from '@/features/pages/components/notebook-pages-workspace';
import { formatWithPreferences } from '@/features/settings/constants';
import { listTopics } from '@/features/topics/api';
import type { Topic } from '@/features/topics/types';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { deleteNotebook, fetchNotebookById, setNotebookFavorite } from '../api';
import type { Notebook } from '../types';
import { NotebookCover } from './notebook-cover';
import { NotebookDrawer } from './notebook-drawer';

export function NotebookDetailView({ notebookId }: { notebookId: string }) {
  const router = useRouter();
  const { preferences } = useWorkspace();
  const regional = preferences?.regional ?? {
    timezone: 'UTC',
    language: 'en' as const,
    dateFormat: 'DD MMM YYYY' as const,
    timeFormat: '12h' as const,
  };

  const [notebook, setNotebook] = React.useState<Notebook | null>(null);
  const [topics, setTopics] = React.useState<Topic[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchNotebookById(notebookId),
      listTopics({ isArchived: false, sort: 'title_asc', page: 1, limit: 50 }).catch(() => ({
        items: [] as Topic[],
      })),
    ])
      .then(([nb, topicRes]) => {
        if (!cancelled) {
          setNotebook(nb);
          setTopics(topicRes.items);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : 'Notebook not found.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [notebookId]);

  const handleFavorite = async () => {
    if (!notebook) return;
    setBusy(true);
    try {
      const updated = await setNotebookFavorite(notebook.id, !notebook.isFavorite);
      setNotebook(updated);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update favorite.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!notebook) return;
    setBusy(true);
    try {
      await deleteNotebook(notebook.id);
      router.replace('/notebooks');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not delete notebook.');
      setBusy(false);
      setConfirmDeleteOpen(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground" role="status">
        <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
        Loading notebook…
      </div>
    );
  }

  if (error || !notebook) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardContent className="flex flex-col items-start gap-4 p-8">
          <p className="text-sm text-destructive">{error ?? 'Notebook not found.'}</p>
          <Button asChild variant="outline" size="sm">
            <Link href="/notebooks">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to Notebooks
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href={notebook.topicId ? `/topics/${notebook.topicId}` : '/notebooks'}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            {notebook.topicTitle ? `Back to ${notebook.topicTitle}` : 'All Notebooks'}
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={handleFavorite}
          >
            <Star
              className={cn('size-4', notebook.isFavorite && 'fill-amber-400 text-amber-500')}
              aria-hidden="true"
            />
            {notebook.isFavorite ? 'Favorited' : 'Favorite'}
          </Button>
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

      <Card>
        <CardContent className="grid gap-6 p-6 md:grid-cols-[240px_1fr]">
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
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {notebook.topicTitle ? (
                  <Badge variant="outline">
                    {notebook.topicTitle}
                    {notebook.topicIsArchived ? ' (Archived)' : ''}
                  </Badge>
                ) : (
                  <Badge variant="secondary">Independent</Badge>
                )}
              </div>
              <h1 className="font-serif text-3xl font-medium tracking-tight">{notebook.title}</h1>
              {notebook.subtitle ? (
                <p className="text-sm font-medium text-muted-foreground">{notebook.subtitle}</p>
              ) : null}
              <p className="text-sm leading-relaxed text-muted-foreground">
                {notebook.description || 'No description added yet.'}
              </p>
            </div>

            <dl className="grid gap-3 border-t border-border/70 pt-4 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Created</dt>
                <dd className="mt-1 font-medium">
                  {formatWithPreferences(notebook.createdAt, regional)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Last updated</dt>
                <dd className="mt-1 font-medium">
                  {formatWithPreferences(notebook.updatedAt, regional)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Last opened</dt>
                <dd className="mt-1 font-medium">
                  {notebook.lastOpenedAt
                    ? formatWithPreferences(notebook.lastOpenedAt, regional)
                    : 'Just now'}
                </dd>
              </div>
            </dl>
          </div>
        </CardContent>
      </Card>

      <NotebookPagesWorkspace
        notebookId={notebook.id}
        notebookHeader={notebook.defaultHeader}
        notebookFooter={notebook.defaultFooter}
      />

      <NotebookDrawer
        open={drawerOpen}
        notebook={notebook}
        topics={topics}
        onClose={() => setDrawerOpen(false)}
        onSaved={(updated) => setNotebook(updated)}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Permanently delete notebook?"
        description={`This permanently deletes "${notebook.title}", its cover image, and all pages/content inside it. This action cannot be undone.`}
        confirmLabel="Delete permanently"
        destructive
        busy={busy}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
