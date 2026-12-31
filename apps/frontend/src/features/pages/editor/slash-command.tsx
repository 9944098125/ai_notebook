'use client';

import React, { useImperativeHandle, useState } from 'react';
import { Extension, ReactRenderer, type Editor, type Range } from '@tiptap/react';
import Suggestion, { type SuggestionOptions, type SuggestionProps } from '@tiptap/suggestion';
import {
  Blocks,
  CheckSquare,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Scissors,
  Sigma,
  Table2,
} from 'lucide-react';

export interface SlashCommandCallbacks {
  onInsertInlineMath: () => void;
  onInsertBlockMath: () => void;
  onInsertMedia: () => void;
  onOpenReusableBlocks: () => void;
}

export interface SlashCommandItem {
  id: string;
  title: string;
  description: string;
  keywords: string[];
  icon: React.ComponentType<{ className?: string }>;
  run: (editor: Editor, range: Range, callbacks: SlashCommandCallbacks) => void;
}

export const SLASH_COMMAND_ITEMS: SlashCommandItem[] = [
  {
    id: 'paragraph',
    title: 'Text',
    description: 'Plain paragraph block',
    keywords: ['text', 'paragraph', 'p'],
    icon: Pilcrow,
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).setParagraph().run();
    },
  },
  {
    id: 'heading1',
    title: 'Heading 1',
    description: 'Large section heading',
    keywords: ['h1', 'heading', 'title'],
    icon: Heading1,
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run();
    },
  },
  {
    id: 'heading2',
    title: 'Heading 2',
    description: 'Medium section heading',
    keywords: ['h2', 'heading', 'subtitle'],
    icon: Heading2,
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run();
    },
  },
  {
    id: 'heading3',
    title: 'Heading 3',
    description: 'Compact subsection heading',
    keywords: ['h3', 'heading'],
    icon: Heading3,
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run();
    },
  },
  {
    id: 'bulletList',
    title: 'Bullet List',
    description: 'Unordered list of items',
    keywords: ['ul', 'bullet', 'list'],
    icon: List,
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).toggleBulletList().run();
    },
  },
  {
    id: 'orderedList',
    title: 'Numbered List',
    description: 'Ordered numbered steps',
    keywords: ['ol', 'numbered', 'ordered', 'list'],
    icon: ListOrdered,
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).toggleOrderedList().run();
    },
  },
  {
    id: 'taskList',
    title: 'Checklist',
    description: 'Interactive to-do task list',
    keywords: ['todo', 'task', 'checklist', 'checkbox'],
    icon: CheckSquare,
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).toggleTaskList().run();
    },
  },
  {
    id: 'blockquote',
    title: 'Quote',
    description: 'Highlighted blockquote',
    keywords: ['quote', 'blockquote', 'callout'],
    icon: Quote,
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).toggleBlockquote().run();
    },
  },
  {
    id: 'divider',
    title: 'Divider',
    description: 'Horizontal separator line',
    keywords: ['hr', 'divider', 'line', 'separator'],
    icon: Minus,
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).setHorizontalRule().run();
    },
  },
  {
    id: 'table',
    title: 'Table',
    description: 'Insert a 3×3 editable table',
    keywords: ['table', 'grid', 'rows', 'columns'],
    icon: Table2,
    run: (editor, range) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run();
    },
  },
  {
    id: 'codeBlock',
    title: 'Code Block',
    description: 'Syntax-highlighted code snippet',
    keywords: ['code', 'snippet', 'pre', 'programming'],
    icon: Code2,
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).setCodeBlock().run();
    },
  },
  {
    id: 'inlineMath',
    title: 'Inline Equation',
    description: 'KaTeX inline math formula',
    keywords: ['math', 'equation', 'latex', 'inline', 'katex'],
    icon: Sigma,
    run: (editor, range, callbacks) => {
      editor.chain().focus().deleteRange(range).run();
      callbacks.onInsertInlineMath();
    },
  },
  {
    id: 'blockMath',
    title: 'Block Equation',
    description: 'Centered display math formula',
    keywords: ['math', 'equation', 'latex', 'block', 'formula'],
    icon: Sigma,
    run: (editor, range, callbacks) => {
      editor.chain().focus().deleteRange(range).run();
      callbacks.onInsertBlockMath();
    },
  },
  {
    id: 'mediaEmbed',
    title: 'Embedded Image',
    description: 'Upload and embed an image asset',
    keywords: ['image', 'media', 'photo', 'upload', 'picture'],
    icon: ImagePlus,
    run: (editor, range, callbacks) => {
      editor.chain().focus().deleteRange(range).run();
      callbacks.onInsertMedia();
    },
  },
  {
    id: 'pageBreak',
    title: 'Page Break',
    description: 'Insert a visual page break marker',
    keywords: ['page', 'break', 'split'],
    icon: Scissors,
    run: (editor, range) => {
      editor.chain().focus().deleteRange(range).insertPageBreak().run();
    },
  },
  {
    id: 'reusableBlocks',
    title: 'Reusable Blocks',
    description: 'Insert a saved reusable snippet',
    keywords: ['reusable', 'template', 'snippet', 'block'],
    icon: Blocks,
    run: (editor, range, callbacks) => {
      editor.chain().focus().deleteRange(range).run();
      callbacks.onOpenReusableBlocks();
    },
  },
];

