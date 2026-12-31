'use client';

import * as React from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  Eye,
  History,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatWithPreferences } from '@/features/settings/constants';
import type { UserPreferences } from '@/features/settings/types';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import {
  createPageCheckpoint,
  fetchPageVersion,
  listPageVersions,
  restorePageVersion,
} from '../api';
import { formatDimensions } from '../constants';
import type { PageSaveSnapshot } from '../persistence/save-coordinator';
import type {
  NotebookPage,
  PageVersion,
  PageVersionSummary,
  RestorePageVersionResponse,
} from '../types';
import {
  CHECKPOINT_LABEL_MAX_LENGTH,
  formatVersionBadgeLabel,
  isRevisionConflictError,
  mergeVersionSummaries,
  validateCheckpointLabel,
} from './version-helpers';
import { VersionReadOnlyPreview } from './version-preview';

export interface VersionHistoryDialogProps {
  open: boolean;
  notebookId: string;
  page: NotebookPage | null;
  saveSnapshot: PageSaveSnapshot | null;
  regional?: UserPreferences['regional'];
  onClose: () => void;
  onEnsurePersisted: (pageId: string) => Promise<{ ok: boolean; revision: number; error?: string }>;
  onRestored: (result: RestorePageVersionResponse) => Promise<void>;
  onConflict: (pageId: string) => Promise<void>;
}

const PAGE_LIMIT = 20;

export function VersionHistoryDialog(props: VersionHistoryDialogProps) {
  if (!props.open || !props.page) return null;
  return <VersionHistoryDialogContent key={props.page.id} {...props} page={props.page} />;
}

