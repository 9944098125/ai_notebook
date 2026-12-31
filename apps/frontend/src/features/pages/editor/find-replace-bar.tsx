'use client';

import React, { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { ChevronDown, ChevronUp, Loader2, Replace, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { searchNotebookPages } from '../api';
import type { NotebookPageSearchMatch } from '../types';
import { findReplacePluginKey } from './find-replace-extension';

interface FindReplaceBarProps {
  open: boolean;
  notebookId: string;
  editor: Editor | null;
  onClose: () => void;
  onSelectPage: (pageId: string) => void;
}

export function FindReplaceBar({
  open,
  notebookId,
  editor,
  onClose,
  onSelectPage,
}: FindReplaceBarProps) {
  const [scope, setScope] = useState<'page' | 'notebook'>('page');
  const [searchTerm, setSearchTerm] = useState('');
  const [replaceTerm, setReplaceTerm] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);

  const [matchSummary, setMatchSummary] = useState({ current: 0, total: 0 });
  const [notebookMatches, setNotebookMatches] = useState<NotebookPageSearchMatch[]>([]);
  const [searchingNotebook, setSearchingNotebook] = useState(false);

  const syncMatchSummary = (ed: Editor) => {
    const pluginState = findReplacePluginKey.getState(ed.state);
    if (!pluginState || pluginState.matches.length === 0) {
      setMatchSummary({ current: 0, total: 0 });
    } else {
      setMatchSummary({
        current: pluginState.activeIndex + 1,
        total: pluginState.matches.length,
      });
    }
  };

  useEffect(() => {
    if (!editor) return;
    if (!open) {
      editor.commands.clearFindQuery();
      return;
    }
    editor.commands.setFindQuery(searchTerm, caseSensitive);
    const raf = window.requestAnimationFrame(() => syncMatchSummary(editor));
    return () => window.cancelAnimationFrame(raf);
  }, [open, searchTerm, caseSensitive, editor]);

  useEffect(() => {
    if (!open || scope !== 'notebook') return;
    const trimmed = searchTerm.trim();
    if (!trimmed) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingNotebook(true);
      try {
        const res = await searchNotebookPages(notebookId, trimmed, caseSensitive);
        if (!cancelled) {
          setNotebookMatches(res.matches);
        }
      } catch {
        if (!cancelled) {
          setNotebookMatches([]);
        }
      } finally {
        if (!cancelled) {
          setSearchingNotebook(false);
        }
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, scope, notebookId, searchTerm, caseSensitive]);

  const visibleNotebookMatches = searchTerm.trim() ? notebookMatches : [];

  if (!open) return null;

  return (
    <div className="border-b border-border/70 bg-muted/30 px-3 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-md border border-border bg-background p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setScope('page')}
            className={`cursor-pointer rounded px-2 py-0.5 font-medium transition-colors ${
              scope === 'page' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
            }`}
          >
            This Page
          </button>
          <button
            type="button"
            onClick={() => setScope('notebook')}
            className={`cursor-pointer rounded px-2 py-0.5 font-medium transition-colors ${
              scope === 'notebook' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'
            }`}
          >
            All Pages
          </button>
        </div>

        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && scope === 'page' && editor) {
                e.preventDefault();
                if (e.shiftKey) {
                  editor.commands.prevFindMatch();
                } else {
                  editor.commands.nextFindMatch();
                }
                syncMatchSummary(editor);
              }
              if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder={scope === 'page' ? 'Find in page...' : 'Search across notebook pages...'}
            className="w-full rounded-md border border-input bg-background py-1 pl-7 pr-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            autoFocus
          />
        </div>

        <button
          type="button"
          onClick={() => setCaseSensitive((prev) => !prev)}
          className={`cursor-pointer rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
            caseSensitive
              ? 'border-primary bg-primary/15 text-primary'
              : 'border-border bg-background text-muted-foreground hover:text-foreground'
          }`}
          title="Match case"
        >
          Aa
        </button>

        {scope === 'page' ? (
          <>
            <span className="min-w-[52px] text-center text-[11px] text-muted-foreground">
              {matchSummary.total > 0 ? `${matchSummary.current} / ${matchSummary.total}` : '0 / 0'}
            </span>

            <div className="flex items-center gap-0.5">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7 cursor-pointer"
                disabled={!editor || matchSummary.total === 0}
                onClick={() => {
                  if (!editor) return;
                  editor.commands.prevFindMatch();
                  syncMatchSummary(editor);
                }}
                title="Previous match"
              >
                <ChevronUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-7 w-7 cursor-pointer"
                disabled={!editor || matchSummary.total === 0}
                onClick={() => {
                  if (!editor) return;
                  editor.commands.nextFindMatch();
                  syncMatchSummary(editor);
                }}
                title="Next match"
              >
                <ChevronDown className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="relative min-w-[140px] max-w-[200px]">
              <Replace className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                value={replaceTerm}
                onChange={(e) => setReplaceTerm(e.target.value)}
                placeholder="Replace with..."
                className="w-full rounded-md border border-input bg-background py-1 pl-7 pr-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-7 cursor-pointer px-2 text-xs"
              disabled={!editor || matchSummary.total === 0}
              onClick={() => {
                if (!editor) return;
                editor.commands.replaceCurrentMatch(replaceTerm);
                syncMatchSummary(editor);
              }}
            >
              Replace
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-7 cursor-pointer px-2 text-xs"
              disabled={!editor || matchSummary.total === 0}
              onClick={() => {
                if (!editor) return;
                editor.commands.replaceAllMatches(replaceTerm);
                syncMatchSummary(editor);
              }}
            >
              Replace All
            </Button>
          </>
        ) : null}

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="ml-auto h-7 w-7 cursor-pointer"
          onClick={onClose}
          title="Close Find & Replace"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      {scope === 'notebook' && searchTerm.trim() ? (
        <div className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-md border border-border/70 bg-background p-1.5">
          {searchingNotebook ? (
            <div className="flex items-center gap-2 px-2 py-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Searching notebook...
            </div>
          ) : visibleNotebookMatches.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">
              No matches across notebook pages.
            </p>
          ) : (
            visibleNotebookMatches.map((m) => (
              <button
                key={m.pageId}
                type="button"
                onClick={() => onSelectPage(m.pageId)}
                className="flex w-full cursor-pointer items-start justify-between gap-3 rounded px-2 py-1.5 text-left transition-colors hover:bg-muted"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-foreground">
                    Page {m.pageNumber}: {m.title}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">{m.snippet}</p>
                </div>
                <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                  {m.matchCount} {m.matchCount === 1 ? 'match' : 'matches'}
                </span>
              </button>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
