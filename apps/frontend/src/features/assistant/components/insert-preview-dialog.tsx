'use client';

import * as React from 'react';
import { Loader2, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import type { Notebook } from '@/features/notebooks/types';
import { fetchNotebookPage, listNotebookPages, updatePageDocument } from '@/features/pages/api';
import type { NotebookPageSummary } from '@/features/pages/types';
import { markdownToTiptapNodes } from '../utils';

interface InsertPreviewDialogProps {
  open: boolean;
  content: string;
  notebooks: Notebook[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function InsertPreviewDialog({
  open,
  content,
  notebooks,
  onClose,
  onSuccess,
}: InsertPreviewDialogProps) {
  const [notebookId, setNotebookId] = React.useState('');
  const [pages, setPages] = React.useState<NotebookPageSummary[]>([]);
  const [pageId, setPageId] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!notebookId) return;
    let cancelled = false;
    listNotebookPages(notebookId)
      .then((list) => {
        if (cancelled) return;
        setPages(list);
        setPageId(list[0]?.id ?? '');
      })
      .catch(() => {
        if (!cancelled) setPages([]);
      });
    return () => {
      cancelled = true;
    };
  }, [notebookId]);

  const effectivePages = notebookId ? pages : [];
  const effectivePageId = notebookId ? pageId : '';

  if (!open) return null;

  const handleConfirmInsert = async () => {
    if (!notebookId || !pageId) return;
    setSaving(true);
    setError(null);
    try {
      const current = await fetchNotebookPage(notebookId, pageId);
      const existingContent = Array.isArray(current.document?.content)
        ? current.document.content
        : [];
      const nextNodes = markdownToTiptapNodes(content);
      await updatePageDocument(
        notebookId,
        pageId,
        {
          type: 'doc',
          version: current.documentVersion,
          content: [...existingContent, ...nextNodes],
        },
        current.revision,
      );
      onSuccess(`Inserted AI content into "${current.title}".`);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to insert into notebook page.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-insert-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-border bg-card p-5 text-card-foreground shadow-xl">
        <div className="flex items-center justify-between">
          <h2 id="ai-insert-title" className="text-base font-semibold">
            Insert AI Response into Notebook Page
          </h2>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="size-4" />
          </Button>
        </div>

        <p className="mt-1 text-xs text-muted-foreground">
          Existing page content is preserved. New content will be appended and saved with revision
          history and search indexing.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <span className="text-xs font-medium">Notebook</span>
            <Select
              ariaLabel="Destination notebook"
              value={notebookId}
              placeholder="Select notebook…"
              onValueChange={setNotebookId}
              options={notebooks.map((n) => ({ value: n.id, label: n.title }))}
            />
          </div>
          <div className="space-y-1">
            <span className="text-xs font-medium">Page</span>
            <Select
              ariaLabel="Destination page"
              value={effectivePageId}
              placeholder="Select page…"
              onValueChange={setPageId}
              disabled={!notebookId || effectivePages.length === 0}
              options={effectivePages.map((p) => ({
                value: p.id,
                label: `#${p.pageNumber} ${p.title}`,
              }))}
            />
          </div>
        </div>

        <div className="mt-3 max-h-48 overflow-y-auto rounded-lg border border-border bg-background p-3 text-xs whitespace-pre-wrap text-foreground">
          {content}
        </div>

        {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}

        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!notebookId || !pageId || saving}
            onClick={() => void handleConfirmInsert()}
          >
            {saving ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null}
            Confirm &amp; Insert
          </Button>
        </div>
      </div>
    </div>
  );
}
