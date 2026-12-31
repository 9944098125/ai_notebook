'use client';

import * as React from 'react';
import { EditorContent, useEditor } from '@tiptap/react';

import { cn } from '@/lib/utils';
import { isDarkHexColor } from '../constants';
import { createNotebookEditorExtensions } from '../editor/extensions';
import { ensureValidTiptapDoc } from '../editor/utils';

interface VersionReadOnlyPreviewProps {
  versionId: string;
  document: unknown;
  backgroundColor: string;
  className?: string;
}

/**
 * Isolated read-only Tiptap preview for historical page versions.
 * Never mutates the active notebook editor or shares its ProseMirror state.
 */
export function VersionReadOnlyPreview({
  versionId,
  document,
  backgroundColor,
  className,
}: VersionReadOnlyPreviewProps) {
  const isDark = isDarkHexColor(backgroundColor);
  const extensions = React.useMemo(() => createNotebookEditorExtensions(), []);
  const content = React.useMemo(() => ensureValidTiptapDoc(document), [document]);

  const editor = useEditor({
    extensions,
    content,
    editable: false,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: cn(
          'souvenir-prose focus:outline-none w-full break-words',
          isDark ? 'souvenir-prose--dark' : 'souvenir-prose--light',
        ),
        'aria-label': 'Read-only historical version preview',
        'data-testid': 'version-readonly-preview',
        'data-version-id': versionId,
      },
    },
  });

  React.useEffect(() => {
    if (!editor) return;
    editor.setEditable(false);
    editor.commands.setContent(content, { emitUpdate: false });
  }, [editor, content, versionId]);

  return (
    <div
      className={cn(
        'min-h-[260px] rounded-lg border p-5 sm:p-7',
        isDark ? 'border-white/15 text-slate-100' : 'border-slate-900/15 text-slate-900',
        className,
      )}
      style={{ backgroundColor }}
    >
      <EditorContent editor={editor} className="w-full" />
    </div>
  );
}
