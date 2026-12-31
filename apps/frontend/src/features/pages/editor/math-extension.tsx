'use client';

import React, { useMemo, useState } from 'react';
import { BlockMath, InlineMath } from '@tiptap/extension-mathematics';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import katex from 'katex';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface MathEditRequest {
  mode: 'inline' | 'block';
  latex: string;
  pos?: number;
}

const MATH_QUICK_SYMBOLS = [
  { label: 'a/b', snippet: '\\frac{a}{b}' },
  { label: '√x', snippet: '\\sqrt{x}' },
  { label: 'x²', snippet: 'x^{2}' },
  { label: '∑', snippet: '\\sum_{i=1}^{n} x_i' },
  { label: '∫', snippet: '\\int_{a}^{b} f(x)\\,dx' },
  { label: 'α', snippet: '\\alpha' },
  { label: 'β', snippet: '\\beta' },
  { label: '≤', snippet: '\\leq' },
  { label: '≠', snippet: '\\neq' },
] as const;

export function createMathExtensions(onEditMath: (req: MathEditRequest) => void) {
  const katexOptions = {
    throwOnError: false,
    strict: false,
    trust: false,
  };

  return [
    InlineMath.configure({
      katexOptions,
      onClick: (node: ProseMirrorNode, pos: number) => {
        const latex = typeof node.attrs.latex === 'string' ? node.attrs.latex : '';
        onEditMath({ mode: 'inline', latex, pos });
      },
    }),
    BlockMath.configure({
      katexOptions,
      onClick: (node: ProseMirrorNode, pos: number) => {
        const latex = typeof node.attrs.latex === 'string' ? node.attrs.latex : '';
        onEditMath({ mode: 'block', latex, pos });
      },
    }),
  ];
}

interface MathEditorDialogProps {
  open: boolean;
  mode: 'inline' | 'block';
  initialLatex: string;
  isEditingExisting: boolean;
  onClose: () => void;
  onSubmit: (latex: string) => void;
}

export function MathEditorDialog({
  open,
  mode,
  initialLatex,
  isEditingExisting,
  onClose,
  onSubmit,
}: MathEditorDialogProps) {
  const [latex, setLatex] = useState(initialLatex);

  const renderedPreview = useMemo(() => {
    if (!latex.trim()) {
      return { html: '', error: false };
    }
    try {
      const html = katex.renderToString(latex, {
        displayMode: mode === 'block',
        throwOnError: false,
        strict: false,
        trust: false,
      });
      return { html, error: false };
    } catch {
      return { html: '', error: true };
    }
  }, [latex, mode]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = latex.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => (!nextOpen ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditingExisting ? 'Edit' : 'Insert'}{' '}
            {mode === 'block' ? 'Block Equation' : 'Inline Equation'}
          </DialogTitle>
          <DialogDescription>Enter LaTeX syntax. Rendered safely with KaTeX.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {MATH_QUICK_SYMBOLS.map((sym) => (
              <button
                key={sym.label}
                type="button"
                onClick={() => setLatex((prev) => (prev ? `${prev} ${sym.snippet}` : sym.snippet))}
                className="cursor-pointer rounded-md border border-border/70 bg-muted/40 px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                {sym.label}
              </button>
            ))}
          </div>

          <textarea
            value={latex}
            onChange={(e) => setLatex(e.target.value)}
            rows={mode === 'block' ? 4 : 2}
            maxLength={2000}
            autoFocus
            placeholder={mode === 'block' ? 'E = mc^2' : 'a^2 + b^2 = c^2'}
            className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />

          <div className="min-h-[60px] rounded-md border border-border/70 bg-muted/30 p-3 text-center">
            <p className="mb-1 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Preview
            </p>
            {renderedPreview.html ? (
              <div
                className="overflow-x-auto text-foreground"
                // KaTeX runs with trust: false (no raw HTML/script execution)
                dangerouslySetInnerHTML={{ __html: renderedPreview.html }}
              />
            ) : (
              <p className="text-xs text-muted-foreground">
                {renderedPreview.error
                  ? 'Invalid LaTeX expression.'
                  : 'Type LaTeX above to preview.'}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} className="cursor-pointer">
              Cancel
            </Button>
            <Button type="submit" disabled={!latex.trim()} className="cursor-pointer">
              {isEditingExisting ? 'Update equation' : 'Insert equation'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
