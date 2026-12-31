'use client';

import * as React from 'react';
import { BookOpen, FileText, Folder, Info, X } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import type { Notebook } from '@/features/notebooks/types';
import { listNotebookPages } from '@/features/pages/api';
import type { NotebookPageSummary } from '@/features/pages/types';
import type { Topic } from '@/features/topics/types';
import type { AiContextSelection } from '../types';

interface ContextSelectorProps {
  topics: Topic[];
  notebooks: Notebook[];
  value: AiContextSelection;
  onChange: (next: AiContextSelection) => void;
}

export function ContextSelector({ topics, notebooks, value, onChange }: ContextSelectorProps) {
  const [selectedNotebookForPages, setSelectedNotebookForPages] = React.useState('');
  const [pagesByNotebook, setPagesByNotebook] = React.useState<
    Record<string, NotebookPageSummary[]>
  >({});
  const [showSelectedText, setShowSelectedText] = React.useState(Boolean(value.selectedText));

  const handleLoadPagesForNotebook = async (notebookId: string) => {
    setSelectedNotebookForPages(notebookId);
    if (!notebookId || pagesByNotebook[notebookId]) return;
    try {
      const pages = await listNotebookPages(notebookId);
      setPagesByNotebook((prev) => ({ ...prev, [notebookId]: pages }));
    } catch {
      // Non-fatal
    }
  };

  const addTopic = (topicId: string) => {
    if (!topicId || value.topicIds.includes(topicId)) return;
    onChange({ ...value, topicIds: [...value.topicIds, topicId] });
  };

  const addNotebook = (notebookId: string) => {
    if (!notebookId || value.notebookIds.includes(notebookId)) return;
    onChange({ ...value, notebookIds: [...value.notebookIds, notebookId] });
  };

  const addPage = (pageId: string) => {
    if (!pageId || value.pageIds.includes(pageId)) return;
    onChange({ ...value, pageIds: [...value.pageIds, pageId] });
  };

  const hasAnyContext =
    value.topicIds.length > 0 ||
    value.notebookIds.length > 0 ||
    value.pageIds.length > 0 ||
    Boolean(value.selectedText?.trim());

  const currentPages = selectedNotebookForPages
    ? (pagesByNotebook[selectedNotebookForPages] ?? [])
    : [];

  return (
    <div className="space-y-3 rounded-xl border border-border/80 bg-card/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <span>Explicit Context Selection</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSelectedText((prev) => !prev)}
            className="cursor-pointer text-xs text-primary hover:underline"
          >
            {showSelectedText ? 'Hide text snippet' : '+ Add text snippet'}
          </button>
          {hasAnyContext ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => {
                setShowSelectedText(false);
                onChange({
                  topicIds: [],
                  notebookIds: [],
                  pageIds: [],
                  selectedText: '',
                  includeImages: false,
                });
              }}
            >
              Clear all
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Select
          ariaLabel="Add topic context"
          value=""
          placeholder="+ Add topic…"
          onValueChange={addTopic}
          options={topics.map((t) => ({ value: t.id, label: t.title }))}
          className="h-8 text-xs"
        />

        <Select
          ariaLabel="Add notebook context"
          value=""
          placeholder="+ Add notebook…"
          onValueChange={addNotebook}
          options={notebooks.map((n) => ({ value: n.id, label: n.title }))}
          className="h-8 text-xs"
        />

        <div className="flex gap-1.5">
          <Select
            ariaLabel="Pick notebook for pages"
            value={selectedNotebookForPages}
            placeholder="Pages from notebook…"
            onValueChange={(id) => void handleLoadPagesForNotebook(id)}
            options={notebooks.map((n) => ({ value: n.id, label: n.title }))}
            className="h-8 text-xs"
          />
          {selectedNotebookForPages ? (
            <Select
              ariaLabel="Add page context"
              value=""
              placeholder="+ Page"
              onValueChange={addPage}
              options={currentPages.map((p) => ({
                value: p.id,
                label: `#${p.pageNumber} ${p.title}`,
              }))}
              className="h-8 w-28 shrink-0 text-xs"
            />
          ) : null}
        </div>
      </div>

      {showSelectedText ? (
        <textarea
          rows={3}
          value={value.selectedText ?? ''}
          onChange={(e) => onChange({ ...value, selectedText: e.target.value })}
          placeholder="Paste or type specific selected text to include as AI context…"
          aria-label="Selected text context"
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-2 focus:outline-ring"
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {value.topicIds.map((id) => (
            <Badge key={id} variant="secondary" className="gap-1 text-[11px]">
              <Folder className="size-3" aria-hidden="true" />
              {topics.find((t) => t.id === id)?.title ?? 'Topic'}
              <button
                type="button"
                aria-label="Remove topic context"
                onClick={() =>
                  onChange({ ...value, topicIds: value.topicIds.filter((x) => x !== id) })
                }
                className="cursor-pointer"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
          {value.notebookIds.map((id) => (
            <Badge key={id} variant="secondary" className="gap-1 text-[11px]">
              <BookOpen className="size-3" aria-hidden="true" />
              {notebooks.find((n) => n.id === id)?.title ?? 'Notebook'}
              <button
                type="button"
                aria-label="Remove notebook context"
                onClick={() =>
                  onChange({ ...value, notebookIds: value.notebookIds.filter((x) => x !== id) })
                }
                className="cursor-pointer"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
          {value.pageIds.map((id) => {
            const found = Object.values(pagesByNotebook)
              .flat()
              .find((p) => p.id === id);
            return (
              <Badge key={id} variant="secondary" className="gap-1 text-[11px]">
                <FileText className="size-3" aria-hidden="true" />
                {found ? `Page ${found.pageNumber}: ${found.title}` : `Page ${id.slice(-4)}`}
                <button
                  type="button"
                  aria-label="Remove page context"
                  onClick={() =>
                    onChange({ ...value, pageIds: value.pageIds.filter((x) => x !== id) })
                  }
                  className="cursor-pointer"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            );
          })}
        </div>

        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-muted-foreground">
          <input
            type="checkbox"
            checked={Boolean(value.includeImages)}
            onChange={(e) => onChange({ ...value, includeImages: e.target.checked })}
            className="accent-primary"
          />
          <span>Include image captions/alt metadata</span>
        </label>
      </div>

      <p className="flex items-start gap-1.5 rounded-lg bg-muted/40 px-2.5 py-1.5 text-[11px] text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
        <span>
          {hasAnyContext
            ? 'Disclosure: Only the selected topics, notebooks, pages, or text snippet above will be sent to OpenRouter when you submit.'
            : 'No workspace context selected. Only your prompt and this conversation history will be sent to OpenRouter.'}
        </span>
      </p>
    </div>
  );
}
