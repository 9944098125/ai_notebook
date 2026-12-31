'use client';

import * as React from 'react';
import { EditorState, NodeSelection } from '@tiptap/pm/state';
import { EditorContent, type Editor, useEditor } from '@tiptap/react';

import { uploadAssetFile } from '@/features/assets/api';
import type { TextSizeOption } from '@/features/settings/types';
import { cn } from '@/lib/utils';
import { resolveEditorTextSizeClass } from '../constants';
import { BubbleFormattingMenu } from './bubble-formatting-menu';
import { createNotebookEditorExtensions } from './extensions';
import { pruneDeletedPageStates, swapOrCreatePageState } from './history';
import type { MathEditRequest } from './math-extension';
import { type MediaEmbedAttrs, validateEmbedImageFile } from './media-embed-extension';
import type { SlashCommandCallbacks } from './slash-command';
import type { TiptapDoc } from './types';
import { ensureValidTiptapDoc, serializeEditorDoc } from './utils';

export interface FlowImageSelection {
  pageId: string;
  pos: number;
  attrs: MediaEmbedAttrs;
}

export interface ImageUploadState {
  uploading: boolean;
  error: string | null;
}

interface NotebookPageEditorProps {
  pageId: string;
  document: unknown;
  documentVersion: number;
  isDarkSurface: boolean;
  textSize?: TextSizeOption;
  ruled?: boolean;
  validPageIds?: readonly string[];
  replaceDocToken?: number;
  onEditorReady?: (editor: Editor | null) => void;
  onEditorFocus?: (pageId: string, editor: Editor) => void;
  onDocumentChange: (pageId: string, doc: TiptapDoc) => void;
  onRequestEditMath?: (req: MathEditRequest) => void;
  onRequestLink?: () => void;
  onFlowImageSelectionChange?: (selection: FlowImageSelection | null) => void;
  onImageUploadStateChange?: (state: ImageUploadState) => void;
  slashCallbacksRef?: React.MutableRefObject<SlashCommandCallbacks>;
}

interface EditorCallbackBridge {
  onEditMath: (req: MathEditRequest) => void;
  slashCallbacks: SlashCommandCallbacks;
  update: (
    onEditMath?: (req: MathEditRequest) => void,
    slashCallbacks?: SlashCommandCallbacks,
  ) => void;
}

function createEditorCallbackBridge(): EditorCallbackBridge {
  const bridge: EditorCallbackBridge = {
    onEditMath: () => undefined,
    slashCallbacks: {
      onInsertInlineMath: () => undefined,
      onInsertBlockMath: () => undefined,
      onInsertMedia: () => undefined,
      onOpenReusableBlocks: () => undefined,
    },
    update(nextEditMath, nextSlash) {
      if (nextEditMath) bridge.onEditMath = nextEditMath;
      if (nextSlash) bridge.slashCallbacks = nextSlash;
    },
  };
  return bridge;
}

function buildEditorClass(
  isDarkSurface: boolean,
  textSize: TextSizeOption,
  ruled: boolean,
): string {
  return cn(
    'souvenir-prose focus:outline-none min-h-[340px] w-full break-words',
    resolveEditorTextSizeClass(textSize),
    ruled && 'souvenir-prose--ruled',
    isDarkSurface ? 'souvenir-prose--dark' : 'souvenir-prose--light',
  );
}

