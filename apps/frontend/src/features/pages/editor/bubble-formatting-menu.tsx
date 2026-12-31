'use client';

import React, { useState } from 'react';
import type { Editor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import {
  Bold,
  Code,
  Highlighter,
  Italic,
  Link2,
  Palette,
  RemoveFormatting,
  Strikethrough,
  Underline,
} from 'lucide-react';
import { Tooltip } from '@/components/ui/tooltip';

interface BubbleFormattingMenuProps {
  editor: Editor;
  onRequestLink: () => void;
}

const BUBBLE_TEXT_COLORS = [
  { label: 'Default', value: '' },
  { label: 'Ink', value: '#1e293b' },
  { label: 'Blue', value: '#2563eb' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Rose', value: '#e11d48' },
] as const;

const BUBBLE_HIGHLIGHTS = [
  { label: 'None', value: '' },
  { label: 'Yellow', value: '#fef08a' },
  { label: 'Green', value: '#bbf7d0' },
  { label: 'Blue', value: '#bfdbfe' },
  { label: 'Pink', value: '#fbcfe8' },
] as const;

export function BubbleFormattingMenu({ editor, onRequestLink }: BubbleFormattingMenuProps) {
  const [openPalette, setOpenPalette] = useState<'color' | 'highlight' | null>(null);

  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ editor: ed, state }) => {
        if (!ed.isEditable) return false;
        const { from, to } = state.selection;
        if (from === to) return false;
        if (ed.isActive('codeBlock') || ed.isActive('mediaEmbed') || ed.isActive('pageBreak')) {
          return false;
        }
        return true;
      }}
      className="z-40 flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
    >
      <Tooltip content="Bold">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={`cursor-pointer rounded p-1.5 text-xs transition-colors ${
            editor.isActive('bold') ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/60'
          }`}
          aria-label="Bold"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
      </Tooltip>

      <Tooltip content="Italic">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={`cursor-pointer rounded p-1.5 text-xs transition-colors ${
            editor.isActive('italic') ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/60'
          }`}
          aria-label="Italic"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
      </Tooltip>

      <Tooltip content="Underline">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          className={`cursor-pointer rounded p-1.5 text-xs transition-colors ${
            editor.isActive('underline') ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/60'
          }`}
          aria-label="Underline"
        >
          <Underline className="h-3.5 w-3.5" />
        </button>
      </Tooltip>

      <Tooltip content="Strikethrough">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleStrike().run()}
          className={`cursor-pointer rounded p-1.5 text-xs transition-colors ${
            editor.isActive('strike') ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/60'
          }`}
          aria-label="Strikethrough"
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </button>
      </Tooltip>

      <Tooltip content="Inline code">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleCode().run()}
          className={`cursor-pointer rounded p-1.5 text-xs transition-colors ${
            editor.isActive('code') ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/60'
          }`}
          aria-label="Inline code"
        >
          <Code className="h-3.5 w-3.5" />
        </button>
      </Tooltip>

      <div className="mx-0.5 h-4 w-px bg-border" />

      <div className="relative">
        <Tooltip content="Text color">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOpenPalette((prev) => (prev === 'color' ? null : 'color'))}
            className="cursor-pointer rounded p-1.5 text-xs hover:bg-accent/60"
            aria-label="Text color"
          >
            <Palette className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        {openPalette === 'color' ? (
          <div className="absolute left-0 top-full z-50 mt-1 flex items-center gap-1 rounded-md border border-border bg-popover p-1.5 shadow-md">
            {BUBBLE_TEXT_COLORS.map((c) => (
              <Tooltip key={c.label} content={c.label}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (c.value) {
                      editor.chain().focus().setColor(c.value).run();
                    } else {
                      editor.chain().focus().unsetColor().run();
                    }
                    setOpenPalette(null);
                  }}
                  aria-label={`Text color ${c.label}`}
                  className="h-5 w-5 cursor-pointer rounded-full border border-border"
                  style={{ backgroundColor: c.value || 'transparent' }}
                />
              </Tooltip>
            ))}
          </div>
        ) : null}
      </div>

      <div className="relative">
        <Tooltip content="Highlight">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOpenPalette((prev) => (prev === 'highlight' ? null : 'highlight'))}
            className="cursor-pointer rounded p-1.5 text-xs hover:bg-accent/60"
            aria-label="Highlight"
          >
            <Highlighter className="h-3.5 w-3.5" />
          </button>
        </Tooltip>
        {openPalette === 'highlight' ? (
          <div className="absolute left-0 top-full z-50 mt-1 flex items-center gap-1 rounded-md border border-border bg-popover p-1.5 shadow-md">
            {BUBBLE_HIGHLIGHTS.map((h) => (
              <Tooltip key={h.label} content={h.label}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (h.value) {
                      editor.chain().focus().setHighlight({ color: h.value }).run();
                    } else {
                      editor.chain().focus().unsetHighlight().run();
                    }
                    setOpenPalette(null);
                  }}
                  aria-label={`Highlight ${h.label}`}
                  className="h-5 w-5 cursor-pointer rounded border border-border"
                  style={{ backgroundColor: h.value || 'transparent' }}
                />
              </Tooltip>
            ))}
          </div>
        ) : null}
      </div>

      <Tooltip content="Insert or edit link">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onRequestLink}
          className={`cursor-pointer rounded p-1.5 text-xs transition-colors ${
            editor.isActive('link') ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/60'
          }`}
          aria-label="Insert or edit link"
        >
          <Link2 className="h-3.5 w-3.5" />
        </button>
      </Tooltip>

      <Tooltip content="Clear formatting">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().unsetAllMarks().run()}
          className="cursor-pointer rounded p-1.5 text-xs hover:bg-accent/60"
          aria-label="Clear formatting"
        >
          <RemoveFormatting className="h-3.5 w-3.5" />
        </button>
      </Tooltip>
    </BubbleMenu>
  );
}
