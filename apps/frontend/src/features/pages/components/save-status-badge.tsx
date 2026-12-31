'use client';

import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';

import { formatWithPreferences } from '@/features/settings/constants';
import type { UserPreferences } from '@/features/settings/types';
import { cn } from '@/lib/utils';
import type { PageSaveSnapshot } from '../persistence/save-coordinator';

interface SaveStatusBadgeProps {
  snapshot: PageSaveSnapshot | null;
  regional?: UserPreferences['regional'];
  onRetry?: () => void;
  onReviewConflict?: () => void;
}

export function SaveStatusBadge({
  snapshot,
  regional,
  onRetry,
  onReviewConflict,
}: SaveStatusBadgeProps) {
  if (!snapshot) return null;

  const { status, lastSavedAt, lastError, storageWarning, retryAttempt } = snapshot;

  const formattedTime =
    lastSavedAt && regional ? formatWithPreferences(lastSavedAt, regional) : null;

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <div
        role="status"
        aria-live="polite"
        data-testid="save-status-indicator"
        data-save-status={status}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium transition-colors',
          status === 'saved' || status === 'idle'
            ? 'border-border/70 bg-background/70 text-muted-foreground'
            : status === 'dirty' || status === 'saving' || status === 'retrying'
              ? 'border-primary/35 bg-accent/60 text-foreground'
              : status === 'offline'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                : 'border-destructive/40 bg-destructive/10 text-destructive',
        )}
      >
        {status === 'saving' || status === 'retrying' ? (
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
        ) : status === 'saved' || status === 'idle' ? (
          <CheckCircle2 className="size-3 text-primary" aria-hidden="true" />
        ) : status === 'offline' ? (
          <CloudOff className="size-3" aria-hidden="true" />
        ) : status === 'conflict' ? (
          <ShieldAlert className="size-3" aria-hidden="true" />
        ) : status === 'error' ? (
          <AlertTriangle className="size-3" aria-hidden="true" />
        ) : (
          <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
        )}

        <span>
          {status === 'saving'
            ? 'Saving…'
            : status === 'retrying'
              ? `Retrying save (${retryAttempt})…`
              : status === 'dirty'
                ? 'Unsaved changes'
                : status === 'offline'
                  ? 'Offline — changes stored locally'
                  : status === 'conflict'
                    ? 'Conflict detected — review required'
                    : status === 'error'
                      ? 'Unable to save — changes preserved'
                      : formattedTime
                        ? `All changes saved · ${formattedTime}`
                        : 'All changes saved'}
        </span>

        {status === 'error' && onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            title={lastError ?? 'Retry saving now'}
            className="ml-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            <RefreshCw className="size-2.5" aria-hidden="true" />
            Retry
          </button>
        ) : null}

        {status === 'conflict' && onReviewConflict ? (
          <button
            type="button"
            onClick={onReviewConflict}
            className="ml-1 rounded px-1.5 py-0.5 text-[11px] font-semibold underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            Review
          </button>
        ) : null}
      </div>

      {storageWarning ? (
        <span
          role="alert"
          data-testid="storage-warning"
          className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300"
        >
          <AlertTriangle className="size-3" aria-hidden="true" />
          {storageWarning}
        </span>
      ) : null}
    </div>
  );
}
