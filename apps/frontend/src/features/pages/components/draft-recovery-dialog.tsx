'use client';

import * as React from 'react';
import { History, Loader2, ShieldAlert } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { formatWithPreferences } from '@/features/settings/constants';
import type { UserPreferences } from '@/features/settings/types';
import type { PageDraftRecord } from '../persistence/draft-store';
import { extractDocumentPreviewText } from '../persistence/save-coordinator';
import type { NotebookPage } from '../types';

interface DraftRecoveryDialogProps {
  open: boolean;
  draft: PageDraftRecord | null;
  serverPage: NotebookPage | null;
  regional?: UserPreferences['regional'];
  busy?: boolean;
  onRestoreLocal: () => void;
  onKeepServer: () => void;
}

export function DraftRecoveryDialog({
  open,
  draft,
  serverPage,
  regional,
  busy = false,
  onRestoreLocal,
  onKeepServer,
}: DraftRecoveryDialogProps) {
  const [showDiff, setShowDiff] = React.useState(false);

  if (!open || !draft || !serverPage) return null;

  const isRevisionMismatch = draft.baseRevision !== serverPage.revision;
  const localTs = formatWithPreferences(draft.updatedAt, regional);
  const serverTs = formatWithPreferences(serverPage.updatedAt, regional);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="draft-recovery-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/75 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl rounded-xl border border-border bg-card p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          {isRevisionMismatch ? (
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
          ) : (
            <History className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
          )}
          <div className="space-y-1">
            <h2 id="draft-recovery-title" className="font-serif text-xl font-medium">
              {isRevisionMismatch
                ? 'Unsaved local draft conflicts with newer server version'
                : 'Recover unsaved local draft?'}
            </h2>
            <p className="text-sm text-muted-foreground">
              {isRevisionMismatch
                ? 'This page was modified on the server after your local draft was created. Choose which version to keep — nothing will be discarded silently.'
                : 'An unsynchronized draft for this page was found in local browser storage.'}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-border/80 bg-background/60 p-3 text-xs">
            <p className="font-semibold text-foreground">Local unsaved draft</p>
            <p className="mt-1 text-muted-foreground">Saved locally: {localTs}</p>
            <p className="font-mono text-muted-foreground">Base revision: v{draft.baseRevision}</p>
          </div>
          <div className="rounded-lg border border-border/80 bg-background/60 p-3 text-xs">
            <p className="font-semibold text-foreground">Server version</p>
            <p className="mt-1 text-muted-foreground">Last updated: {serverTs}</p>
            <p className="font-mono text-muted-foreground">
              Current revision: v{serverPage.revision}
            </p>
          </div>
        </div>

        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowDiff((prev) => !prev)}
            className="text-xs font-medium text-primary hover:underline"
          >
            {showDiff ? 'Hide version comparison' : 'Review both versions'}
          </button>
        </div>

        {showDiff ? (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="max-h-48 overflow-y-auto rounded-md border border-border bg-muted/30 p-3">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Local draft preview
              </p>
              <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed">
                {extractDocumentPreviewText(draft.document)}
              </pre>
            </div>
            <div className="max-h-48 overflow-y-auto rounded-md border border-border bg-muted/30 p-3">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Server version preview
              </p>
              <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed">
                {extractDocumentPreviewText(serverPage.document)}
              </pre>
            </div>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={onKeepServer}>
            Keep server version
          </Button>
          <Button type="button" disabled={busy} onClick={onRestoreLocal}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {isRevisionMismatch ? 'Review in conflict editor' : 'Restore local draft'}
          </Button>
        </div>
      </div>
    </div>
  );
}
