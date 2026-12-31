'use client';

import * as React from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { formatWithPreferences } from '@/features/settings/constants';
import type { UserPreferences } from '@/features/settings/types';
import {
  extractDocumentPreviewText,
  type SaveConflictState,
} from '../persistence/save-coordinator';

interface ConflictResolutionDialogProps {
  open: boolean;
  conflict: SaveConflictState | null;
  regional?: UserPreferences['regional'];
  busy?: boolean;
  onKeepLocal: (latestServerRevision: number) => void;
  onKeepServer: () => void;
  onClose: () => void;
}

export function ConflictResolutionDialog({
  open,
  conflict,
  regional,
  busy = false,
  onKeepLocal,
  onKeepServer,
  onClose,
}: ConflictResolutionDialogProps) {
  const [confirmAction, setConfirmAction] = React.useState<'local' | 'server' | null>(null);

  if (!open || !conflict) return null;

  const localTs = formatWithPreferences(conflict.localUpdatedAt, regional);
  const serverTs = conflict.serverPage
    ? formatWithPreferences(conflict.serverPage.updatedAt, regional)
    : 'Unavailable';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="conflict-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/75 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-3xl rounded-xl border border-border bg-card p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
          <div className="space-y-1">
            <h2 id="conflict-dialog-title" className="font-serif text-xl font-medium">
              Conflict detected — review both versions
            </h2>
            <p className="text-sm text-muted-foreground">
              This page changed in another tab or device (expected revision v
              {conflict.expectedRevision}, server is now v{conflict.currentRevision}). Automatic
              saving is paused so neither version is overwritten silently.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col rounded-lg border border-border bg-muted/25 p-3">
            <div className="mb-2 border-b border-border/70 pb-1.5">
              <p className="text-xs font-semibold text-foreground">Your local version</p>
              <p className="text-[11px] text-muted-foreground">
                Edited {localTs} · base v{conflict.expectedRevision}
              </p>
            </div>
            <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed">
              {extractDocumentPreviewText(conflict.localDoc)}
            </pre>
          </div>

          <div className="flex flex-col rounded-lg border border-border bg-muted/25 p-3">
            <div className="mb-2 border-b border-border/70 pb-1.5">
              <p className="text-xs font-semibold text-foreground">Latest server version</p>
              <p className="text-[11px] text-muted-foreground">
                Updated {serverTs} · revision v{conflict.currentRevision}
              </p>
            </div>
            <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed">
              {conflict.serverPage
                ? extractDocumentPreviewText(conflict.serverPage.document)
                : 'Latest server preview could not be fetched. Keep reviewing or retry later.'}
            </pre>
          </div>
        </div>

        {confirmAction ? (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
          >
            {confirmAction === 'local'
              ? `Replace server revision v${conflict.currentRevision} with your local draft? This will overwrite the newer server changes.`
              : 'Discard your local unsaved draft and switch to the latest server version? This cannot be undone.'}
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => setConfirmAction(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={busy}
                onClick={() => {
                  const chosen = confirmAction;
                  setConfirmAction(null);
                  if (chosen === 'local') {
                    onKeepLocal(conflict.currentRevision);
                  } else {
                    onKeepServer();
                  }
                }}
              >
                {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
                {confirmAction === 'local'
                  ? 'Confirm: replace server version'
                  : 'Confirm: discard local draft'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClose}>
              Decide later (keep both)
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy || !conflict.serverPage}
                onClick={() => setConfirmAction('server')}
              >
                Keep server version
              </Button>
              <Button type="button" disabled={busy} onClick={() => setConfirmAction('local')}>
                Keep my local version
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