export function NotebookPageEditor({
  pageId,
  document,
  documentVersion,
  isDarkSurface,
  textSize = 'medium',
  ruled = false,
  validPageIds,
  replaceDocToken = 0,
  onEditorReady,
  onEditorFocus,
  onDocumentChange,
  onRequestEditMath,
  onRequestLink,
  onFlowImageSelectionChange,
  onImageUploadStateChange,
  slashCallbacksRef,
}: NotebookPageEditorProps) {
  const activePageIdRef = React.useRef(pageId);
  const versionRef = React.useRef(documentVersion);
  const loadedPageIdRef = React.useRef<string | null>(null);
  const lastReplaceTokenRef = React.useRef<number>(replaceDocToken);
  const pageStatesRef = React.useRef<Map<string, EditorState>>(new Map());
  const inFlightUploadsRef = React.useRef<Set<string>>(new Set());
  const onChangeRef = React.useRef(onDocumentChange);
  const onEditorReadyRef = React.useRef(onEditorReady);
  const onEditorFocusRef = React.useRef(onEditorFocus);
  const onRequestLinkRef = React.useRef(onRequestLink);
  const onFlowImageSelectionRef = React.useRef(onFlowImageSelectionChange);
  const onImageUploadStateRef = React.useRef(onImageUploadStateChange);

  React.useEffect(() => {
    activePageIdRef.current = pageId;
    versionRef.current = documentVersion;
    onChangeRef.current = onDocumentChange;
    onEditorReadyRef.current = onEditorReady;
    onEditorFocusRef.current = onEditorFocus;
    onRequestLinkRef.current = onRequestLink;
    onFlowImageSelectionRef.current = onFlowImageSelectionChange;
    onImageUploadStateRef.current = onImageUploadStateChange;
  }, [
    pageId,
    documentVersion,
    onDocumentChange,
    onEditorReady,
    onEditorFocus,
    onRequestLink,
    onFlowImageSelectionChange,
    onImageUploadStateChange,
  ]);

  const uploadAndInsertFiles = React.useCallback(async (files: File[], targetEditor: Editor) => {
    for (const file of files) {
      const invalid = validateEmbedImageFile(file);
      if (invalid) {
        onImageUploadStateRef.current?.({ uploading: false, error: invalid });
        continue;
      }
      const sig = `${file.name}:${file.size}:${file.lastModified}`;
      if (inFlightUploadsRef.current.has(sig)) {
        continue;
      }
      inFlightUploadsRef.current.add(sig);
      onImageUploadStateRef.current?.({ uploading: true, error: null });
      try {
        const asset = await uploadAssetFile(file, 'general');
        targetEditor
          .chain()
          .focus()
          .insertMediaEmbed({
            assetId: asset.id,
            src: asset.optimizedUrl || asset.secureUrl,
            alt: file.name.replace(/\.[^.]+$/, '') || 'Uploaded image',
            caption: '',
            widthPercent: 100,
            layout: 'block',
          })
          .run();
        onImageUploadStateRef.current?.({ uploading: false, error: null });
      } catch (err) {
        onImageUploadStateRef.current?.({
          uploading: false,
          error: err instanceof Error ? err.message : 'Failed to upload image.',
        });
      } finally {
        inFlightUploadsRef.current.delete(sig);
      }
    }
  }, []);

  React.useEffect(() => {
    if (!validPageIds) return;
    pruneDeletedPageStates(pageStatesRef.current, validPageIds);
  }, [validPageIds]);

  const callbackBridge = React.useMemo(() => createEditorCallbackBridge(), []);

  React.useEffect(() => {
    callbackBridge.update(onRequestEditMath, slashCallbacksRef?.current);
  }, [callbackBridge, onRequestEditMath, slashCallbacksRef]);

  const extensions = React.useMemo(
    () =>
      createNotebookEditorExtensions({
        onEditMath: (req) => callbackBridge.onEditMath(req),
        getSlashCallbacks: () => callbackBridge.slashCallbacks,
      }),
    [callbackBridge],
  );

  const editor = useEditor({
    extensions,
    content: ensureValidTiptapDoc(document),
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: buildEditorClass(isDarkSurface, textSize, ruled),
        'aria-label': 'Notebook page content editor',
        role: 'textbox',
        'aria-multiline': 'true',
      },
      handlePaste: (view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) =>
          f.type.startsWith('image/'),
        );
        if (files.length === 0) return false;
        event.preventDefault();
        if (editor) {
          void uploadAndInsertFiles(files, editor);
        } else {
          void view;
        }
        return true;
      },
      handleDrop: (_view, event, _slice, moved) => {
        if (moved) return false;
        const files = Array.from(event.dataTransfer?.files ?? []).filter((f) =>
          f.type.startsWith('image/'),
        );
        if (files.length === 0) return false;
        event.preventDefault();
        if (editor) {
          void uploadAndInsertFiles(files, editor);
        }
        return true;
      },
    },
    onUpdate: ({ editor: instance }) => {
      const currentId = activePageIdRef.current;
      // Only emit for the page currently mounted inside the editor to prevent stale bleed.
      if (loadedPageIdRef.current !== currentId) return;
      pageStatesRef.current.set(currentId, instance.state);
      onChangeRef.current(currentId, serializeEditorDoc(instance.getJSON(), versionRef.current));
    },
    onSelectionUpdate: ({ editor: instance }) => {
      const sel = instance.state.selection;
      if (sel instanceof NodeSelection && sel.node.type.name === 'mediaEmbed') {
        onFlowImageSelectionRef.current?.({
          pageId: activePageIdRef.current,
          pos: sel.from,
          attrs: sel.node.attrs as MediaEmbedAttrs,
        });
      } else {
        onFlowImageSelectionRef.current?.(null);
      }
    },
    onFocus: ({ editor: instance }) => {
      onEditorFocusRef.current?.(activePageIdRef.current, instance);
    },
  });

  // Expose the live editor instance to the toolbar without causing remounts.
  React.useEffect(() => {
    onEditorReadyRef.current?.(editor ?? null);
    return () => {
      onEditorReadyRef.current?.(null);
    };
  }, [editor]);

  // Keep dark/light ink and preferred text-size classes synced on the editor surface.
  React.useEffect(() => {
    if (!editor) return;
    editor.setOptions({
      editorProps: {
        attributes: {
          class: buildEditorClass(isDarkSurface, textSize, ruled),
          'aria-label': 'Notebook page content editor',
          role: 'textbox',
          'aria-multiline': 'true',
        },
      },
    });
  }, [editor, isDarkSurface, textSize, ruled]);

  // Swap per-page ProseMirror EditorState (including isolated undo/redo history stack)
  // seamlessly without destroying/remounting the editor instance.
  React.useEffect(() => {
    if (!editor) return;
    const prevPageId = loadedPageIdRef.current;
    const forceReplace = replaceDocToken !== lastReplaceTokenRef.current;
    if (prevPageId === pageId && !forceReplace) return;

    const normalized = ensureValidTiptapDoc(document);

    if (prevPageId === null || forceReplace) {
      lastReplaceTokenRef.current = replaceDocToken;
      const freshState = EditorState.create({
        doc: editor.schema.nodeFromJSON(normalized),
        plugins: editor.state.plugins,
      });
      pageStatesRef.current.set(pageId, freshState);
      editor.view.updateState(freshState);
      loadedPageIdRef.current = pageId;
      editor.emit('transaction', {
        editor,
        transaction: freshState.tr,
        appendedTransactions: [],
      });
      editor.emit('selectionUpdate', { editor, transaction: freshState.tr });
      return;
    }

    const { nextState } = swapOrCreatePageState(pageStatesRef.current, {
      prevPageId,
      prevState: editor.state,
      nextPageId: pageId,
      nextDoc: normalized,
      createFreshState: (doc) =>
        EditorState.create({
          doc: editor.schema.nodeFromJSON(doc),
          // Passing editor.state.plugins re-runs every plugin's init() (including history),
          // giving each newly opened page a clean, isolated undo/redo stack.
          plugins: editor.state.plugins,
        }),
    });

    editor.view.updateState(nextState);
    loadedPageIdRef.current = pageId;
    editor.emit('transaction', {
      editor,
      transaction: nextState.tr,
      appendedTransactions: [],
    });
    editor.emit('selectionUpdate', { editor, transaction: nextState.tr });
  }, [editor, pageId, document, replaceDocToken]);

  return (
    <div
      className="flex min-w-0 flex-1 w-full cursor-text flex-col"
      onClick={(event) => {
        if (editor && event.target === event.currentTarget && !editor.isFocused) {
          editor.chain().focus('end').run();
        }
      }}
    >
      {editor ? (
        <BubbleFormattingMenu editor={editor} onRequestLink={() => onRequestLinkRef.current?.()} />
      ) : null}
      <EditorContent editor={editor} className="min-w-0 w-full flex-1" />
    </div>
  );
}
