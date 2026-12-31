'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { Blocks, Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  createReusableBlock,
  deleteReusableBlock,
  fetchReusableBlock,
  listReusableBlocks,
  updateReusableBlock,
} from './api';
import type { ReusableBlockSummary } from './types';

interface ReusableBlocksDialogProps {
  open: boolean;
  editor: Editor | null;
  onClose: () => void;
}

export function extractSelectionBlocks(editor: Editor): Record<string, unknown>[] {
  const { selection } = editor.state;
  if (selection.empty) return [];
  const sliceJson = selection.content().toJSON() as { content?: Record<string, unknown>[] } | null;
  if (!sliceJson || !Array.isArray(sliceJson.content)) return [];
  return sliceJson.content;
}

export function ReusableBlocksDialog({ open, editor, onClose }: ReusableBlocksDialogProps) {
  const [blocks, setBlocks] = useState<ReusableBlockSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadBlocks = useCallback(async (query: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await listReusableBlocks(query);
      setBlocks(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reusable blocks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      void loadBlocks(search);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [open, search, loadBlocks]);

  const selectionBlocks = editor ? extractSelectionBlocks(editor) : [];
  const hasSelection = selectionBlocks.length > 0;

  const handleSaveSelection = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editor || !hasSelection || !newName.trim()) return;

    setSaving(true);
    setError(null);
    try {
      await createReusableBlock({
        name: newName.trim(),
        description: newDescription.trim(),
        content: selectionBlocks,
      });
      setNewName('');
      setNewDescription('');
      await loadBlocks(search);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save reusable block.');
    } finally {
      setSaving(false);
    }
  };

  const handleInsert = async (blockId: string) => {
    if (!editor) return;
    setBusyId(blockId);
    setError(null);
    try {
      const full = await fetchReusableBlock(blockId);
      editor.chain().focus().insertContent(full.content).run();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to insert reusable block.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRename = async (blockId: string) => {
    if (!editingName.trim()) return;
    setBusyId(blockId);
    setError(null);
    try {
      const updated = await updateReusableBlock(blockId, { name: editingName.trim() });
      setBlocks((prev) => prev.map((b) => (b.id === blockId ? updated : b)));
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rename reusable block.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (blockId: string) => {
    setBusyId(blockId);
    setError(null);
    try {
      await deleteReusableBlock(blockId);
      setBlocks((prev) => prev.filter((b) => b.id !== blockId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete reusable block.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (!nextOpen ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Blocks className="h-4 w-4 text-primary" />
            <span>Reusable Blocks</span>
          </DialogTitle>
          <DialogDescription>
            Save selected content as a reusable snippet or insert an independent copy into this
            page.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSaveSelection}
          className="space-y-2 rounded-lg border border-border/70 bg-muted/30 p-3"
        >
          <p className="text-xs font-medium text-foreground">
            {hasSelection
              ? 'Save current editor selection as reusable block'
              : 'Select text or blocks in the editor to save a new reusable block'}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              disabled={!hasSelection || saving}
              maxLength={80}
              placeholder="Block name (e.g. Lecture Summary)"
              className="flex-1 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
            />
            <input
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              disabled={!hasSelection || saving}
              maxLength={160}
              placeholder="Optional description"
              className="flex-1 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
            />
            <Button
              type="submit"
              size="sm"
              disabled={!hasSelection || !newName.trim() || saving}
              className="cursor-pointer gap-1"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>Save</span>
            </Button>
          </div>
        </form>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved blocks..."
            className="w-full rounded-md border border-input bg-background py-1.5 pl-8 pr-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>

        {error ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
            {error}
          </p>
        ) : null}

        <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {loading ? (
            <div className="flex items-center justify-center py-6 text-xs text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading reusable blocks...
            </div>
          ) : blocks.length === 0 ? (
            <div className="rounded-md border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
              No reusable blocks found.
            </div>
          ) : (
            blocks.map((block) => (
              <div
                key={block.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background p-2.5"
              >
                <div className="min-w-0 flex-1">
                  {editingId === block.id ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void handleRename(block.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="flex-1 rounded border border-input bg-background px-2 py-1 text-xs"
                        autoFocus
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void handleRename(block.id)}
                        disabled={busyId === block.id}
                        className="h-7 cursor-pointer px-2 text-xs"
                      >
                        Save
                      </Button>
                    </div>
                  ) : (
                    <>
                      <p className="truncate text-xs font-medium text-foreground">{block.name}</p>
                      {block.description ? (
                        <p className="truncate text-[11px] text-muted-foreground">
                          {block.description}
                        </p>
                      ) : null}
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busyId === block.id || !editor}
                    onClick={() => void handleInsert(block.id)}
                    className="h-7 cursor-pointer px-2.5 text-xs"
                  >
                    Insert
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(block.id);
                      setEditingName(block.name);
                    }}
                    className="cursor-pointer rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    title="Rename block"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(block.id)}
                    disabled={busyId === block.id}
                    className="cursor-pointer rounded p-1.5 text-destructive hover:bg-destructive/10 disabled:opacity-50"
                    title="Delete block"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