export function filterSlashCommandItems(query: string): SlashCommandItem[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return SLASH_COMMAND_ITEMS;
  return SLASH_COMMAND_ITEMS.filter(
    (item) =>
      item.title.toLowerCase().includes(normalized) ||
      item.description.toLowerCase().includes(normalized) ||
      item.keywords.some((kw) => kw.includes(normalized)),
  );
}

interface SlashCommandMenuHandle {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

interface SlashCommandMenuProps {
  items: SlashCommandItem[];
  command: (item: SlashCommandItem) => void;
}

const SlashCommandMenu = React.forwardRef<SlashCommandMenuHandle, SlashCommandMenuProps>(
  ({ items, command }, ref) => {
    const [selectedIndex, setSelectedIndex] = useState(0);

    const safeIndex = items.length > 0 ? Math.min(selectedIndex, items.length - 1) : 0;

    useImperativeHandle(ref, () => ({
      onKeyDown: (event: KeyboardEvent) => {
        if (items.length === 0) return false;
        if (event.key === 'ArrowUp') {
          setSelectedIndex((prev) => (prev - 1 + items.length) % items.length);
          return true;
        }
        if (event.key === 'ArrowDown') {
          setSelectedIndex((prev) => (prev + 1) % items.length);
          return true;
        }
        if (event.key === 'Enter') {
          const item = items[safeIndex];
          if (item) {
            command(item);
          }
          return true;
        }
        return false;
      },
    }));

    return (
      <div
        role="listbox"
        aria-label="Slash commands"
        className="w-72 max-h-80 overflow-y-auto rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-xl"
      >
        {items.length === 0 ? (
          <div className="px-2.5 py-2 text-xs text-muted-foreground">No matching commands</div>
        ) : (
          items.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === safeIndex;
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => command(item)}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left transition-colors ${
                  active ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/60'
                }`}
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border/60 bg-background text-muted-foreground">
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium">{item.title}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {item.description}
                  </span>
                </span>
              </button>
            );
          })
        )}
      </div>
    );
  },
);
SlashCommandMenu.displayName = 'SlashCommandMenu';

export function createSlashCommandExtension(getCallbacks: () => SlashCommandCallbacks) {
  return Extension.create({
    name: 'souvenirSlashCommand',

    addProseMirrorPlugins() {
      const suggestionConfig: Omit<SuggestionOptions<SlashCommandItem>, 'editor'> = {
        char: '/',
        startOfLine: false,
        items: ({ query }) => filterSlashCommandItems(query),
        command: ({ editor, range, props }) => {
          props.run(editor, range, getCallbacks());
        },
        render: () => {
          let component: ReactRenderer<SlashCommandMenuHandle, SlashCommandMenuProps> | null = null;
          let container: HTMLDivElement | null = null;

          const updatePosition = (clientRect?: (() => DOMRect | null) | null) => {
            if (!container || !clientRect) return;
            const rect = clientRect();
            if (!rect) return;
            const menuWidth = 288;
            const menuMaxHeight = 320;
            const margin = 12;
            const left = Math.max(
              margin,
              Math.min(rect.left, window.innerWidth - menuWidth - margin),
            );
            const fitsBelow = rect.bottom + menuMaxHeight + margin <= window.innerHeight;
            const top = fitsBelow
              ? rect.bottom + 6
              : Math.max(margin, rect.top - menuMaxHeight - 6);
            container.style.left = `${left}px`;
            container.style.top = `${top}px`;
          };

          return {
            onStart: (props: SuggestionProps<SlashCommandItem>) => {
              component = new ReactRenderer(SlashCommandMenu, {
                props: {
                  items: props.items,
                  command: props.command,
                },
                editor: props.editor,
              });

              container = document.createElement('div');
              container.style.position = 'fixed';
              container.style.zIndex = '60';
              container.appendChild(component.element);
              document.body.appendChild(container);
              updatePosition(props.clientRect);
            },
            onUpdate: (props: SuggestionProps<SlashCommandItem>) => {
              component?.updateProps({
                items: props.items,
                command: props.command,
              });
              updatePosition(props.clientRect);
            },
            onKeyDown: (props) => {
              if (props.event.key === 'Escape') {
                container?.remove();
                component?.destroy();
                container = null;
                component = null;
                return true;
              }
              return component?.ref?.onKeyDown(props.event) ?? false;
            },
            onExit: () => {
              container?.remove();
              component?.destroy();
              container = null;
              component = null;
            },
          };
        },
      };

      return [
        Suggestion({
          editor: this.editor,
          ...suggestionConfig,
        }),
      ];
    },
  });
}
