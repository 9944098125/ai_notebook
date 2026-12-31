'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Loader2, RefreshCw, ScanText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { PageObject } from '../objects/types';
import { recognizeHandwriting, type HandwritingRecognitionResult } from './api';
import { renderSelectedStrokesToPngDataUrl } from './handwriting-export';

interface HandwritingRecognitionDialogProps {
  open: boolean;
  notebookId: string;
  pageId: string;
  pageWidthMm: number;
  pageHeightMm: number;
  selectedStrokes: PageObject[];
  onClose: () => void;
  onConfirmInsert: (text: string, mode: 'keep' | 'replace', strokeIds: string[]) => Promise<void>;
}

export function HandwritingRecognitionDialog({
  open,
  notebookId,
  pageId,
  pageWidthMm,
  pageHeightMm,
  selectedStrokes,
  onClose,
  onConfirmInsert,
}: HandwritingRecognitionDialogProps) {
  const [loading, setLoading] = useState(false);
  const [inserting, setInserting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<HandwritingRecognitionResult | null>(null);
  const [editedText, setEditedText] = useState('');
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const runRecognition = useCallback(async () => {
    const strokeIds = selectedStrokes.map((s) => s.id);
    if (strokeIds.length === 0) return;

    const imageDataUrl = renderSelectedStrokesToPngDataUrl(
      selectedStrokes,
      pageWidthMm,
      pageHeightMm,
    );
    if (!imageDataUrl) {
      setError('Could not render selected handwriting strokes.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const res = await recognizeHandwriting(
        notebookId,
        pageId,
        { strokeIds, imageDataUrl },
        controller.signal,
      );
      setResult(res);
      setEditedText(res.text);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Handwriting recognition failed.');
    } finally {
      setLoading(false);
    }
  }, [notebookId, pageId, pageWidthMm, pageHeightMm, selectedStrokes]);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      return;
    }
    const timer = window.setTimeout(() => {
      void runRecognition();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [open, runRecognition]);

  const handleCopy = async () => {
    if (!editedText.trim()) return;
    try {
      await navigator.clipboard.writeText(editedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure safely.
    }
  };

  const handleConfirm = async (mode: 'keep' | 'replace') => {
    if (!editedText.trim()) return;
    setInserting(true);
    setError(null);
    try {
      await onConfirmInsert(
        editedText,
        mode,
        selectedStrokes.map((s) => s.id),
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not insert recognized text.');
    } finally {
      setInserting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!next && !inserting ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ScanText className="h-4 w-4 text-primary" />
            <span>Handwriting to Text</span>
          </DialogTitle>
          <DialogDescription>
            Review and edit the recognized text from {selectedStrokes.length} selected stroke(s)
            before inserting into your page.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-10 text-xs text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span>Recognizing selected handwriting...</span>
          </div>
        ) : error ? (
          <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
            <p>{error}</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void runRecognition()}
              className="cursor-pointer gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">Recognized Text (Editable)</span>
              <div className="flex items-center gap-2">
                {result?.confidence !== undefined ? (
                  <span className="rounded bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                    Confidence: {Math.round(result.confidence * 100)}%
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  disabled={!editedText.trim()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-border px-2 py-0.5 text-[11px] hover:bg-accent disabled:opacity-40"
                >
                  {copied ? (
                    <Check className="h-3 w-3 text-emerald-500" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <textarea
              value={editedText}
              onChange={(e) => setEditedText(e.target.value)}
              rows={5}
              placeholder="No readable text was detected. You can type or retry."
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />

            {result?.alternatives && result.alternatives.length > 0 ? (
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-muted-foreground">Alternatives</p>
                <div className="flex flex-wrap gap-1.5">
                  {result.alternatives.map((alt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setEditedText(alt.text)}
                      className="cursor-pointer rounded border border-border bg-muted/40 px-2 py-1 text-xs hover:bg-accent"
                    >
                      {alt.text}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}

        <DialogFooter className="flex flex-wrap items-center justify-between gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={inserting}
            className="cursor-pointer"
          >
            Cancel
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={loading || inserting || !editedText.trim()}
              onClick={() => void handleConfirm('replace')}
              className="cursor-pointer"
            >
              Insert &amp; Replace Strokes
            </Button>
            <Button
              type="button"
              disabled={loading || inserting || !editedText.trim()}
              onClick={() => void handleConfirm('keep')}
              className="cursor-pointer"
            >
              Insert &amp; Keep Handwriting
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
