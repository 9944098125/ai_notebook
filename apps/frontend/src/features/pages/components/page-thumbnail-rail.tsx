'use client';

import * as React from 'react';
import { ArrowDown, ArrowUp, GripVertical, Plus, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { NotebookPageSummary } from '../types';
import { PageSurface } from './page-surface';

interface PageThumbnailRailProps {
  pages: NotebookPageSummary[];
  activePageId: string | null;
  reordering: boolean;
  onSelectPage: (pageId: string) => void;
  onMovePage: (fromIndex: number, toIndex: number) => void;
  onAddPage: () => void;
  onCloseMobile?: () => void;
}

export function PageThumbnailRail({
  pages,
  activePageId,
  reordering,
  onSelectPage,
  onMovePage,
  onAddPage,
  onCloseMobile,
}: PageThumbnailRailProps) {
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3.5 py-3">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Pages ({pages.length})
          </h2>
          <p className="text-[11px] text-muted-foreground">Drag or use Arrow keys</p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="Add page"
            onClick={onAddPage}
          >
            <Plus className="size-4" aria-hidden="true" />
          </Button>
          {onCloseMobile ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 lg:hidden"
              aria-label="Close pages panel"
              onClick={onCloseMobile}
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>

      <ul aria-label="Notebook pages" className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {pages.map((page, index) => {
          const isActive = page.id === activePageId;
          const canMoveUp = index > 0 && !reordering;
          const canMoveDown = index < pages.length - 1 && !reordering;

          return (
            <li
              key={page.id}
              draggable={!reordering && pages.length > 1}
              onDragStart={() => setDragIndex(index)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null && dragIndex !== index) {
                  onMovePage(dragIndex, index);
                }
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
              className={cn(
                'group rounded-lg border p-2 transition-colors',
                isActive
                  ? 'border-primary bg-accent/55 ring-1 ring-primary/30'
                  : 'border-border/70 bg-background/60 hover:border-primary/40',
                dragIndex === index && 'border-dashed opacity-60',
              )}
            >
              <div className="flex items-start gap-2">
                <div className="flex flex-col items-center gap-0.5 pt-0.5">
                  <button
                    type="button"
                    disabled={reordering || pages.length <= 1}
                    aria-label={`Reorder page ${page.pageNumber} (${page.title}). Use Arrow Up and Arrow Down keys to move.`}
                    onKeyDown={(event) => {
                      if (event.key === 'ArrowUp' && canMoveUp) {
                        event.preventDefault();
                        onMovePage(index, index - 1);
                      } else if (event.key === 'ArrowDown' && canMoveDown) {
                        event.preventDefault();
                        onMovePage(index, index + 1);
                      }
                    }}
                    className="flex size-6 cursor-grab items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-35 active:cursor-grabbing"
                  >
                    <GripVertical className="size-3.5" aria-hidden="true" />
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-5"
                    aria-label={`Move page ${page.pageNumber} up`}
                    disabled={!canMoveUp}
                    onClick={() => onMovePage(index, index - 1)}
                  >
                    <ArrowUp className="size-3" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-5"
                    aria-label={`Move page ${page.pageNumber} down`}
                    disabled={!canMoveDown}
                    onClick={() => onMovePage(index, index + 1)}
                  >
                    <ArrowDown className="size-3" aria-hidden="true" />
                  </Button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSelectPage(page.id);
                    onCloseMobile?.();
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className="flex min-w-0 flex-1 flex-col gap-1.5 text-left focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <div className="mx-auto w-full max-w-[116px]">
                    <PageSurface
                      compact
                      title={page.title}
                      pageNumber={page.pageNumber}
                      widthMm={page.width}
                      heightMm={page.height}
                      backgroundType={page.backgroundType}
                      backgroundColor={page.backgroundColor}
                      showPageNumber={page.showPageNumber}
                      templateId={page.templateId}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-1 px-0.5">
                    <span className="truncate text-[11px] font-medium">{page.title}</span>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                      #{page.pageNumber}
                    </span>
                  </div>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
