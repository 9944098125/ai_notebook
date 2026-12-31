'use client';

import * as React from 'react';
import type { Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Blocks,
  Bold,
  CheckSquare,
  Code,
  Code2,
  Columns,
  Highlighter,
  ImagePlus,
  Images,
  Indent,
  Italic,
  Link2,
  List,
  ListOrdered,
  Merge,
  Minus,
  MoreHorizontal,
  Outdent,
  Palette,
  Quote,
  Redo2,
  RemoveFormatting,
  Rows,
  Scissors,
  Search,
  Sigma,
  Split,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  Undo2,
} from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select } from '@/components/ui/select';
import { Tooltip } from '@/components/ui/tooltip';
import type { ToolbarBehaviorOption } from '@/features/settings/types';
import { cn } from '@/lib/utils';
import { LinkDialog } from './link-popover';
import {
  EDITOR_FONT_FAMILIES,
  EDITOR_FONT_SIZES,
  EDITOR_HIGHLIGHT_COLORS,
  EDITOR_TEXT_COLORS,
} from './utils';

interface EditorToolbarProps {
  editor: Editor | null;
  toolbarBehavior?: ToolbarBehaviorOption;
  findReplaceOpen?: boolean;
  onToggleFindReplace?: () => void;
  onOpenMathDialog?: (mode: 'inline' | 'block') => void;
  onOpenMediaUpload?: () => void;
  onOpenAssetLibrary?: () => void;
  onOpenReusableBlocks?: () => void;
}

interface ToolbarBtnProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function ToolbarBtn({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: ToolbarBtnProps) {
  return (
    <Tooltip content={label}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onClick}
        className={cn(
          'inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-xs transition-colors focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-35',
          active
            ? 'bg-primary text-primary-foreground'
            : 'text-foreground/80 hover:bg-accent hover:text-accent-foreground',
        )}
      >
        {children}
      </button>
    </Tooltip>
  );
}

function Divider() {
  return <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-border/80" />;
}

