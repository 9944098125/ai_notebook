import { Color } from '@tiptap/extension-color';
import { FontFamily } from '@tiptap/extension-font-family';
import { Highlight } from '@tiptap/extension-highlight';
import { Link } from '@tiptap/extension-link';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { Placeholder } from '@tiptap/extension-placeholder';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { TextAlign } from '@tiptap/extension-text-align';
import { FontSize, TextStyle } from '@tiptap/extension-text-style';
import { Underline } from '@tiptap/extension-underline';
import StarterKit from '@tiptap/starter-kit';

import { SouvenirCodeBlock } from './code-block-view';
import { FindReplaceExtension } from './find-replace-extension';
import { createMathExtensions, type MathEditRequest } from './math-extension';
import { MediaEmbed } from './media-embed-extension';
import { PageBreak } from './page-break-extension';
import { createSlashCommandExtension, type SlashCommandCallbacks } from './slash-command';

export interface CreateNotebookEditorExtensionsOptions {
  placeholder?: string;
  onEditMath?: (req: MathEditRequest) => void;
  getSlashCallbacks?: () => SlashCommandCallbacks;
}

const SouvenirTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      backgroundColor: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-bg') || null,
        renderHTML: (attributes) =>
          attributes.backgroundColor
            ? {
                'data-bg': String(attributes.backgroundColor),
                style: `background-color: ${String(attributes.backgroundColor)}`,
              }
            : {},
      },
      align: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-align') || null,
        renderHTML: (attributes) =>
          attributes.align
            ? {
                'data-align': String(attributes.align),
                style: `text-align: ${String(attributes.align)}`,
              }
            : {},
      },
    };
  },
});

const SouvenirTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      backgroundColor: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-bg') || null,
        renderHTML: (attributes) =>
          attributes.backgroundColor
            ? {
                'data-bg': String(attributes.backgroundColor),
                style: `background-color: ${String(attributes.backgroundColor)}`,
              }
            : {},
      },
      align: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-align') || null,
        renderHTML: (attributes) =>
          attributes.align
            ? {
                'data-align': String(attributes.align),
                style: `text-align: ${String(attributes.align)}`,
              }
            : {},
      },
    };
  },
});

export function createNotebookEditorExtensions(options?: CreateNotebookEditorExtensionsOptions) {
  const onEditMath = options?.onEditMath ?? (() => undefined);

  return [
    StarterKit.configure({
      heading: {
        levels: [1, 2, 3, 4],
      },
      link: false,
      underline: false,
      codeBlock: false,
    }),
    Underline,
    Link.configure({
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      HTMLAttributes: {
        rel: 'noopener noreferrer nofollow',
        target: '_blank',
      },
    }),
    TextAlign.configure({
      types: ['heading', 'paragraph'],
    }),
    TextStyle,
    Color,
    FontSize,
    FontFamily,
    Highlight.configure({
      multicolor: true,
    }),
    TaskList,
    TaskItem.configure({
      nested: true,
    }),
    Table.configure({
      resizable: true,
    }),
    TableRow,
    SouvenirTableHeader,
    SouvenirTableCell,
    SouvenirCodeBlock,
    ...createMathExtensions(onEditMath),
    MediaEmbed,
    PageBreak,
    FindReplaceExtension,
    ...(options?.getSlashCallbacks ? [createSlashCommandExtension(options.getSlashCallbacks)] : []),
    Placeholder.configure({
      placeholder: options?.placeholder ?? 'Click here and start writing… (type / for commands)',
    }),
  ];
}