function VersionHistoryDialogContent({
  notebookId,
  page,
  saveSnapshot,
  regional,
  onClose,
  onEnsurePersisted,
  onRestored,
  onConflict,
}: Omit<VersionHistoryDialogProps, 'page'> & { page: NotebookPage }) {
  const [versions, setVersions] = React.useState<PageVersionSummary[]>([]);
  const [total, setTotal] = React.useState(0);
  const [currentPageNum, setCurrentPageNum] = React.useState(1);
  const [hasMore, setHasMore] = React.useState(false);

  const [loadingList, setLoadingList] = React.useState(true);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [listError, setListError] = React.useState<string | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  const [checkpointLabel, setCheckpointLabel] = React.useState('');
  const [checkpointError, setCheckpointError] = React.useState<string | null>(null);
  const [creatingCheckpoint, setCreatingCheckpoint] = React.useState(false);

  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [previewVersion, setPreviewVersion] = React.useState<PageVersion | null>(null);
  const [loadingPreview, setLoadingPreview] = React.useState(false);
  const [previewError, setPreviewError] = React.useState<string | null>(null);

  const [restoreConfirmOpen, setRestoreConfirmOpen] = React.useState(false);
  const [restoring, setRestoring] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ ok: boolean; text: string } | null>(null);

  const currentRevision = saveSnapshot?.serverRevision ?? page.revision;

  const formatTimestamp = React.useCallback(
    (iso: string) => formatWithPreferences(new Date(iso), regional),
    [regional],
  );

  // Initial list load
  React.useEffect(() => {
    let cancelled = false;

    listPageVersions(notebookId, page.id, 1, PAGE_LIMIT)
      .then((res) => {
        if (cancelled) return;
        setVersions(res.items);
        setTotal(res.total);
        setCurrentPageNum(res.page);
        setHasMore(res.hasMore);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setListError(
          err instanceof ApiClientError ? err.message : 'Unable to load version history.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });

    return () => {
      cancelled = true;
    };
  }, [notebookId, page.id, reloadTick]);

  // Escape closes dialog when confirm dialog isn't active
  React.useEffect(() => {
    if (restoreConfirmOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, restoreConfirmOpen]);

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setListError(null);
    try {
      const nextPage = currentPageNum + 1;
      const res = await listPageVersions(notebookId, page.id, nextPage, PAGE_LIMIT);
      setVersions((prev) => mergeVersionSummaries(prev, res.items));
      setTotal(res.total);
      setCurrentPageNum(res.page);
      setHasMore(res.hasMore);
    } catch (err) {
      setListError(err instanceof ApiClientError ? err.message : 'Could not load older versions.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSelectVersion = async (versionId: string) => {
    setSelectedId(versionId);
    setPreviewVersion(null);
    setPreviewError(null);
    setLoadingPreview(true);
    setFeedback(null);

    try {
      const full = await fetchPageVersion(notebookId, page.id, versionId);
      setPreviewVersion(full);
    } catch (err) {
      setPreviewError(
        err instanceof ApiClientError ? err.message : 'Could not load selected version.',
      );
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleCreateCheckpoint = async (event: React.FormEvent) => {
    event.preventDefault();
    if (creatingCheckpoint) return;

    const validationError = validateCheckpointLabel(checkpointLabel);
    if (validationError) {
      setCheckpointError(validationError);
      return;
    }

    setCheckpointError(null);
    setFeedback(null);
    setCreatingCheckpoint(true);

    try {
      // Coordinate with autosave so checkpoints always capture the latest saved state.
      const ensured = await onEnsurePersisted(page.id);
      if (!ensured.ok) {
        setCheckpointError(
          ensured.error ?? 'Save your latest changes before creating a checkpoint.',
        );
        return;
      }

      const created = await createPageCheckpoint(notebookId, page.id, checkpointLabel.trim());
      setVersions((prev) => mergeVersionSummaries([created], prev));
      setTotal((prev) => prev + 1);
      setCheckpointLabel('');
      setFeedback({ ok: true, text: `Created checkpoint "${created.label}".` });
    } catch (err) {
      setCheckpointError(
        err instanceof ApiClientError ? err.message : 'Could not create checkpoint.',
      );
    } finally {
      setCreatingCheckpoint(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!previewVersion || restoring) return;
    setRestoring(true);
    setFeedback(null);

    try {
      const ensured = await onEnsurePersisted(page.id);
      if (!ensured.ok) {
        setRestoreConfirmOpen(false);
        setFeedback({
          ok: false,
          text:
            ensured.error ?? 'Resolve pending save issues before restoring a historical version.',
        });
        return;
      }

      const restored = await restorePageVersion(
        notebookId,
        page.id,
        previewVersion.id,
        ensured.revision,
      );
      setRestoreConfirmOpen(false);
      await onRestored(restored);
      onClose();
    } catch (err) {
      setRestoreConfirmOpen(false);
      if (isRevisionConflictError(err)) {
        await onConflict(page.id);
        onClose();
        return;
      }
      setFeedback({
        ok: false,
        text: err instanceof ApiClientError ? err.message : 'Could not restore selected version.',
      });
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="version-history-title"
    >
      <div className="flex max-h-[92svh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border/80 px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <History className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <h2 id="version-history-title" className="truncate text-base font-semibold">
                Version History — {page.title}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Current saved version: <span className="font-mono">v{currentRevision}</span> · {total}{' '}
              {total === 1 ? 'snapshot' : 'snapshots'} saved. Named checkpoints are never
              auto-pruned.
            </p>
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        {feedback ? (
          <div
            role={feedback.ok ? 'status' : 'alert'}
            className={cn(
              'mx-5 mt-3 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs',
              feedback.ok
                ? 'border-primary/30 bg-accent/50 text-foreground'
                : 'border-destructive/40 bg-destructive/10 text-destructive',
            )}
          >
            <span className="flex items-center gap-2">
              {feedback.ok ? (
                <CheckCircle2 className="size-3.5 text-primary" aria-hidden="true" />
              ) : (
                <AlertTriangle className="size-3.5" aria-hidden="true" />
              )}
              {feedback.text}
            </span>
            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setFeedback(null)}
              className="opacity-70 hover:opacity-100"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[360px_1fr]">
          {/* Left pane: Create Checkpoint + Version List */}
          <div className="flex min-h-0 flex-col border-b border-border/80 lg:border-r lg:border-b-0">
            <form
              onSubmit={(e) => void handleCreateCheckpoint(e)}
              className="space-y-2 border-b border-border/70 bg-muted/20 p-4"
              noValidate
            >
              <Label htmlFor="checkpoint-label" className="text-xs font-medium">
                Create named checkpoint
              </Label>
              <div className="flex gap-2">
                <Input
                  id="checkpoint-label"
                  placeholder="e.g., Before rewriting intro"
                  value={checkpointLabel}
                  maxLength={CHECKPOINT_LABEL_MAX_LENGTH}
                  disabled={creatingCheckpoint}
                  aria-invalid={Boolean(checkpointError)}
                  onChange={(e) => {
                    setCheckpointLabel(e.target.value);
                    if (checkpointError) setCheckpointError(null);
                  }}
                  className="h-9 text-xs"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={creatingCheckpoint}
                  className="h-9 shrink-0"
                >
                  {creatingCheckpoint ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Bookmark className="size-3.5" aria-hidden="true" />
                  )}
                  Save
                </Button>
              </div>
              {checkpointError ? (
                <p className="text-xs text-destructive" role="alert">
                  {checkpointError}
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground">
                  {saveSnapshot?.hasUnsavedChanges
                    ? 'Unsaved edits will be saved before creating the checkpoint.'
                    : 'Captures the current saved page content and settings.'}
                </p>
              )}
            </form>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {loadingList ? (
                <div
                  className="flex items-center justify-center py-12 text-xs text-muted-foreground"
                  role="status"
                >
                  <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                  Loading versions…
                </div>
              ) : listError ? (
                <div className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                  <p>{listError}</p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setLoadingList(true);
                      setListError(null);
                      setReloadTick((t) => t + 1);
                    }}
                  >
                    Retry
                  </Button>
                </div>
              ) : versions.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-muted-foreground">
                  <Clock className="size-6 opacity-50" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">No saved versions yet</p>
                  <p className="max-w-xs text-xs">
                    Automatic snapshots appear after editing and saving, or create a named
                    checkpoint above.
                  </p>
                </div>
              ) : (
                <ul className="space-y-1.5" aria-label="Saved page versions">
                  {versions.map((ver) => {
                    const active = selectedId === ver.id;
                    const badgeLabel = formatVersionBadgeLabel(ver.snapshotType, ver.reason);
                    return (
                      <li key={ver.id}>
                        <button
                          type="button"
                          onClick={() => void handleSelectVersion(ver.id)}
                          aria-pressed={active}
                          className={cn(
                            'flex w-full flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors',
                            active
                              ? 'border-primary/50 bg-accent/70'
                              : 'border-border/60 bg-background/60 hover:border-border hover:bg-accent/35',
                          )}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide',
                                ver.snapshotType === 'named'
                                  ? 'bg-primary/15 text-primary'
                                  : ver.reason === 'pre_restore'
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'bg-muted text-muted-foreground',
                              )}
                            >
                              {ver.snapshotType === 'named' ? (
                                <Bookmark className="size-2.5" aria-hidden="true" />
                              ) : null}
                              {badgeLabel}
                            </span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              v{ver.sourceRevision}
                            </span>
                          </div>
                          {ver.label ? (
                            <p className="w-full truncate text-xs font-medium text-foreground">
                              {ver.label}
                            </p>
                          ) : null}
                          <p className="text-[11px] text-muted-foreground">
                            {formatTimestamp(ver.createdAt)}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {hasMore && !loadingList ? (
                <div className="mt-3 flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={loadingMore}
                    onClick={() => void handleLoadMore()}
                  >
                    {loadingMore ? (
                      <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden="true" />
                    ) : null}
                    Load older versions
                  </Button>
                </div>
              ) : null}
            </div>
          </div>

          {/* Right pane: Read-only Preview */}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-muted/15 p-4 sm:p-6">
            {!selectedId ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-center text-muted-foreground">
                <Eye className="size-6 opacity-50" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">Select a version to preview</p>
                <p className="max-w-sm text-xs">
                  Historical versions open in read-only mode so inspecting them never modifies your
                  current page.
                </p>
              </div>
            ) : loadingPreview ? (
              <div className="flex flex-1 items-center justify-center py-12 text-sm text-muted-foreground">
                <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                Loading version preview…
              </div>
            ) : previewError ? (
              <div className="space-y-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
                <p>{previewError}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleSelectVersion(selectedId)}
                >
                  Retry preview
                </Button>
              </div>
            ) : previewVersion ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-accent/40 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-foreground">
                      Read-only preview ·{' '}
                      {previewVersion.label
                        ? `"${previewVersion.label}"`
                        : formatVersionBadgeLabel(
                            previewVersion.snapshotType,
                            previewVersion.reason,
                          )}{' '}
                      <span className="font-mono text-muted-foreground">
                        (v{previewVersion.sourceRevision})
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {formatTimestamp(previewVersion.createdAt)} · {previewVersion.settings.title}{' '}
                      ·{' '}
                      {formatDimensions(
                        previewVersion.settings.width,
                        previewVersion.settings.height,
                        'mm',
                      )}{' '}
                      · {previewVersion.settings.orientation} ·{' '}
                      {previewVersion.settings.backgroundType}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={onClose}>
                      Return to current page
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={restoring}
                      onClick={() => setRestoreConfirmOpen(true)}
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      Restore this version
                    </Button>
                  </div>
                </div>

                <VersionReadOnlyPreview
                  versionId={previewVersion.id}
                  document={previewVersion.document}
                  backgroundColor={previewVersion.settings.backgroundColor}
                />
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={restoreConfirmOpen}
        title="Restore historical version?"
        description={
          previewVersion
            ? `Restoring ${
                previewVersion.label
                  ? `"${previewVersion.label}"`
                  : `version v${previewVersion.sourceRevision}`
              } from ${formatTimestamp(previewVersion.createdAt)} will replace the current page content and settings as a new revision (v${currentRevision + 1}). Your current saved version will be preserved in Version History first.`
            : ''
        }
        confirmLabel="Restore version"
        busy={restoring}
        onConfirm={() => void handleConfirmRestore()}
        onCancel={() => setRestoreConfirmOpen(false)}
      />
    </div>
  );
}