export function EditorToolbar({
  editor,
  toolbarBehavior = 'fixed',
  findReplaceOpen = false,
  onToggleFindReplace,
  onOpenMathDialog,
  onOpenMediaUpload,
  onOpenAssetLibrary,
  onOpenReusableBlocks,
}: EditorToolbarProps) {
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [colorOpen, setColorOpen] = React.useState(false);
  const [tableRows, setTableRows] = React.useState(3);
  const [tableCols, setTableCols] = React.useState(3);
  const [highlightOpen, setHighlightOpen] = React.useState(false);
  const [, setTick] = React.useState(0);
  const isMinimal = toolbarBehavior === 'minimal';
  const isFloating = toolbarBehavior === 'floating';

  // Subscribe cleanly to selection/transaction changes so active states stay synced.
  React.useEffect(() => {
    if (!editor) return;
    const onUpdate = () => setTick((t) => t + 1);
    editor.on('selectionUpdate', onUpdate);
    editor.on('transaction', onUpdate);
    return () => {
      editor.off('selectionUpdate', onUpdate);
      editor.off('transaction', onUpdate);
    };
  }, [editor]);

  if (!editor) {
    return (
      <div className="flex h-10 items-center border-b border-border/70 bg-muted/20 px-3 text-xs text-muted-foreground">
        Initializing editor…
      </div>
    );
  }

  const currentHeadingValue = editor.isActive('heading', { level: 1 })
    ? 'h1'
    : editor.isActive('heading', { level: 2 })
      ? 'h2'
      : editor.isActive('heading', { level: 3 })
        ? 'h3'
        : editor.isActive('heading', { level: 4 })
          ? 'h4'
          : 'p';

  const textStyleAttrs = editor.getAttributes('textStyle') as {
    color?: string;
    fontSize?: string;
    fontFamily?: string;
  };
  const linkAttrs = editor.getAttributes('link') as { href?: string };
  const inTable = editor.isActive('table');

  const handleHeadingChange = (value: string) => {
    const chain = editor.chain().focus();
    if (value === 'p') {
      chain.setParagraph().run();
    } else {
      const level = Number(value.slice(1)) as 1 | 2 | 3 | 4;
      chain.toggleHeading({ level }).run();
    }
  };

  return (
    <>
      <div
        role="toolbar"
        aria-label="Text formatting toolbar"
        data-toolbar-behavior={toolbarBehavior}
        className={cn(
          'flex flex-wrap items-center gap-1 bg-card/95 px-2.5 py-1.5 backdrop-blur-xs',
          isFloating
            ? 'mx-3 mt-3 rounded-lg border border-border/80 shadow-md sm:mx-6'
            : 'sticky top-0 z-20 border-b border-border/70',
        )}
      >
        {/* History */}
        <ToolbarBtn
          label="Undo (Ctrl/Cmd+Z)"
          disabled={!editor.can().undo()}
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo2 className="size-3.5" aria-hidden="true" />
        </ToolbarBtn>
        <ToolbarBtn
          label="Redo (Ctrl/Cmd+Shift+Z)"
          disabled={!editor.can().redo()}
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo2 className="size-3.5" aria-hidden="true" />
        </ToolbarBtn>

        <Divider />

        {/* Block style */}
        <div className="shrink-0">
          <Select
            ariaLabel="Paragraph style"
            tooltip="Paragraph style"
            value={currentHeadingValue}
            onValueChange={handleHeadingChange}
            preserveEditorFocus
            options={[
              { value: 'p', label: 'Paragraph' },
              { value: 'h1', label: 'Heading 1' },
              { value: 'h2', label: 'Heading 2' },
              { value: 'h3', label: 'Heading 3' },
              { value: 'h4', label: 'Heading 4' },
            ]}
            className="h-7 w-[118px] px-2 text-xs"
            contentClassName="min-w-[140px]"
          />
        </div>

        {/* Font size & family (shown lg+/xl+ when not in minimal mode; always available in More menu) */}
        <div className={cn('hidden shrink-0', !isMinimal && 'lg:block')}>
          <Select
            ariaLabel="Font size"
            tooltip="Font size"
            value={textStyleAttrs.fontSize ?? ''}
            onValueChange={(val) => {
              if (val) editor.chain().focus().setFontSize(val).run();
              else editor.chain().focus().unsetFontSize().run();
            }}
            preserveEditorFocus
            options={EDITOR_FONT_SIZES.map((s) => ({ value: s.value, label: s.label }))}
            className="h-7 w-[88px] px-2 text-xs"
            contentClassName="min-w-[110px]"
          />
        </div>

        <div className={cn('hidden shrink-0', !isMinimal && 'xl:block')}>
          <Select
            ariaLabel="Font family"
            tooltip="Font family"
            value={textStyleAttrs.fontFamily ?? ''}
            onValueChange={(val) => {
              if (val) editor.chain().focus().setFontFamily(val).run();
              else editor.chain().focus().unsetFontFamily().run();
            }}
            preserveEditorFocus
            options={EDITOR_FONT_FAMILIES.map((f) => ({ value: f.value, label: f.label }))}
            className="h-7 w-[112px] px-2 text-xs"
            contentClassName="min-w-[140px]"
          />
        </div>

        <Divider />

        {/* Inline marks */}
        <ToolbarBtn
          label="Bold (Ctrl/Cmd+B)"
          active={editor.isActive('bold')}
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="size-3.5" aria-hidden="true" />
        </ToolbarBtn>
        <ToolbarBtn
          label="Italic (Ctrl/Cmd+I)"
          active={editor.isActive('italic')}
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="size-3.5" aria-hidden="true" />
        </ToolbarBtn>
        <ToolbarBtn
          label="Underline (Ctrl/Cmd+U)"
          active={editor.isActive('underline')}
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <Underline className="size-3.5" aria-hidden="true" />
        </ToolbarBtn>
        <ToolbarBtn
          label="Strikethrough"
          active={editor.isActive('strike')}
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough className="size-3.5" aria-hidden="true" />
        </ToolbarBtn>

        {/* Text colour */}
        <DropdownMenu open={colorOpen} onOpenChange={setColorOpen}>
          <DropdownMenuTrigger asChild>
            <Tooltip content="Text color">
              <button
                type="button"
                aria-label="Text color"
                onMouseDown={(event) => event.preventDefault()}
                className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-foreground/80 hover:bg-accent"
              >
                <Palette className="size-3.5" aria-hidden="true" />
              </button>
            </Tooltip>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-44 p-2">
            <p className="mb-1.5 px-1 text-[11px] font-medium text-muted-foreground">Text color</p>
            <div className="grid grid-cols-4 gap-1.5">
              {EDITOR_TEXT_COLORS.map((c) => (
                <Tooltip key={c.label} content={c.label}>
                  <button
                    type="button"
                    aria-label={`Text color ${c.label}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      if (c.value) editor.chain().focus().setColor(c.value).run();
                      else editor.chain().focus().unsetColor().run();
                      setColorOpen(false);
                    }}
                    className={cn(
                      'flex h-7 cursor-pointer items-center justify-center rounded border text-[10px] font-semibold',
                      c.value ? 'border-black/15' : 'border-border bg-background',
                    )}
                    style={c.value ? { backgroundColor: c.value } : undefined}
                  >
                    {c.value ? '' : 'A'}
                  </button>
                </Tooltip>
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Highlight colour */}
        <DropdownMenu open={highlightOpen} onOpenChange={setHighlightOpen}>
          <DropdownMenuTrigger asChild>
            <Tooltip content="Highlight color">
              <button
                type="button"
                aria-label="Highlight color"
                onMouseDown={(event) => event.preventDefault()}
                className={cn(
                  'inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-accent',
                  editor.isActive('highlight')
                    ? 'bg-primary text-primary-foreground'
                    : 'text-foreground/80',
                )}
              >
                <Highlighter className="size-3.5" aria-hidden="true" />
              </button>
            </Tooltip>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-44 p-2">
            <p className="mb-1.5 px-1 text-[11px] font-medium text-muted-foreground">Highlight</p>
            <div className="grid grid-cols-3 gap-1.5">
              {EDITOR_HIGHLIGHT_COLORS.map((c) => (
                <Tooltip key={c.label} content={c.label}>
                  <button
                    type="button"
                    aria-label={`Highlight ${c.label}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      if (c.value) editor.chain().focus().toggleHighlight({ color: c.value }).run();
                      else editor.chain().focus().unsetHighlight().run();
                      setHighlightOpen(false);
                    }}
                    className={cn(
                      'flex h-7 cursor-pointer items-center justify-center rounded border text-[10px] font-medium',
                      c.value ? 'border-black/15 text-slate-900' : 'border-border bg-background',
                    )}
                    style={c.value ? { backgroundColor: c.value } : undefined}
                  >
                    {c.value ? '' : 'None'}
                  </button>
                </Tooltip>
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <Divider />

        {/* Alignment (shown sm+) */}
        <div className="hidden items-center gap-0.5 sm:flex">
          <ToolbarBtn
            label="Align left"
            active={editor.isActive({ textAlign: 'left' })}
            onClick={() => editor.chain().focus().setTextAlign('left').run()}
          >
            <AlignLeft className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
          <ToolbarBtn
            label="Align center"
            active={editor.isActive({ textAlign: 'center' })}
            onClick={() => editor.chain().focus().setTextAlign('center').run()}
          >
            <AlignCenter className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
          <ToolbarBtn
            label="Align right"
            active={editor.isActive({ textAlign: 'right' })}
            onClick={() => editor.chain().focus().setTextAlign('right').run()}
          >
            <AlignRight className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
          <ToolbarBtn
            label="Justify"
            active={editor.isActive({ textAlign: 'justify' })}
            onClick={() => editor.chain().focus().setTextAlign('justify').run()}
          >
            <AlignJustify className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
          <Divider />
        </div>

        {/* Lists */}
        <ToolbarBtn
          label="Bullet list (Ctrl/Cmd+Shift+8)"
          active={editor.isActive('bulletList')}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="size-3.5" aria-hidden="true" />
        </ToolbarBtn>
        <ToolbarBtn
          label="Ordered list (Ctrl/Cmd+Shift+7)"
          active={editor.isActive('orderedList')}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="size-3.5" aria-hidden="true" />
        </ToolbarBtn>
        <ToolbarBtn
          label="Checklist (Task list)"
          active={editor.isActive('taskList')}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
        >
          <CheckSquare className="size-3.5" aria-hidden="true" />
        </ToolbarBtn>

        {/* Secondary desktop controls */}
        <div className={cn('hidden items-center gap-0.5', !isMinimal && 'lg:flex')}>
          <ToolbarBtn
            label="Indent list item"
            disabled={
              !editor.can().sinkListItem('listItem') && !editor.can().sinkListItem('taskItem')
            }
            onClick={() => {
              if (editor.can().sinkListItem('taskItem')) {
                editor.chain().focus().sinkListItem('taskItem').run();
              } else {
                editor.chain().focus().sinkListItem('listItem').run();
              }
            }}
          >
            <Indent className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
          <ToolbarBtn
            label="Outdent list item"
            disabled={
              !editor.can().liftListItem('listItem') && !editor.can().liftListItem('taskItem')
            }
            onClick={() => {
              if (editor.can().liftListItem('taskItem')) {
                editor.chain().focus().liftListItem('taskItem').run();
              } else {
                editor.chain().focus().liftListItem('listItem').run();
              }
            }}
          >
            <Outdent className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
          <Divider />
          <ToolbarBtn
            label="Blockquote"
            active={editor.isActive('blockquote')}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          >
            <Quote className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
          <ToolbarBtn
            label="Horizontal rule"
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
          >
            <Minus className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
          <ToolbarBtn
            label="Inline code"
            active={editor.isActive('code')}
            onClick={() => editor.chain().focus().toggleCode().run()}
          >
            <Code className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
          <ToolbarBtn
            label="Code block"
            active={editor.isActive('codeBlock')}
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          >
            <Code2 className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
          <Divider />
        </div>

        {/* Link */}
        <ToolbarBtn
          label="Insert or edit link"
          active={editor.isActive('link')}
          onClick={() => setLinkOpen(true)}
        >
          <Link2 className="size-3.5" aria-hidden="true" />
        </ToolbarBtn>

        {/* Insert table / table controls */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Tooltip content="Table tools">
              <button
                type="button"
                aria-label="Table tools"
                onMouseDown={(event) => event.preventDefault()}
                className={cn(
                  'inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-accent',
                  inTable ? 'bg-primary text-primary-foreground' : 'text-foreground/80',
                )}
              >
                <Table2 className="size-3.5" aria-hidden="true" />
              </button>
            </Tooltip>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64 p-1.5">
            <div className="space-y-1.5 px-1.5 py-1">
              <p className="text-[11px] font-medium text-muted-foreground">Insert Table</p>
              <div className="flex items-center gap-1.5">
                <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <span>Rows</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={tableRows}
                    onChange={(e) =>
                      setTableRows(Math.max(1, Math.min(10, Number(e.target.value) || 1)))
                    }
                    className="h-6 w-12 rounded border border-input bg-background px-1.5 text-xs text-foreground"
                  />
                </label>
                <label className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <span>Cols</span>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={tableCols}
                    onChange={(e) =>
                      setTableCols(Math.max(1, Math.min(8, Number(e.target.value) || 1)))
                    }
                    className="h-6 w-12 rounded border border-input bg-background px-1.5 text-xs text-foreground"
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    editor
                      .chain()
                      .focus()
                      .insertTable({ rows: tableRows, cols: tableCols, withHeaderRow: true })
                      .run()
                  }
                  className="ml-auto cursor-pointer rounded bg-primary px-2 py-1 text-[11px] font-medium text-primary-foreground hover:opacity-90"
                >
                  Insert
                </button>
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!inTable}
              onClick={() => editor.chain().focus().addRowAfter().run()}
            >
              <Rows className="mr-2 size-3.5" aria-hidden="true" />
              Add row below
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!inTable}
              onClick={() => editor.chain().focus().deleteRow().run()}
            >
              <Rows className="mr-2 size-3.5" aria-hidden="true" />
              Delete row
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!inTable}
              onClick={() => editor.chain().focus().addColumnAfter().run()}
            >
              <Columns className="mr-2 size-3.5" aria-hidden="true" />
              Add column right
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!inTable}
              onClick={() => editor.chain().focus().deleteColumn().run()}
            >
              <Columns className="mr-2 size-3.5" aria-hidden="true" />
              Delete column
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!inTable}
              onClick={() => editor.chain().focus().toggleHeaderRow().run()}
            >
              Toggle header row
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!inTable}
              onClick={() => editor.chain().focus().toggleHeaderCell().run()}
            >
              Toggle header cell
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!inTable || !editor.can().mergeCells()}
              onClick={() => editor.chain().focus().mergeCells().run()}
            >
              <Merge className="mr-2 size-3.5" aria-hidden="true" />
              Merge cells
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!inTable || !editor.can().splitCell()}
              onClick={() => editor.chain().focus().splitCell().run()}
            >
              <Split className="mr-2 size-3.5" aria-hidden="true" />
              Split cell
            </DropdownMenuItem>
            {inTable ? (
              <>
                <DropdownMenuSeparator />
                <div className="space-y-1.5 px-2 py-1">
                  <p className="text-[10px] font-medium text-muted-foreground">Cell Background</p>
                  <div className="flex items-center gap-1.5">
                    {[
                      { label: 'None', value: null },
                      { label: 'Slate', value: '#f1f5f9' },
                      { label: 'Blue', value: '#dbeafe' },
                      { label: 'Green', value: '#dcfce7' },
                      { label: 'Amber', value: '#fef3c7' },
                      { label: 'Rose', value: '#ffe4e6' },
                    ].map((swatch) => (
                      <Tooltip key={swatch.label} content={swatch.label}>
                        <button
                          type="button"
                          aria-label={`Cell background ${swatch.label}`}
                          onClick={() =>
                            editor
                              .chain()
                              .focus()
                              .setCellAttribute('backgroundColor', swatch.value)
                              .run()
                          }
                          className="h-5 w-5 cursor-pointer rounded border border-border"
                          style={{ backgroundColor: swatch.value ?? 'transparent' }}
                        />
                      </Tooltip>
                    ))}
                  </div>
                  <p className="text-[10px] font-medium text-muted-foreground">Cell Alignment</p>
                  <div className="flex items-center gap-1">
                    {(['left', 'center', 'right'] as const).map((align) => (
                      <button
                        key={align}
                        type="button"
                        onClick={() =>
                          editor.chain().focus().setCellAttribute('align', align).run()
                        }
                        className="cursor-pointer rounded border border-border px-2 py-0.5 text-[10px] capitalize hover:bg-accent"
                      >
                        {align}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!inTable}
              onClick={() => editor.chain().focus().deleteTable().run()}
              className="text-destructive"
            >
              <Trash2 className="mr-2 size-3.5" aria-hidden="true" />
              Delete table
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Advanced insertions: Math, Media, Page Break, Reusable Blocks, Find */}
        {onOpenMathDialog ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Tooltip content="Insert equation">
                <button
                  type="button"
                  aria-label="Insert equation"
                  onMouseDown={(event) => event.preventDefault()}
                  className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-foreground/80 hover:bg-accent"
                >
                  <Sigma className="size-3.5" aria-hidden="true" />
                </button>
              </Tooltip>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-44">
              <DropdownMenuItem onClick={() => onOpenMathDialog('inline')}>
                Inline equation
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onOpenMathDialog('block')}>
                Block equation
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}

        {onOpenMediaUpload ? (
          <ToolbarBtn label="Embed image" onClick={onOpenMediaUpload}>
            <ImagePlus className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
        ) : null}

        {onOpenAssetLibrary ? (
          <ToolbarBtn label="Image asset library" onClick={onOpenAssetLibrary}>
            <Images className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
        ) : null}

        <ToolbarBtn
          label="Insert page break (Ctrl/Cmd+Enter)"
          onClick={() => editor.chain().focus().insertPageBreak().run()}
        >
          <Scissors className="size-3.5" aria-hidden="true" />
        </ToolbarBtn>

        {onOpenReusableBlocks ? (
          <ToolbarBtn label="Reusable blocks" onClick={onOpenReusableBlocks}>
            <Blocks className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
        ) : null}

        {onToggleFindReplace ? (
          <ToolbarBtn
            label="Find & Replace (Ctrl/Cmd+F)"
            active={findReplaceOpen}
            onClick={onToggleFindReplace}
          >
            <Search className="size-3.5" aria-hidden="true" />
          </ToolbarBtn>
        ) : null}

        {/* Clear formatting */}
        <ToolbarBtn
          label="Remove formatting"
          onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
        >
          <RemoveFormatting className="size-3.5" aria-hidden="true" />
        </ToolbarBtn>

        {/* Compact overflow menu for tablet/mobile, font controls <xl, and minimal toolbar mode */}
        <div className={cn('ml-auto', !isMinimal && 'xl:hidden')}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Tooltip content="More formatting options">
                <button
                  type="button"
                  aria-label="More formatting options"
                  onMouseDown={(event) => event.preventDefault()}
                  className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-foreground/80 hover:bg-accent"
                >
                  <MoreHorizontal className="size-4" aria-hidden="true" />
                </button>
              </Tooltip>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 p-1.5">
              <div className="grid grid-cols-2 gap-1.5 px-1.5 py-1.5">
                <div className="space-y-1 text-[10px] font-medium text-muted-foreground">
                  <span>Size</span>
                  <Select
                    ariaLabel="Font size (menu)"
                    value={textStyleAttrs.fontSize ?? ''}
                    onValueChange={(val) => {
                      if (val) editor.chain().focus().setFontSize(val).run();
                      else editor.chain().focus().unsetFontSize().run();
                    }}
                    preserveEditorFocus
                    options={EDITOR_FONT_SIZES.map((s) => ({ value: s.value, label: s.label }))}
                    className="h-7 px-2 text-xs"
                    contentClassName="min-w-[110px]"
                  />
                </div>
                <div className="space-y-1 text-[10px] font-medium text-muted-foreground">
                  <span>Font</span>
                  <Select
                    ariaLabel="Font family (menu)"
                    value={textStyleAttrs.fontFamily ?? ''}
                    onValueChange={(val) => {
                      if (val) editor.chain().focus().setFontFamily(val).run();
                      else editor.chain().focus().unsetFontFamily().run();
                    }}
                    preserveEditorFocus
                    options={EDITOR_FONT_FAMILIES.map((f) => ({ value: f.value, label: f.label }))}
                    className="h-7 px-2 text-xs"
                    contentClassName="min-w-[110px]"
                  />
                </div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => editor.chain().focus().setTextAlign('left').run()}>
                Align left
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => editor.chain().focus().setTextAlign('center').run()}>
                Align center
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => editor.chain().focus().setTextAlign('right').run()}>
                Align right
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => editor.chain().focus().setTextAlign('justify').run()}
              >
                Justify
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={!editor.can().sinkListItem('listItem')}
                onClick={() => editor.chain().focus().sinkListItem('listItem').run()}
              >
                Indent list item
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={!editor.can().liftListItem('listItem')}
                onClick={() => editor.chain().focus().liftListItem('listItem').run()}
              >
                Outdent list item
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => editor.chain().focus().toggleBlockquote().run()}>
                Blockquote
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => editor.chain().focus().setHorizontalRule().run()}>
                Horizontal rule
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => editor.chain().focus().toggleCode().run()}>
                Inline code
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => editor.chain().focus().toggleCodeBlock().run()}>
                Code block
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <LinkDialog
        open={linkOpen}
        initialUrl={linkAttrs.href ?? ''}
        onApply={(url) => {
          editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
        }}
        onRemove={() => {
          editor.chain().focus().extendMarkRange('link').unsetLink().run();
        }}
        onClose={() => setLinkOpen(false)}
      />
    </>
  );
}
