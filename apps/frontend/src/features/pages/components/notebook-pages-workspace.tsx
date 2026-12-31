'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import type { Editor } from '@tiptap/react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  History,
  Loader2,
  PanelLeft,
  Plus,
  Save,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Select } from '@/components/ui/select';
import { Tooltip } from '@/components/ui/tooltip';
import { uploadAssetFile } from '@/features/assets/api';
import { AssetLibraryDialog } from '@/features/assets/asset-library-dialog';
import type { AssetSummary } from '@/features/assets/types';
import { NotebookAssistantDrawer } from '@/features/assistant/components/notebook-assistant-drawer';
import type { NotebookHeaderFooterConfig } from '@/features/notebooks/types';
import { ReusableBlocksDialog } from '@/features/reusable-blocks/reusable-blocks-dialog';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { ApiClientError } from '@/lib/api-client';
import {
  createNotebookPage,
  deleteNotebookPage,
  duplicateNotebookPage,
  fetchNotebookPage,
  fetchPageTemplates,
  listNotebookPages,
  reorderNotebookPages,
  updatePageDocument,
  updatePageSettings,
} from '../api';
import {
  BOOK_SPREAD_MIN_WIDTH_PX,
  formatDimensions,
  getSpreadIndices,
  pickNeighborPageId,
  reorderItems,
} from '../constants';
import { EditorToolbar } from '../editor/editor-toolbar';
import { FindReplaceBar } from '../editor/find-replace-bar';
import { LinkDialog } from '../editor/link-popover';
import { MathEditorDialog, type MathEditRequest } from '../editor/math-extension';
import { validateEmbedImageFile } from '../editor/media-embed-extension';
import type { FlowImageSelection, ImageUploadState } from '../editor/notebook-page-editor';
import type { SlashCommandCallbacks } from '../editor/slash-command';
import type { TiptapDoc } from '../editor/types';
import {
  createPageObject,
  deletePageObject,
  duplicatePageObject,
  listPageObjects,
  syncPageObjects,
  updatePageObject,
  updatePageObjectZOrder,
} from '../objects/api';
import { CanvasHistoryManager } from '../canvas/canvas-history';
import { CanvasToolbar, type CanvasToolSettings } from '../canvas/canvas-toolbar';
import { plainTextToTiptapNodes } from '../canvas/handwriting-text';
import { generateClientObjectId } from '../canvas/stroke-geometry';
import { ImagePropertiesPanel, type ImageInspectorValues } from '../objects/image-properties-panel';
import type { PageObject, PageObjectZOrderAction, UpdatePageObjectPayload } from '../objects/types';
import { getBrowserCanvasDraftStore } from '../persistence/canvas-draft-store';
import {
  CanvasSaveCoordinator,
  type CanvasSaveSnapshot,
} from '../persistence/canvas-save-coordinator';
import { getBrowserDraftStore, type PageDraftRecord } from '../persistence/draft-store';
import { PageSaveCoordinator, type PageSaveSnapshot } from '../persistence/save-coordinator';
import type {
  CreatePagePayload,
  NotebookPage,
  NotebookPageSummary,
  PageTemplate,
  RestorePageVersionResponse,
  UpdatePageSettingsPayload,
} from '../types';
import { AddPageDialog } from './add-page-dialog';
import { ConflictResolutionDialog } from './conflict-resolution-dialog';
import { DraftRecoveryDialog } from './draft-recovery-dialog';
import { PageSettingsDrawer } from './page-settings-drawer';
import { PageSurface } from './page-surface';
import { PageThumbnailRail } from './page-thumbnail-rail';
import { SaveStatusBadge } from './save-status-badge';

const VersionHistoryDialog = dynamic(
  () => import('../versions/version-history-dialog').then((m) => m.VersionHistoryDialog),
  { ssr: false },
);

const HandwritingRecognitionDialog = dynamic(
  () =>
    import('../canvas/handwriting-recognition-dialog').then((m) => m.HandwritingRecognitionDialog),
  { ssr: false },
);

function useIsBookSpread(): boolean {
  const [isSpread, setIsSpread] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(`(min-width: ${BOOK_SPREAD_MIN_WIDTH_PX}px)`);
    const update = () => setIsSpread(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return isSpread;
}

export function NotebookPagesWorkspace({
  notebookId,
  notebookHeader,
  notebookFooter,
}: {
  notebookId: string;
  notebookHeader?: NotebookHeaderFooterConfig;
  notebookFooter?: NotebookHeaderFooterConfig;
}) {
  const { user, preferences } = useWorkspace();
  const userId = user?.id ?? '';
  const editorPreferences = preferences?.editor;
  const isWideViewport = useIsBookSpread();
  const searchParams = useSearchParams();
  const deepLinkPageId = searchParams.get('pageId');
  const deepLinkQuery = searchParams.get('q');

  const [mathDialog, setMathDialog] = React.useState<{
    open: boolean;
    mode: 'inline' | 'block';
    latex: string;
    pos?: number;
  }>({ open: false, mode: 'inline', latex: '' });
  const [reusableBlocksOpen, setReusableBlocksOpen] = React.useState(false);
  const [findReplaceOpen, setFindReplaceOpen] = React.useState(false);
  const [bubbleLinkOpen, setBubbleLinkOpen] = React.useState(false);
  const [recognitionOpen, setRecognitionOpen] = React.useState(false);
  const [notebookAiOpen, setNotebookAiOpen] = React.useState(false);
  const [pageObjectsByPage, setPageObjectsByPage] = React.useState<Record<string, PageObject[]>>(
    {},
  );
  const [selectedObjectIds, setSelectedObjectIds] = React.useState<string[]>([]);
  const [canvasToolSettings, setCanvasToolSettings] = React.useState<CanvasToolSettings>({
    tool: 'select',
    color: '#0f172a',
    strokeWidthMm: 2,
    highlighterOpacity: 0.35,
    fillColor: 'transparent',
    layer: 'above',
  });
  const [canvasSnapshots, setCanvasSnapshots] = React.useState<Record<string, CanvasSaveSnapshot>>(
    {},
  );
  const [canvasHistoryFlags, setCanvasHistoryFlags] = React.useState<
    Record<string, { canUndo: boolean; canRedo: boolean }>
  >({});
  const canvasCoordinatorRef = React.useRef<CanvasSaveCoordinator | null>(null);
  const canvasHistoryRef = React.useRef<CanvasHistoryManager>(new CanvasHistoryManager());
  const selectedObjectId = selectedObjectIds.length === 1 ? (selectedObjectIds[0] ?? null) : null;
  const [flowImageSelection, setFlowImageSelection] = React.useState<FlowImageSelection | null>(
    null,
  );
  const [snapToGrid, setSnapToGrid] = React.useState(false);
  const [assetLibraryState, setAssetLibraryState] = React.useState<{
    open: boolean;
    mode: 'insert-flow' | 'insert-floating' | 'replace';
  }>({ open: false, mode: 'insert-flow' });
  const [imageUploadState, setImageUploadState] = React.useState<ImageUploadState>({
    uploading: false,
    error: null,
  });
  const mediaFileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [pages, setPages] = React.useState<NotebookPageSummary[]>([]);
  const [templates, setTemplates] = React.useState<PageTemplate[]>([]);
  const [activePageId, setActivePageId] = React.useState<string | null>(null);
  const [pagesData, setPagesData] = React.useState<Record<string, NotebookPage>>({});

  const activePage = activePageId ? (pagesData[activePageId] ?? null) : null;

  const [loadingList, setLoadingList] = React.useState(true);
  const [loadingPage, setLoadingPage] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{ ok: boolean; text: string } | null>(null);

  const [railOpen, setRailOpen] = React.useState(
    () => editorPreferences?.thumbnailSidebarVisible ?? true,
  );
  const railInitializedRef = React.useRef(Boolean(editorPreferences));

  // Sync initial rail visibility once user preferences finish hydrating.
  React.useEffect(() => {
    if (!editorPreferences || railInitializedRef.current) return;
    railInitializedRef.current = true;
    setRailOpen(editorPreferences.thumbnailSidebarVisible);
  }, [editorPreferences]);

  const [mobileRailOpen, setMobileRailOpen] = React.useState(false);
  const [addOpen, setAddOpen] = React.useState(false);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);

  const [busyAction, setBusyAction] = React.useState(false);
  const [reordering, setReordering] = React.useState(false);
  const [reloadTick, setReloadTick] = React.useState(0);
  const [editorInstance, setEditorInstance] = React.useState<Editor | null>(null);

  // Per-page save state snapshots emitted by the centralized PageSaveCoordinator.
  const [saveSnapshots, setSaveSnapshots] = React.useState<Record<string, PageSaveSnapshot>>({});
  const [replaceDocTokens, setReplaceDocTokens] = React.useState<Record<string, number>>({});

  // Draft recovery & conflict dialogs
  const [recoveryPrompt, setRecoveryPrompt] = React.useState<{
    draft: PageDraftRecord;
    serverPage: NotebookPage;
  } | null>(null);
  const [conflictDialogOpen, setConflictDialogOpen] = React.useState(false);
  const [resolvingConflict, setResolvingConflict] = React.useState(false);

  // Per-page latest local snapshot (memory mirror for instant page switch before server flush completes).
  const pageDraftsRef = React.useRef<Map<string, TiptapDoc>>(new Map());
  const activePageIdRef = React.useRef<string | null>(null);
  const pagesDataRef = React.useRef<Record<string, NotebookPage>>({});
  const editorsByPageRef = React.useRef<Map<string, Editor>>(new Map());
  const coordinatorRef = React.useRef<PageSaveCoordinator | null>(null);
  const slashCallbacksRef = React.useRef<SlashCommandCallbacks>({
    onInsertInlineMath: () => setMathDialog({ open: true, mode: 'inline', latex: '' }),
    onInsertBlockMath: () => setMathDialog({ open: true, mode: 'block', latex: '' }),
    onInsertMedia: () => mediaFileInputRef.current?.click(),
    onOpenReusableBlocks: () => setReusableBlocksOpen(true),
  });

  React.useEffect(() => {
    slashCallbacksRef.current = {
      onInsertInlineMath: () => setMathDialog({ open: true, mode: 'inline', latex: '' }),
      onInsertBlockMath: () => setMathDialog({ open: true, mode: 'block', latex: '' }),
      onInsertMedia: () => mediaFileInputRef.current?.click(),
      onOpenReusableBlocks: () => setReusableBlocksOpen(true),
    };
  }, []);

  // Initialize CanvasSaveCoordinator per (userId, notebookId) mount.
  React.useEffect(() => {
    if (!userId) return;
    const canvasDraftStore = getBrowserCanvasDraftStore();
    const coordinator = new CanvasSaveCoordinator({
      userId,
      notebookId,
      draftStore: canvasDraftStore,
      syncToServer: (pageId, objects, expectedCanvasRevision) =>
        syncPageObjects(notebookId, pageId, objects, expectedCanvasRevision),
      fetchServerObjects: (pageId) => listPageObjects(notebookId, pageId),
      onStateChange: (snap) => {
        setCanvasSnapshots((prev) => ({ ...prev, [snap.pageId]: snap }));
      },
      onSynced: (pageId, res) => {
        setPageObjectsByPage((prev) => ({ ...prev, [pageId]: res.objects }));
        setPages((prev) =>
          prev.map((p) => (p.id === pageId ? { ...p, canvasRevision: res.canvasRevision } : p)),
        );
      },
    });
    canvasCoordinatorRef.current = coordinator;

    const onOnline = () => coordinator.setOnline(true);
    const onOffline = () => coordinator.setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      coordinator.dispose();
      canvasCoordinatorRef.current = null;
    };
  }, [userId, notebookId]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        setFindReplaceOpen(true);
        return;
      }
      if (event.key === 'Escape') {
        setCanvasToolSettings((prev) =>
          prev.tool !== 'select' ? { ...prev, tool: 'select' } : prev,
        );
        setSelectedObjectIds([]);
        return;
      }
      // Route Ctrl/Cmd+Z & Ctrl/Cmd+Shift+Z to CanvasHistoryManager when not editing inside Tiptap.
      const target = event.target as HTMLElement | null;
      const inProseMirror = Boolean(target?.closest('.ProseMirror'));
      const activeId = activePageIdRef.current;
      if (
        activeId &&
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'z' &&
        (!inProseMirror || canvasToolSettings.tool !== 'select' || selectedObjectIds.length > 0)
      ) {
        event.preventDefault();
        const current = pageObjectsByPage[activeId] ?? [];
        const next = event.shiftKey
          ? canvasHistoryRef.current.redo(activeId, current)
          : canvasHistoryRef.current.undo(activeId, current);
        if (next) {
          setPageObjectsByPage((prev) => ({ ...prev, [activeId]: next }));
          canvasCoordinatorRef.current?.enqueueChange(activeId, next);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canvasToolSettings.tool, selectedObjectIds.length, pageObjectsByPage]);

  React.useEffect(() => {
    activePageIdRef.current = activePageId;
  }, [activePageId]);

  React.useEffect(() => {
    pagesDataRef.current = pagesData;
  }, [pagesData]);

  const bumpReplaceDocToken = React.useCallback((pageId: string) => {
    setReplaceDocTokens((prev) => ({ ...prev, [pageId]: (prev[pageId] ?? 0) + 1 }));
  }, []);

  const setSingleLoadedPage = React.useCallback((page: NotebookPage) => {
    setPagesData((prev) => ({ ...prev, [page.id]: page }));
  }, []);

  // Initialize one centralized PageSaveCoordinator per (userId, notebookId) mount.
  React.useEffect(() => {
    if (!userId) return;
    const draftStore = getBrowserDraftStore();
    const coordinator = new PageSaveCoordinator({
      userId,
      notebookId,
      draftStore,
      saveToServer: (pageId, doc, expectedRevision) =>
        updatePageDocument(
          notebookId,
          pageId,
          doc as unknown as Record<string, unknown>,
          expectedRevision,
        ).then((saved) => {
          // Clear in-memory mirror only once coordinator confirms no newer pending edits.
          const snap = coordinator.getSnapshot(pageId);
          if (!snap?.hasUnsavedChanges) {
            pageDraftsRef.current.delete(pageId);
          }
          setPages((prev) =>
            prev.map((p) =>
              p.id === saved.id
                ? { ...p, revision: saved.revision, updatedAt: saved.updatedAt }
                : p,
            ),
          );
          setPagesData((prev) => {
            const existing = prev[saved.id];
            if (!existing) return prev;
            return {
              ...prev,
              [saved.id]: {
                ...existing,
                revision: saved.revision,
                updatedAt: saved.updatedAt,
                document: !snap?.hasUnsavedChanges ? saved.document : existing.document,
              },
            };
          });
          return saved;
        }),
      fetchServerPage: (pageId) => fetchNotebookPage(notebookId, pageId),
      onStateChange: (snapshot) => {
        setSaveSnapshots((prev) => ({ ...prev, [snapshot.pageId]: snapshot }));
        if (snapshot.status === 'conflict' && snapshot.pageId === activePageIdRef.current) {
          setConflictDialogOpen(true);
        }
      },
    });
    coordinatorRef.current = coordinator;

    const handleOnline = () => coordinator.setOnline(true);
    const handleOffline = () => coordinator.setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      coordinator.disposeAll();
      coordinatorRef.current = null;
    };
  }, [userId, notebookId]);

  const anyUnsavedChanges = React.useMemo(
    () => Object.values(saveSnapshots).some((s) => s.hasUnsavedChanges),
    [saveSnapshots],
  );

  // Protect browser refresh/tab close ONLY when meaningful unsaved changes exist.
  React.useEffect(() => {
    if (!anyUnsavedChanges) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Standard browser prompt trigger (modern browsers ignore custom message strings).
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [anyUnsavedChanges]);

  const retryLoad = () => {
    setLoadingList(true);
    setError(null);
    setReloadTick((t) => t + 1);
  };

  React.useEffect(() => {
    let cancelled = false;
    Promise.all([listNotebookPages(notebookId), fetchPageTemplates()])
      .then(([pageList, templateList]) => {
        if (cancelled) return;
        setPages(pageList);
        setTemplates(templateList);
        setError(null);
        const firstId = pageList[0]?.id ?? null;
        const requestedId =
          deepLinkPageId && pageList.some((p) => p.id === deepLinkPageId) ? deepLinkPageId : null;
        setActivePageId(
          (prev) => requestedId ?? (prev && pageList.some((p) => p.id === prev) ? prev : firstId),
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : 'Failed to load notebook pages.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });
    return () => {
      cancelled = true;
    };
  }, [notebookId, reloadTick, deepLinkPageId]);

  // Sync deep-linked page & non-destructive query highlight when navigating from Global Search.
  React.useEffect(() => {
    if (!deepLinkPageId || pages.length === 0) return;
    if (pages.some((p) => p.id === deepLinkPageId) && activePageId !== deepLinkPageId) {
      const timer = window.setTimeout(() => {
        setActivePageId(deepLinkPageId);
      }, 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [deepLinkPageId, pages, activePageId]);

  React.useEffect(() => {
    if (!editorInstance || !deepLinkQuery?.trim()) return;
    editorInstance.commands.setFindQuery(deepLinkQuery.trim(), false);
  }, [editorInstance, deepLinkQuery, activePageId]);

  const activeIndex = pages.findIndex((p) => p.id === activePageId);
  const currentSummary = activeIndex >= 0 ? pages[activeIndex] : undefined;
  const activeOrientation = activePage?.orientation ?? currentSummary?.orientation ?? 'portrait';
  const isActiveLandscape = activeOrientation === 'landscape';
  const { spreadStart, leftIndex, rightIndex } = getSpreadIndices(activeIndex, pages.length);
  const rawLeftSummary = leftIndex >= 0 ? pages[leftIndex] : undefined;
  const rawRightSummary = rightIndex !== null ? pages[rightIndex] : undefined;
  // Open two pages side-by-side from 1440px+ when the active page is portrait;
  // landscape pages always display one-by-one at full container width.
  const isBookSpread = isWideViewport && !isActiveLandscape;
  const leftSummary = isBookSpread ? rawLeftSummary : undefined;
  const rightSummary = isBookSpread ? rawRightSummary : undefined;
  const companionPageId =
    isBookSpread && leftSummary && rightSummary
      ? leftSummary.id === activePageId
        ? rightSummary.id
        : leftSummary.id
      : null;

  const hydrateFetchedPage = React.useCallback(
    (
      serverPage: NotebookPage,
      storedDraft: PageDraftRecord | null,
      allowRecoveryPrompt: boolean,
    ) => {
      const coordinator = coordinatorRef.current;
      if (coordinator) {
        const initialSnap = coordinator.registerPage(
          serverPage.id,
          serverPage.title,
          serverPage.revision,
          serverPage.documentVersion,
          serverPage.document,
        );
        setSaveSnapshots((prev) => ({ ...prev, [serverPage.id]: initialSnap }));
      }

      const cachedInMemory = pageDraftsRef.current.get(serverPage.id);
      if (cachedInMemory) {
        setSingleLoadedPage({
          ...serverPage,
          document: cachedInMemory as unknown as NotebookPage['document'],
        });
        return;
      }

      setSingleLoadedPage(serverPage);
      if (allowRecoveryPrompt && storedDraft && storedDraft.syncStatus !== 'synced') {
        setRecoveryPrompt((prev) => prev ?? { draft: storedDraft, serverPage });
      }
    },
    [setSingleLoadedPage],
  );

  // Fetch active page AND check IndexedDB for unsynchronized local recovery drafts.
  React.useEffect(() => {
    if (!activePageId || !userId) return;
    // When clicking between two already-loaded pages in the same spread, avoid redundant refetch flicker.
    if (isBookSpread && pagesDataRef.current[activePageId]) {
      setLoadingPage(false);
      return;
    }
    let cancelled = false;
    const draftStore = getBrowserDraftStore();

    Promise.all([
      fetchNotebookPage(notebookId, activePageId),
      draftStore.getDraft(userId, notebookId, activePageId),
    ])
      .then(([serverPage, draftResult]) => {
        if (cancelled) return;
        const storedDraft = draftResult.ok ? draftResult.value : null;
        hydrateFetchedPage(serverPage, storedDraft, true);
        setLoadingPage(false);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadingPage(false);
          setFeedback({
            ok: false,
            text: err instanceof ApiClientError ? err.message : 'Could not load selected page.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [notebookId, activePageId, userId, isBookSpread, hydrateFetchedPage]);

  // In book-spread mode (>1440px), load the facing companion page alongside the active page.
  React.useEffect(() => {
    if (!companionPageId || !userId) return;
    if (pagesDataRef.current[companionPageId]) return;
    let cancelled = false;
    const draftStore = getBrowserDraftStore();

    Promise.all([
      fetchNotebookPage(notebookId, companionPageId),
      draftStore.getDraft(userId, notebookId, companionPageId),
    ])
      .then(([serverPage, draftResult]) => {
        if (cancelled) return;
        const storedDraft = draftResult.ok ? draftResult.value : null;
        hydrateFetchedPage(serverPage, storedDraft, true);
      })
      .catch(() => {
        // Companion page errors shouldn't block editing the active page.
      });

    return () => {
      cancelled = true;
    };
  }, [notebookId, companionPageId, userId, hydrateFetchedPage]);

  const selectPageById = (pageId: string) => {
    if (pageId === activePageId) return;
    setSelectedObjectIds([]);
    setFlowImageSelection(null);
    const inCurrentSpread =
      isBookSpread && (pageId === leftSummary?.id || pageId === rightSummary?.id);

    // Flush departing page(s) in the background when turning spreads or switching pages.
    if (!inCurrentSpread) {
      if (coordinatorRef.current) {
        if (activePageId) void coordinatorRef.current.flushPage(activePageId);
        if (companionPageId) void coordinatorRef.current.flushPage(companionPageId);
      }
      if (canvasCoordinatorRef.current) {
        if (activePageId) void canvasCoordinatorRef.current.flushPage(activePageId);
        if (companionPageId) void canvasCoordinatorRef.current.flushPage(companionPageId);
      }
    }

    if (!inCurrentSpread && !pagesDataRef.current[pageId]) {
      setLoadingPage(true);
    }
    setActivePageId(pageId);
    const bound = editorsByPageRef.current.get(pageId) ?? null;
    if (bound) setEditorInstance(bound);
  };

  const canDelete = pages.length > 1 && Boolean(currentSummary);
  const activeSnapshot = activePageId ? (saveSnapshots[activePageId] ?? null) : null;
  const isCurrentPageDirty = Boolean(activeSnapshot?.hasUnsavedChanges);
  const savingDoc = activeSnapshot?.status === 'saving' || activeSnapshot?.status === 'retrying';

  // Load positioned canvas objects (with offline draft recovery) for active and companion pages.
  React.useEffect(() => {
    if (!activePageId || !userId) return;
    const targets = [activePageId, companionPageId].filter((id): id is string => Boolean(id));
    let cancelled = false;
    const canvasDraftStore = getBrowserCanvasDraftStore();

    for (const targetId of targets) {
      Promise.all([
        listPageObjects(notebookId, targetId),
        canvasDraftStore.getDraft(userId, notebookId, targetId),
      ])
        .then(([serverObjs, draftRes]) => {
          if (cancelled) return;
          const serverRev = pages.find((p) => p.id === targetId)?.canvasRevision ?? 1;
          const draft = draftRes.ok ? draftRes.value : null;
          if (draft && draft.syncStatus !== 'synced') {
            setPageObjectsByPage((prev) => ({ ...prev, [targetId]: draft.objects }));
            const snap = canvasCoordinatorRef.current?.registerPage(
              targetId,
              draft.baseCanvasRevision,
              serverObjs,
            );
            canvasCoordinatorRef.current?.enqueueChange(targetId, draft.objects);
            if (snap) {
              setCanvasSnapshots((prev) => ({ ...prev, [targetId]: snap }));
            }
          } else {
            setPageObjectsByPage((prev) => ({ ...prev, [targetId]: serverObjs }));
            const snap = canvasCoordinatorRef.current?.registerPage(
              targetId,
              serverRev,
              serverObjs,
            );
            if (snap) {
              setCanvasSnapshots((prev) => ({ ...prev, [targetId]: snap }));
            }
          }
        })
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
  }, [notebookId, activePageId, companionPageId, userId, pages]);

  const syncCanvasHistoryFlags = React.useCallback((pageId: string) => {
    setCanvasHistoryFlags((prev) => ({
      ...prev,
      [pageId]: {
        canUndo: canvasHistoryRef.current.canUndo(pageId),
        canRedo: canvasHistoryRef.current.canRedo(pageId),
      },
    }));
  }, []);

  const handleCommitCanvasObjects = React.useCallback(
    (pageId: string, nextObjects: PageObject[], recordHistory = true) => {
      setPageObjectsByPage((prev) => {
        const current = prev[pageId] ?? [];
        if (recordHistory) {
          canvasHistoryRef.current.push(pageId, current);
        }
        return { ...prev, [pageId]: nextObjects };
      });
      if (recordHistory) {
        syncCanvasHistoryFlags(pageId);
      }
      canvasCoordinatorRef.current?.enqueueChange(pageId, nextObjects);
    },
    [syncCanvasHistoryFlags],
  );

  const handleCanvasUndo = React.useCallback(() => {
    if (!activePageId) return;
    const current = pageObjectsByPage[activePageId] ?? [];
    const prevObjs = canvasHistoryRef.current.undo(activePageId, current);
    if (prevObjs) {
      setPageObjectsByPage((prev) => ({ ...prev, [activePageId]: prevObjs }));
      syncCanvasHistoryFlags(activePageId);
      canvasCoordinatorRef.current?.enqueueChange(activePageId, prevObjs);
      setSelectedObjectIds([]);
    }
  }, [activePageId, pageObjectsByPage, syncCanvasHistoryFlags]);

  const handleCanvasRedo = React.useCallback(() => {
    if (!activePageId) return;
    const current = pageObjectsByPage[activePageId] ?? [];
    const nextObjs = canvasHistoryRef.current.redo(activePageId, current);
    if (nextObjs) {
      setPageObjectsByPage((prev) => ({ ...prev, [activePageId]: nextObjs }));
      syncCanvasHistoryFlags(activePageId);
      canvasCoordinatorRef.current?.enqueueChange(activePageId, nextObjs);
      setSelectedObjectIds([]);
    }
  }, [activePageId, pageObjectsByPage, syncCanvasHistoryFlags]);

  const handleGroupSelected = React.useCallback(() => {
    if (!activePageId || selectedObjectIds.length < 2) return;
    const groupId = generateClientObjectId().slice(0, 16);
    const current = pageObjectsByPage[activePageId] ?? [];
    const next = current.map((obj) =>
      selectedObjectIds.includes(obj.id) ? { ...obj, groupId } : obj,
    );
    handleCommitCanvasObjects(activePageId, next, true);
  }, [activePageId, selectedObjectIds, pageObjectsByPage, handleCommitCanvasObjects]);

  const handleUngroupSelected = React.useCallback(() => {
    if (!activePageId || selectedObjectIds.length === 0) return;
    const current = pageObjectsByPage[activePageId] ?? [];
    const groupIds = new Set(
      current
        .filter((o) => selectedObjectIds.includes(o.id) && o.groupId)
        .map((o) => o.groupId as string),
    );
    if (groupIds.size === 0) return;
    const next = current.map((obj) =>
      obj.groupId && groupIds.has(obj.groupId) ? { ...obj, groupId: null } : obj,
    );
    handleCommitCanvasObjects(activePageId, next, true);
  }, [activePageId, selectedObjectIds, pageObjectsByPage, handleCommitCanvasObjects]);

  const handleToggleLockSelected = React.useCallback(() => {
    if (!activePageId || selectedObjectIds.length === 0) return;
    const current = pageObjectsByPage[activePageId] ?? [];
    const anyLocked = current.some((o) => selectedObjectIds.includes(o.id) && o.locked);
    const next = current.map((obj) =>
      selectedObjectIds.includes(obj.id) ? { ...obj, locked: !anyLocked } : obj,
    );
    handleCommitCanvasObjects(activePageId, next, true);
  }, [activePageId, selectedObjectIds, pageObjectsByPage, handleCommitCanvasObjects]);

  const handleDeleteSelectedObjects = React.useCallback(() => {
    if (!activePageId || selectedObjectIds.length === 0) return;
    const current = pageObjectsByPage[activePageId] ?? [];
    const next = current.filter((o) => !selectedObjectIds.includes(o.id) || o.locked);
    handleCommitCanvasObjects(activePageId, next, true);
    setSelectedObjectIds([]);
  }, [activePageId, selectedObjectIds, pageObjectsByPage, handleCommitCanvasObjects]);

  const handleCommitObjectChange = React.useCallback(
    async (pageId: string, objectId: string, patch: UpdatePageObjectPayload) => {
      setPageObjectsByPage((prev) => ({
        ...prev,
        [pageId]: (prev[pageId] ?? []).map((obj) =>
          obj.id === objectId
            ? {
                ...obj,
                ...patch,
                style: patch.style ? { ...obj.style, ...patch.style } : obj.style,
              }
            : obj,
        ),
      }));
      try {
        const updated = await updatePageObject(notebookId, pageId, objectId, patch);
        setPageObjectsByPage((prev) => ({
          ...prev,
          [pageId]: (prev[pageId] ?? []).map((obj) => (obj.id === objectId ? updated : obj)),
        }));
      } catch (err) {
        setFeedback({
          ok: false,
          text: err instanceof ApiClientError ? err.message : 'Could not update floating image.',
        });
        const refreshed = await listPageObjects(notebookId, pageId).catch(() => null);
        if (refreshed) {
          setPageObjectsByPage((prev) => ({ ...prev, [pageId]: refreshed }));
        }
      }
    },
    [notebookId],
  );

  const handleDeleteObject = React.useCallback(
    async (pageId: string, objectId: string) => {
      try {
        await deletePageObject(notebookId, pageId, objectId);
        setPageObjectsByPage((prev) => ({
          ...prev,
          [pageId]: (prev[pageId] ?? []).filter((obj) => obj.id !== objectId),
        }));
        setSelectedObjectIds((prev) => prev.filter((id) => id !== objectId));
      } catch (err) {
        setFeedback({
          ok: false,
          text: err instanceof ApiClientError ? err.message : 'Could not delete floating image.',
        });
      }
    },
    [notebookId],
  );

  const handleDuplicateObject = React.useCallback(
    async (pageId: string, objectId: string) => {
      try {
        const duplicated = await duplicatePageObject(notebookId, pageId, objectId);
        setPageObjectsByPage((prev) => ({
          ...prev,
          [pageId]: [...(prev[pageId] ?? []), duplicated],
        }));
        setSelectedObjectIds([duplicated.id]);
      } catch (err) {
        setFeedback({
          ok: false,
          text: err instanceof ApiClientError ? err.message : 'Could not duplicate floating image.',
        });
      }
    },
    [notebookId],
  );

  const handleZOrderObject = React.useCallback(
    async (pageId: string, objectId: string, action: PageObjectZOrderAction) => {
      try {
        const reordered = await updatePageObjectZOrder(notebookId, pageId, objectId, action);
        setPageObjectsByPage((prev) => ({ ...prev, [pageId]: reordered }));
      } catch (err) {
        setFeedback({
          ok: false,
          text: err instanceof ApiClientError ? err.message : 'Could not update image order.',
        });
      }
    },
    [notebookId],
  );

  const selectedObject = React.useMemo(() => {
    if (!selectedObjectId || !activePageId) return null;
    const all = Object.values(pageObjectsByPage).flat();
    return all.find((obj) => obj.id === selectedObjectId) ?? null;
  }, [selectedObjectId, activePageId, pageObjectsByPage]);

  const activeInspectorValues: ImageInspectorValues | null = React.useMemo(() => {
    if (selectedObject && selectedObject.type === 'image') {
      return {
        kind: 'floating',
        src: selectedObject.src,
        alt: selectedObject.alt,
        caption: selectedObject.caption,
        widthMm: selectedObject.widthMm,
        heightMm: selectedObject.heightMm,
        aspectLocked: selectedObject.aspectLocked,
        rotation: selectedObject.rotation,
        flipX: selectedObject.flipX,
        flipY: selectedObject.flipY,
        crop: selectedObject.crop,
        opacity: selectedObject.opacity,
        borderRadius: selectedObject.style.borderRadius,
        borderWidth: selectedObject.style.borderWidth,
        borderColor: selectedObject.style.borderColor,
        shadow: selectedObject.style.shadow,
        layer: selectedObject.layer,
        locked: selectedObject.locked,
      };
    }
    if (flowImageSelection) {
      return {
        kind: 'flow',
        src: flowImageSelection.attrs.src,
        alt: flowImageSelection.attrs.alt ?? '',
        caption: flowImageSelection.attrs.caption ?? '',
        widthPercent: flowImageSelection.attrs.widthPercent ?? 100,
        aspectLocked: flowImageSelection.attrs.aspectLocked ?? true,
        rotation: flowImageSelection.attrs.rotation ?? 0,
        flipX: Boolean(flowImageSelection.attrs.flipX),
        flipY: Boolean(flowImageSelection.attrs.flipY),
        crop: flowImageSelection.attrs.crop ?? null,
        opacity: flowImageSelection.attrs.opacity ?? 1,
        borderRadius: flowImageSelection.attrs.borderRadius ?? 8,
        borderWidth: flowImageSelection.attrs.borderWidth ?? 0,
        borderColor: flowImageSelection.attrs.borderColor ?? 'transparent',
        shadow: flowImageSelection.attrs.shadow ?? 'none',
        layout: flowImageSelection.attrs.layout ?? 'block',
        align: flowImageSelection.attrs.align ?? 'center',
      };
    }
    return null;
  }, [selectedObject, flowImageSelection]);

  const handleInspectorChange = React.useCallback(
    (patch: Partial<ImageInspectorValues>) => {
      if (selectedObject) {
        const objPatch: UpdatePageObjectPayload = {
          expectedRevision: selectedObject.revision,
          ...(patch.widthMm !== undefined ? { widthMm: patch.widthMm } : {}),
          ...(patch.heightMm !== undefined ? { heightMm: patch.heightMm } : {}),
          ...(patch.aspectLocked !== undefined ? { aspectLocked: patch.aspectLocked } : {}),
          ...(patch.rotation !== undefined ? { rotation: patch.rotation } : {}),
          ...(patch.flipX !== undefined ? { flipX: patch.flipX } : {}),
          ...(patch.flipY !== undefined ? { flipY: patch.flipY } : {}),
          ...(patch.crop !== undefined ? { crop: patch.crop } : {}),
          ...(patch.opacity !== undefined ? { opacity: patch.opacity } : {}),
          ...(patch.alt !== undefined ? { alt: patch.alt } : {}),
          ...(patch.caption !== undefined ? { caption: patch.caption } : {}),
          ...(patch.layer !== undefined ? { layer: patch.layer } : {}),
          ...(patch.locked !== undefined ? { locked: patch.locked } : {}),
          ...(patch.borderRadius !== undefined ||
          patch.borderWidth !== undefined ||
          patch.borderColor !== undefined ||
          patch.shadow !== undefined
            ? {
                style: {
                  ...(patch.borderRadius !== undefined ? { borderRadius: patch.borderRadius } : {}),
                  ...(patch.borderWidth !== undefined ? { borderWidth: patch.borderWidth } : {}),
                  ...(patch.borderColor !== undefined ? { borderColor: patch.borderColor } : {}),
                  ...(patch.shadow !== undefined ? { shadow: patch.shadow } : {}),
                },
              }
            : {}),
        };
        void handleCommitObjectChange(selectedObject.pageId, selectedObject.id, objPatch);
        return;
      }

      if (flowImageSelection && editorInstance) {
        const attrPatch: Record<string, unknown> = { ...patch };
        delete attrPatch.kind;
        editorInstance
          .chain()
          .focus()
          .setNodeSelection(flowImageSelection.pos)
          .updateAttributes('mediaEmbed', attrPatch)
          .run();
        setFlowImageSelection((prev) =>
          prev ? { ...prev, attrs: { ...prev.attrs, ...attrPatch } } : null,
        );
      }
    },
    [selectedObject, flowImageSelection, editorInstance, handleCommitObjectChange],
  );

  const handleResetInspector = React.useCallback(() => {
    handleInspectorChange({
      rotation: 0,
      flipX: false,
      flipY: false,
      crop: null,
      opacity: 1,
      borderRadius: 8,
      borderWidth: 0,
      borderColor: 'transparent',
      shadow: 'none',
      ...(selectedObject ? {} : { widthPercent: 100 }),
    });
  }, [handleInspectorChange, selectedObject]);

  const handleConvertFlowToFloating = React.useCallback(async () => {
    if (!flowImageSelection || !editorInstance) return;
    try {
      const created = await createPageObject(notebookId, flowImageSelection.pageId, {
        assetId: flowImageSelection.attrs.assetId,
        alt: flowImageSelection.attrs.alt,
        caption: flowImageSelection.attrs.caption,
      });
      setPageObjectsByPage((prev) => ({
        ...prev,
        [flowImageSelection.pageId]: [...(prev[flowImageSelection.pageId] ?? []), created],
      }));
      editorInstance
        .chain()
        .focus()
        .setNodeSelection(flowImageSelection.pos)
        .deleteSelection()
        .run();
      setFlowImageSelection(null);
      setSelectedObjectIds([created.id]);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiClientError ? err.message : 'Could not convert image to floating.',
      });
    }
  }, [flowImageSelection, editorInstance, notebookId]);

  const handleSelectAssetFromLibrary = React.useCallback(
    async (asset: AssetSummary, insertAs: 'flow' | 'floating') => {
      if (!activePageId) return;
      if (assetLibraryState.mode === 'replace') {
        if (selectedObject) {
          await handleCommitObjectChange(selectedObject.pageId, selectedObject.id, {
            assetId: asset.id,
            expectedRevision: selectedObject.revision,
          });
        } else if (flowImageSelection && editorInstance) {
          editorInstance
            .chain()
            .focus()
            .setNodeSelection(flowImageSelection.pos)
            .updateAttributes('mediaEmbed', {
              assetId: asset.id,
              src: asset.optimizedUrl || asset.secureUrl,
            })
            .run();
        }
        return;
      }

      if (insertAs === 'floating') {
        try {
          const created = await createPageObject(notebookId, activePageId, {
            assetId: asset.id,
          });
          setPageObjectsByPage((prev) => ({
            ...prev,
            [activePageId]: [...(prev[activePageId] ?? []), created],
          }));
          setFlowImageSelection(null);
          setSelectedObjectIds([created.id]);
        } catch (err) {
          setFeedback({
            ok: false,
            text: err instanceof ApiClientError ? err.message : 'Could not insert floating image.',
          });
        }
      } else if (editorInstance) {
        editorInstance
          .chain()
          .focus()
          .insertMediaEmbed({
            assetId: asset.id,
            src: asset.optimizedUrl || asset.secureUrl,
            alt: `Image ${asset.format ?? ''}`.trim(),
            caption: '',
            widthPercent: 100,
            layout: 'block',
          })
          .run();
      }
    },
    [
      activePageId,
      assetLibraryState.mode,
      selectedObject,
      flowImageSelection,
      editorInstance,
      notebookId,
      handleCommitObjectChange,
    ],
  );

  const leftPage = leftSummary ? (pagesData[leftSummary.id] ?? null) : null;
  const rightPage = rightSummary ? (pagesData[rightSummary.id] ?? null) : null;

  const registerPageEditor = React.useCallback((pageId: string, editor: Editor | null) => {
    if (editor) {
      editorsByPageRef.current.set(pageId, editor);
      if (activePageIdRef.current === pageId) {
        setEditorInstance(editor);
      }
    } else {
      const prev = editorsByPageRef.current.get(pageId);
      editorsByPageRef.current.delete(pageId);
      if (prev) {
        setEditorInstance((current) => (current === prev ? null : current));
      }
    }
  }, []);

  const leftSummaryId = leftSummary?.id ?? null;
  const rightSummaryId = rightSummary?.id ?? null;

  const handleLeftEditorReady = React.useCallback(
    (editor: Editor | null) => {
      const targetId = isBookSpread ? leftSummaryId : activePageId;
      if (targetId) registerPageEditor(targetId, editor);
    },
    [isBookSpread, leftSummaryId, activePageId, registerPageEditor],
  );

  const handleRightEditorReady = React.useCallback(
    (editor: Editor | null) => {
      if (rightSummaryId) registerPageEditor(rightSummaryId, editor);
    },
    [rightSummaryId, registerPageEditor],
  );

  const handleEditorFocus = React.useCallback((pageId: string, editor: Editor) => {
    editorsByPageRef.current.set(pageId, editor);
    setEditorInstance(editor);
    if (activePageIdRef.current !== pageId) {
      setActivePageId(pageId);
    }
  }, []);

  const handleActivatePage = React.useCallback((pageId: string) => {
    if (activePageIdRef.current !== pageId) {
      setActivePageId(pageId);
    }
    const existing = editorsByPageRef.current.get(pageId);
    if (existing) {
      setEditorInstance(existing);
    }
  }, []);

  const handleCreatePage = async (payload: CreatePagePayload) => {
    if (activePageId && coordinatorRef.current) {
      await coordinatorRef.current.flushPage(activePageId);
    }
    const created = await createNotebookPage(notebookId, payload);
    const { document: _doc, ...summary } = created;
    void _doc;
    setPages((prev) => [...prev, summary].sort((a, b) => a.pageNumber - b.pageNumber));
    setSingleLoadedPage(created);
    setActivePageId(created.id);
    if (coordinatorRef.current) {
      const snap = coordinatorRef.current.registerPage(
        created.id,
        created.title,
        created.revision,
        created.documentVersion,
        created.document,
      );
      setSaveSnapshots((prev) => ({ ...prev, [created.id]: snap }));
    }
    setFeedback({ ok: true, text: `Added "${created.title}" (Page ${created.pageNumber}).` });
  };

  const handleSaveSettings = async (payload: UpdatePageSettingsPayload) => {
    if (!activePageId) return;
    const expectedRevision =
      coordinatorRef.current?.getSnapshot(activePageId)?.serverRevision ?? activePage?.revision;
    const updated = await updatePageSettings(notebookId, activePageId, {
      ...payload,
      expectedRevision,
    });
    const { document: _doc, ...summary } = updated;
    void _doc;
    coordinatorRef.current?.syncServerRevision(updated.id, updated.revision, updated.title);
    setSingleLoadedPage({
      ...updated,
      document:
        (pageDraftsRef.current.get(updated.id) as unknown as NotebookPage['document']) ??
        updated.document,
    });
    setPages((prev) => prev.map((p) => (p.id === updated.id ? summary : p)));
    setFeedback({ ok: true, text: 'Page settings saved.' });
  };

  const handleDocumentChange = React.useCallback((pageId: string, doc: TiptapDoc) => {
    pageDraftsRef.current.set(pageId, doc);
    const meta = pagesDataRef.current[pageId];
    coordinatorRef.current?.enqueueEdit(
      pageId,
      doc,
      meta?.documentVersion ?? 1,
      meta?.title ?? 'Untitled Page',
    );
  }, []);

  const handleSaveCurrentDocument = async () => {
    if (!activePageId || !coordinatorRef.current) return;
    setFeedback(null);
    await coordinatorRef.current.flushPage(activePageId);
  };

  const handleDuplicate = async () => {
    if (!activePageId) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      // Ensure latest edits are persisted to server before duplicating.
      if (coordinatorRef.current) {
        await coordinatorRef.current.flushPage(activePageId);
      }
      const created = await duplicateNotebookPage(notebookId, activePageId);
      const { document: _doc, ...summary } = created;
      void _doc;
      setPages((prev) => [...prev, summary].sort((a, b) => a.pageNumber - b.pageNumber));
      setSingleLoadedPage(created);
      setActivePageId(created.id);
      setFeedback({
        ok: true,
        text: `Duplicated as "${created.title}" (Page ${created.pageNumber}).`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiClientError ? err.message : 'Could not duplicate page.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!activePageId || pages.length <= 1) return;
    const deletedId = activePageId;
    const deletedTitle = currentSummary?.title ?? 'page';
    const nextId = pickNeighborPageId(pages, deletedId);

    setBusyAction(true);
    setFeedback(null);
    try {
      await deleteNotebookPage(notebookId, deletedId);
      pageDraftsRef.current.delete(deletedId);
      editorsByPageRef.current.delete(deletedId);
      coordinatorRef.current?.disposePage(deletedId);
      setPagesData((prev) => {
        const next = { ...prev };
        delete next[deletedId];
        return next;
      });
      setSaveSnapshots((prev) => {
        const next = { ...prev };
        delete next[deletedId];
        return next;
      });
      const refreshed = await listNotebookPages(notebookId);
      setPages(refreshed);
      // Sync updated pageNumbers and renumbered default titles into cached spread pages.
      setPagesData((prev) => {
        const next = { ...prev };
        for (const p of refreshed) {
          const existing = next[p.id];
          if (existing) {
            next[p.id] = { ...existing, pageNumber: p.pageNumber, title: p.title };
          }
        }
        return next;
      });
      const targetId =
        nextId && refreshed.some((p) => p.id === nextId) ? nextId : (refreshed[0]?.id ?? null);
      setActivePageId(targetId);
      setDeleteConfirmOpen(false);
      setFeedback({ ok: true, text: `Deleted "${deletedTitle}" and renumbered remaining pages.` });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiClientError ? err.message : 'Could not delete page.',
      });
      setDeleteConfirmOpen(false);
    } finally {
      setBusyAction(false);
    }
  };

  const handleMovePage = async (fromIndex: number, toIndex: number) => {
    if (reordering || fromIndex === toIndex) return;
    const previousPages = pages;
    const nextPages = reorderItems(previousPages, fromIndex, toIndex).map((page, idx) => ({
      ...page,
      pageNumber: idx + 1,
    }));

    setPages(nextPages);
    setPagesData((prev) => {
      const next = { ...prev };
      for (const p of nextPages) {
        const existing = next[p.id];
        if (existing) {
          next[p.id] = { ...existing, pageNumber: p.pageNumber };
        }
      }
      return next;
    });
    setReordering(true);
    setFeedback(null);

    try {
      const persisted = await reorderNotebookPages(
        notebookId,
        nextPages.map((p) => p.id),
      );
      setPages(persisted);
      setPagesData((prev) => {
        const next = { ...prev };
        for (const p of persisted) {
          const existing = next[p.id];
          if (existing) {
            next[p.id] = { ...existing, pageNumber: p.pageNumber, title: p.title };
          }
        }
        return next;
      });
      setFeedback({ ok: true, text: 'Page order saved.' });
    } catch (err) {
      setPages(previousPages);
      setPagesData((prev) => {
        const next = { ...prev };
        for (const p of previousPages) {
          const existing = next[p.id];
          if (existing) {
            next[p.id] = { ...existing, pageNumber: p.pageNumber };
          }
        }
        return next;
      });
      setFeedback({
        ok: false,
        text: err instanceof ApiClientError ? err.message : 'Could not save page order.',
      });
    } finally {
      setReordering(false);
    }
  };

  const handleRestoreDraft = async () => {
    if (!recoveryPrompt || !coordinatorRef.current) return;
    const { draft, serverPage } = recoveryPrompt;
    setResolvingConflict(true);
    try {
      pageDraftsRef.current.set(serverPage.id, draft.document);
      setSingleLoadedPage({
        ...serverPage,
        document: draft.document as unknown as NotebookPage['document'],
      });
      bumpReplaceDocToken(serverPage.id);
      await coordinatorRef.current.restoreLocalDraft(
        serverPage.id,
        draft.document,
        draft.baseRevision,
        serverPage,
      );
      setRecoveryPrompt(null);
      if (draft.baseRevision === serverPage.revision) {
        setFeedback({ ok: true, text: 'Local draft restored and queued for autosave.' });
      } else {
        setActivePageId(serverPage.id);
        setConflictDialogOpen(true);
      }
    } finally {
      setResolvingConflict(false);
    }
  };

  const handleKeepServerFromRecovery = async () => {
    if (!recoveryPrompt || !coordinatorRef.current) return;
    const { serverPage } = recoveryPrompt;
    setResolvingConflict(true);
    try {
      pageDraftsRef.current.delete(serverPage.id);
      await coordinatorRef.current.resolveKeepServer(serverPage.id, serverPage);
      setSingleLoadedPage(serverPage);
      bumpReplaceDocToken(serverPage.id);
      setRecoveryPrompt(null);
      setFeedback({ ok: true, text: 'Kept the server version and removed the stale local draft.' });
    } finally {
      setResolvingConflict(false);
    }
  };

  const handleConflictKeepLocal = async (latestServerRevision: number) => {
    if (!activePageId || !coordinatorRef.current) return;
    setResolvingConflict(true);
    try {
      const saved = await coordinatorRef.current.resolveKeepLocal(
        activePageId,
        latestServerRevision,
      );
      if (saved) {
        setConflictDialogOpen(false);
        setFeedback({
          ok: true,
          text: `Saved your local version as revision v${saved.revision}.`,
        });
      }
    } finally {
      setResolvingConflict(false);
    }
  };

  const handleConflictKeepServer = async () => {
    const serverPage = activeSnapshot?.conflict?.serverPage;
    if (!activePageId || !serverPage || !coordinatorRef.current) return;
    setResolvingConflict(true);
    try {
      pageDraftsRef.current.delete(activePageId);
      await coordinatorRef.current.resolveKeepServer(activePageId, serverPage);
      setSingleLoadedPage(serverPage);
      bumpReplaceDocToken(activePageId);
      setConflictDialogOpen(false);
      setFeedback({ ok: true, text: 'Loaded the latest server version.' });
    } finally {
      setResolvingConflict(false);
    }
  };

  const handleEnsurePagePersisted = React.useCallback(
    async (pageId: string): Promise<{ ok: boolean; revision: number; error?: string }> => {
      const coordinator = coordinatorRef.current;
      const fallbackRevision = pagesDataRef.current[pageId]?.revision ?? 1;
      if (!coordinator) {
        return { ok: true, revision: fallbackRevision };
      }

      const before = coordinator.getSnapshot(pageId);
      if (before?.status === 'conflict') {
        return {
          ok: false,
          revision: before.serverRevision,
          error: 'Please resolve the existing revision conflict first.',
        };
      }
      if (before?.status === 'offline') {
        return {
          ok: false,
          revision: before.serverRevision,
          error: 'You are offline. Reconnect so your latest changes can save first.',
        };
      }

      if (before?.hasUnsavedChanges) {
        await coordinator.flushPage(pageId);
        const after = coordinator.getSnapshot(pageId);
        if (
          after?.hasUnsavedChanges ||
          after?.status === 'error' ||
          after?.status === 'conflict' ||
          after?.status === 'offline'
        ) {
          return {
            ok: false,
            revision: after?.serverRevision ?? fallbackRevision,
            error: after?.lastError ?? 'Could not save pending changes.',
          };
        }
        return { ok: true, revision: after?.serverRevision ?? fallbackRevision };
      }

      return { ok: true, revision: before?.serverRevision ?? fallbackRevision };
    },
    [],
  );

  const handleVersionRestored = React.useCallback(
    async (result: RestorePageVersionResponse) => {
      const restoredPage = result.page;
      pageDraftsRef.current.delete(restoredPage.id);
      if (coordinatorRef.current) {
        await coordinatorRef.current.resolveKeepServer(restoredPage.id, restoredPage);
      }
      setSingleLoadedPage(restoredPage);
      const { document: _doc, ...summary } = restoredPage;
      void _doc;
      setPages((prev) => prev.map((p) => (p.id === restoredPage.id ? summary : p)));
      bumpReplaceDocToken(restoredPage.id);
      setFeedback({
        ok: true,
        text: `Restored historical version as revision v${restoredPage.revision}.`,
      });
    },
    [setSingleLoadedPage, bumpReplaceDocToken],
  );

  const handleVersionConflict = React.useCallback(async (pageId: string) => {
    setActivePageId(pageId);
    if (coordinatorRef.current) {
      await coordinatorRef.current.flushPage(pageId);
    }
    setConflictDialogOpen(true);
  }, []);

  const canPrev = isBookSpread ? spreadStart > 0 : activeIndex > 0;
  const canNext = isBookSpread
    ? spreadStart + 2 < pages.length
    : activeIndex >= 0 && activeIndex < pages.length - 1;

  const handlePrev = () => {
    if (isBookSpread) {
      const target = pages[Math.max(0, spreadStart - 2)];
      if (spreadStart > 0 && target) selectPageById(target.id);
      return;
    }
    if (activeIndex > 0) {
      const target = pages[activeIndex - 1];
      if (target) selectPageById(target.id);
    }
  };

  const handleNext = () => {
    if (isBookSpread) {
      const nextSpreadStart = spreadStart + 2;
      const target = pages[nextSpreadStart];
      if (nextSpreadStart < pages.length && target) selectPageById(target.id);
      return;
    }
    if (activeIndex >= 0 && activeIndex < pages.length - 1) {
      const target = pages[activeIndex + 1];
      if (target) selectPageById(target.id);
    }
  };

  if (loadingList) {
    return (
      <Card>
        <CardContent
          className="flex items-center justify-center py-20 text-muted-foreground"
          role="status"
        >
          <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
          Loading pages…
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-3 p-8">
          <p className="text-sm text-destructive">{error}</p>
          <Button type="button" variant="outline" size="sm" onClick={retryLoad}>
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <section aria-label="Notebook pages" className="space-y-4">
      {feedback ? (
        <div
          role={feedback.ok ? 'status' : 'alert'}
          className={
            feedback.ok
              ? 'flex items-center justify-between rounded-lg border border-primary/30 bg-accent/50 px-4 py-2.5 text-sm'
              : 'flex items-center justify-between rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
          }
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setFeedback(null)}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="overflow-clip rounded-xl border border-border/80 bg-card shadow-sm">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-3 py-2.5 sm:px-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <Tooltip content={railOpen ? 'Hide pages panel' : 'Show pages panel'}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Toggle pages panel"
                className="hidden lg:inline-flex"
                onClick={() => setRailOpen((prev) => !prev)}
              >
                <PanelLeft className="size-4" aria-hidden="true" />
              </Button>
            </Tooltip>
            <Tooltip content="Open pages panel">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="lg:hidden"
                onClick={() => setMobileRailOpen(true)}
              >
                <PanelLeft className="size-4" aria-hidden="true" />
                Pages
              </Button>
            </Tooltip>

            <Tooltip content="Add a new page">
              <Button
                type="button"
                size="sm"
                onClick={() => setAddOpen(true)}
                disabled={busyAction}
              >
                <Plus className="size-4" aria-hidden="true" />
                Add Page
              </Button>
            </Tooltip>
            <Tooltip content={isCurrentPageDirty ? 'Save page changes now' : 'All changes saved'}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={
                  !isCurrentPageDirty ||
                  savingDoc ||
                  busyAction ||
                  activeSnapshot?.status === 'conflict'
                }
                onClick={() => void handleSaveCurrentDocument()}
              >
                {savingDoc ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="size-4" aria-hidden="true" />
                )}
                {activeSnapshot?.status === 'saving'
                  ? 'Saving…'
                  : isCurrentPageDirty
                    ? 'Save now'
                    : 'Saved'}
              </Button>
            </Tooltip>
            <Tooltip content="Duplicate current page">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!activePage || busyAction}
                onClick={handleDuplicate}
              >
                <Copy className="size-4" aria-hidden="true" />
                Duplicate
              </Button>
            </Tooltip>
            <Tooltip content="Page title, size, orientation & background">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!activePage || busyAction}
                onClick={() => setSettingsOpen(true)}
              >
                <Settings2 className="size-4" aria-hidden="true" />
                Page Settings
              </Button>
            </Tooltip>
            <Tooltip content="View page version history">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!activePage || busyAction}
                onClick={() => setHistoryOpen(true)}
              >
                <History className="size-4" aria-hidden="true" />
                History
              </Button>
            </Tooltip>
            <Tooltip content="Open Notebook AI Assistant">
              <Button
                type="button"
                variant={notebookAiOpen ? 'secondary' : 'outline'}
                size="sm"
                disabled={!activePage}
                onClick={() => setNotebookAiOpen((prev) => !prev)}
              >
                <Sparkles className="size-4 text-primary" aria-hidden="true" />
                Notebook AI
              </Button>
            </Tooltip>
            <Tooltip
              content={
                !canDelete ? 'A notebook must keep at least one page.' : 'Delete current page'
              }
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!canDelete || busyAction}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setDeleteConfirmOpen(true)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Delete Page
              </Button>
            </Tooltip>
          </div>

          <div className="flex items-center gap-1.5">
            <Tooltip content={isBookSpread ? 'Previous spread' : 'Previous page'}>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-8"
                aria-label={isBookSpread ? 'Previous spread' : 'Previous page'}
                disabled={!canPrev}
                onClick={handlePrev}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
            </Tooltip>

            <Select
              ariaLabel="Jump to page"
              tooltip="Jump to page"
              value={activePageId ?? ''}
              onValueChange={(val) => selectPageById(val)}
              options={pages.map((p) => ({
                value: p.id,
                label: `Page ${p.pageNumber} of ${pages.length}`,
              }))}
              className="h-8 w-[124px] px-2.5 font-mono text-xs"
              contentClassName="min-w-[140px]"
              align="end"
            />

            <Tooltip content={isBookSpread ? 'Next spread' : 'Next page'}>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-8"
                aria-label={isBookSpread ? 'Next spread' : 'Next page'}
                disabled={!canNext}
                onClick={handleNext}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </Tooltip>
          </div>
        </div>

        {/* Workspace body: Thumbnail Rail + Page Desk */}
        <div className="flex min-h-[540px]">
          {railOpen ? (
            <aside className="hidden w-56 shrink-0 border-r border-border/70 bg-muted/25 lg:block">
              <PageThumbnailRail
                pages={pages}
                activePageId={activePageId}
                reordering={reordering}
                onSelectPage={(id) => selectPageById(id)}
                onMovePage={(from, to) => void handleMovePage(from, to)}
                onAddPage={() => setAddOpen(true)}
              />
            </aside>
          ) : null}

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="sticky top-0 z-20 bg-card/95 backdrop-blur-xs">
              <EditorToolbar
                editor={editorInstance}
                toolbarBehavior={editorPreferences?.preferredToolbarBehavior ?? 'fixed'}
                findReplaceOpen={findReplaceOpen}
                onToggleFindReplace={() => setFindReplaceOpen((prev) => !prev)}
                onOpenMathDialog={(mode) => setMathDialog({ open: true, mode, latex: '' })}
                onOpenMediaUpload={() => mediaFileInputRef.current?.click()}
                onOpenAssetLibrary={() => setAssetLibraryState({ open: true, mode: 'insert-flow' })}
                onOpenReusableBlocks={() => setReusableBlocksOpen(true)}
              />
              {imageUploadState.uploading || imageUploadState.error ? (
                <div
                  className={`flex items-center justify-between border-b px-4 py-1.5 text-xs ${
                    imageUploadState.error
                      ? 'border-destructive/30 bg-destructive/10 text-destructive'
                      : 'border-border/60 bg-primary/10 text-primary'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {imageUploadState.uploading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Uploading image to asset library...</span>
                      </>
                    ) : (
                      <span>{imageUploadState.error}</span>
                    )}
                  </span>
                  {imageUploadState.error ? (
                    <button
                      type="button"
                      onClick={() => setImageUploadState({ uploading: false, error: null })}
                      className="cursor-pointer text-[11px] underline"
                    >
                      Dismiss
                    </button>
                  ) : null}
                </div>
              ) : null}
              <FindReplaceBar
                open={findReplaceOpen}
                notebookId={notebookId}
                editor={editorInstance}
                onClose={() => setFindReplaceOpen(false)}
                onSelectPage={(pageId) => selectPageById(pageId)}
              />
              <CanvasToolbar
                settings={canvasToolSettings}
                onChangeSettings={(patch) =>
                  setCanvasToolSettings((prev) => ({ ...prev, ...patch }))
                }
                canUndo={Boolean(activePageId && canvasHistoryFlags[activePageId]?.canUndo)}
                canRedo={Boolean(activePageId && canvasHistoryFlags[activePageId]?.canRedo)}
                onUndo={handleCanvasUndo}
                onRedo={handleCanvasRedo}
                selectedCount={selectedObjectIds.length}
                selectedInkCount={
                  activePageId
                    ? (pageObjectsByPage[activePageId] ?? []).filter(
                        (o) => selectedObjectIds.includes(o.id) && o.type === 'ink',
                      ).length
                    : 0
                }
                hasGroupSelected={Boolean(
                  activePageId &&
                  (pageObjectsByPage[activePageId] ?? []).some(
                    (o) => selectedObjectIds.includes(o.id) && Boolean(o.groupId),
                  ),
                )}
                anyLockedSelected={Boolean(
                  activePageId &&
                  (pageObjectsByPage[activePageId] ?? []).some(
                    (o) => selectedObjectIds.includes(o.id) && o.locked,
                  ),
                )}
                onGroup={handleGroupSelected}
                onUngroup={handleUngroupSelected}
                onToggleLock={handleToggleLockSelected}
                onDeleteSelected={handleDeleteSelectedObjects}
                onRecognizeHandwriting={() => setRecognitionOpen(true)}
              />
            </div>
            {activePageId && canvasSnapshots[activePageId]?.status === 'conflict' ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-900 dark:text-amber-200">
                <span>
                  Canvas conflict: drawings on this page were modified in another session.
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 cursor-pointer text-xs"
                    onClick={() => {
                      const conflict = canvasSnapshots[activePageId]?.conflict;
                      if (!conflict) return;
                      void canvasCoordinatorRef.current?.resolveKeepLocal(
                        activePageId,
                        conflict.currentCanvasRevision,
                      );
                    }}
                  >
                    Keep My Drawings
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 cursor-pointer text-xs"
                    onClick={() => {
                      const conflict = canvasSnapshots[activePageId]?.conflict;
                      if (!conflict) return;
                      setPageObjectsByPage((prev) => ({
                        ...prev,
                        [activePageId]: conflict.serverObjects,
                      }));
                      void canvasCoordinatorRef.current?.resolveKeepServer(
                        activePageId,
                        conflict.currentCanvasRevision,
                        conflict.serverObjects,
                      );
                    }}
                  >
                    Load Server Drawings
                  </Button>
                </div>
              </div>
            ) : null}

            <div
              className={`flex flex-1 flex-col items-center justify-between gap-4 bg-muted/20 ${
                isActiveLandscape ? 'p-3 sm:p-4' : 'p-4 sm:p-8'
              }`}
            >
              {!activePage ? (
                <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
                  <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                  Loading page…
                </div>
              ) : (
                <>
                  <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-2">
                      <span data-testid="page-indicator" className="font-mono">
                        {isBookSpread && leftSummary && rightSummary
                          ? `Pages ${leftSummary.pageNumber}–${rightSummary.pageNumber} of ${pages.length} · Editing Page ${activePage.pageNumber} · v${activePage.revision}`
                          : `Page ${activePage.pageNumber} of ${pages.length} · v${activePage.revision}`}
                      </span>
                      <SaveStatusBadge
                        snapshot={activeSnapshot}
                        regional={preferences?.regional}
                        onRetry={() => void handleSaveCurrentDocument()}
                        onReviewConflict={() => setConflictDialogOpen(true)}
                      />
                    </div>
                    <span className="font-mono">
                      {loadingPage ? 'Loading… · ' : ''}
                      {formatDimensions(activePage.width, activePage.height, 'mm')} ·{' '}
                      {activePage.orientation} · {activePage.backgroundType}
                    </span>
                  </div>

                  {isBookSpread ? (
                    <div
                      data-testid="book-spread-container"
                      className={`relative grid w-full flex-1 grid-cols-2 items-stretch rounded-xl shadow-[0_24px_60px_-24px_rgba(0,0,0,0.42)] transition-opacity ${loadingPage ? 'pointer-events-none opacity-60' : ''}`}
                    >
                      {/* Physical center spine crease */}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-[4px] -translate-x-1/2 bg-gradient-to-r from-black/18 via-black/5 to-black/18 dark:from-black/55 dark:via-white/8 dark:to-black/55"
                      />

                      {/* Left facing page */}
                      <div className="flex min-w-0 flex-col">
                        {leftPage ? (
                          <PageSurface
                            key="spread-left"
                            notebookId={notebookId}
                            pageId={leftPage.id}
                            title={leftPage.title}
                            pageNumber={leftPage.pageNumber}
                            widthMm={leftPage.width}
                            heightMm={leftPage.height}
                            backgroundType={leftPage.backgroundType}
                            backgroundColor={leftPage.backgroundColor}
                            showPageNumber={leftPage.showPageNumber}
                            templateId={leftPage.templateId}
                            document={leftPage.document}
                            documentVersion={leftPage.documentVersion}
                            editorTheme={editorPreferences?.preferredEditorTheme ?? 'match-app'}
                            textSize={editorPreferences?.preferredTextSize ?? 'medium'}
                            validPageIds={pages.map((p) => p.id)}
                            replaceDocToken={replaceDocTokens[leftPage.id] ?? 0}
                            spreadPosition="left"
                            isActiveInSpread={leftPage.id === activePageId}
                            notebookHeader={notebookHeader}
                            notebookFooter={notebookFooter}
                            headerOverride={leftPage.headerOverride}
                            footerOverride={leftPage.footerOverride}
                            editable
                            onActivate={() => handleActivatePage(leftPage.id)}
                            onEditorReady={handleLeftEditorReady}
                            onEditorFocus={handleEditorFocus}
                            onDocumentChange={handleDocumentChange}
                            onRequestEditMath={(req: MathEditRequest) =>
                              setMathDialog({ open: true, ...req })
                            }
                            onRequestLink={() => setBubbleLinkOpen(true)}
                            slashCallbacksRef={slashCallbacksRef}
                            pageObjects={pageObjectsByPage[leftPage.id] ?? []}
                            selectedObjectIds={selectedObjectIds}
                            canvasToolSettings={canvasToolSettings}
                            snapToGrid={snapToGrid}
                            onSelectObjects={(ids) => {
                              setSelectedObjectIds(ids);
                              if (ids.length > 0) setFlowImageSelection(null);
                            }}
                            onCommitCanvasObjects={(nextObjs, recordHistory) =>
                              handleCommitCanvasObjects(leftPage.id, nextObjs, recordHistory)
                            }
                            onFlowImageSelectionChange={setFlowImageSelection}
                            onImageUploadStateChange={setImageUploadState}
                          />
                        ) : (
                          <div className="flex h-full min-h-[540px] items-center justify-center rounded-l-xl border border-r-0 border-border/60 bg-card text-sm text-muted-foreground">
                            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                            Loading page…
                          </div>
                        )}
                      </div>

                      {/* Right facing page (or blank end-of-book leaf) */}
                      <div className="flex min-w-0 flex-col">
                        {rightSummary ? (
                          rightPage ? (
                            <PageSurface
                              key="spread-right"
                              notebookId={notebookId}
                              pageId={rightPage.id}
                              title={rightPage.title}
                              pageNumber={rightPage.pageNumber}
                              widthMm={rightPage.width}
                              heightMm={rightPage.height}
                              backgroundType={rightPage.backgroundType}
                              backgroundColor={rightPage.backgroundColor}
                              showPageNumber={rightPage.showPageNumber}
                              templateId={rightPage.templateId}
                              document={rightPage.document}
                              documentVersion={rightPage.documentVersion}
                              editorTheme={editorPreferences?.preferredEditorTheme ?? 'match-app'}
                              textSize={editorPreferences?.preferredTextSize ?? 'medium'}
                              validPageIds={pages.map((p) => p.id)}
                              replaceDocToken={replaceDocTokens[rightPage.id] ?? 0}
                              spreadPosition="right"
                              isActiveInSpread={rightPage.id === activePageId}
                              notebookHeader={notebookHeader}
                              notebookFooter={notebookFooter}
                              headerOverride={rightPage.headerOverride}
                              footerOverride={rightPage.footerOverride}
                              editable
                              onActivate={() => handleActivatePage(rightPage.id)}
                              onEditorReady={handleRightEditorReady}
                              onEditorFocus={handleEditorFocus}
                              onDocumentChange={handleDocumentChange}
                              onRequestEditMath={(req: MathEditRequest) =>
                                setMathDialog({ open: true, ...req })
                              }
                              onRequestLink={() => setBubbleLinkOpen(true)}
                              slashCallbacksRef={slashCallbacksRef}
                              pageObjects={pageObjectsByPage[rightPage.id] ?? []}
                              selectedObjectIds={selectedObjectIds}
                              canvasToolSettings={canvasToolSettings}
                              snapToGrid={snapToGrid}
                              onSelectObjects={(ids) => {
                                setSelectedObjectIds(ids);
                                if (ids.length > 0) setFlowImageSelection(null);
                              }}
                              onCommitCanvasObjects={(nextObjs, recordHistory) =>
                                handleCommitCanvasObjects(rightPage.id, nextObjs, recordHistory)
                              }
                              onFlowImageSelectionChange={setFlowImageSelection}
                              onImageUploadStateChange={setImageUploadState}
                            />
                          ) : (
                            <div className="flex h-full min-h-[540px] items-center justify-center rounded-r-xl border border-l-0 border-border/60 bg-card text-sm text-muted-foreground">
                              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                              Loading page…
                            </div>
                          )
                        ) : (
                          <div
                            data-testid="book-spread-end-leaf"
                            className="flex h-full min-h-[540px] flex-col items-center justify-center gap-3 rounded-r-xl border border-l-0 border-border/60 bg-card/55 p-8 text-center shadow-[inset_18px_0_24px_-18px_rgba(0,0,0,0.22)]"
                          >
                            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                              End of notebook
                            </p>
                            <p className="max-w-xs text-sm text-muted-foreground">
                              Add a new page to continue writing on the facing sheet.
                            </p>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyAction}
                              onClick={() => setAddOpen(true)}
                            >
                              <Plus className="size-4" aria-hidden="true" />
                              Add Page
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`flex w-full flex-1 items-start justify-center transition-opacity ${loadingPage ? 'pointer-events-none opacity-60' : ''}`}
                    >
                      <PageSurface
                        key="spread-left"
                        notebookId={notebookId}
                        pageId={activePage.id}
                        title={activePage.title}
                        pageNumber={activePage.pageNumber}
                        widthMm={activePage.width}
                        heightMm={activePage.height}
                        backgroundType={activePage.backgroundType}
                        backgroundColor={activePage.backgroundColor}
                        showPageNumber={activePage.showPageNumber}
                        templateId={activePage.templateId}
                        document={activePage.document}
                        documentVersion={activePage.documentVersion}
                        editorTheme={editorPreferences?.preferredEditorTheme ?? 'match-app'}
                        textSize={editorPreferences?.preferredTextSize ?? 'medium'}
                        validPageIds={pages.map((p) => p.id)}
                        replaceDocToken={replaceDocTokens[activePage.id] ?? 0}
                        notebookHeader={notebookHeader}
                        notebookFooter={notebookFooter}
                        headerOverride={activePage.headerOverride}
                        footerOverride={activePage.footerOverride}
                        editable
                        onEditorReady={handleLeftEditorReady}
                        onEditorFocus={handleEditorFocus}
                        onDocumentChange={handleDocumentChange}
                        onRequestEditMath={(req: MathEditRequest) =>
                          setMathDialog({ open: true, ...req })
                        }
                        onRequestLink={() => setBubbleLinkOpen(true)}
                        slashCallbacksRef={slashCallbacksRef}
                        pageObjects={pageObjectsByPage[activePage.id] ?? []}
                        selectedObjectIds={selectedObjectIds}
                        canvasToolSettings={canvasToolSettings}
                        snapToGrid={snapToGrid}
                        onSelectObjects={(ids) => {
                          setSelectedObjectIds(ids);
                          if (ids.length > 0) setFlowImageSelection(null);
                        }}
                        onCommitCanvasObjects={(nextObjs, recordHistory) =>
                          handleCommitCanvasObjects(activePage.id, nextObjs, recordHistory)
                        }
                        onFlowImageSelectionChange={setFlowImageSelection}
                        onImageUploadStateChange={setImageUploadState}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {activeInspectorValues ? (
            <div className="border-t border-border/70 bg-muted/15 p-3 lg:border-l lg:border-t-0">
              <ImagePropertiesPanel
                values={activeInspectorValues}
                snapToGrid={snapToGrid}
                onToggleSnapToGrid={() => setSnapToGrid((prev) => !prev)}
                onChange={handleInspectorChange}
                onResetTransformations={handleResetInspector}
                onReplaceFromLibrary={() => setAssetLibraryState({ open: true, mode: 'replace' })}
                onDuplicate={() => {
                  if (selectedObject) {
                    void handleDuplicateObject(selectedObject.pageId, selectedObject.id);
                  } else if (flowImageSelection && editorInstance) {
                    editorInstance
                      .chain()
                      .focus()
                      .insertMediaEmbed({
                        assetId: flowImageSelection.attrs.assetId,
                        src: flowImageSelection.attrs.src,
                        alt: flowImageSelection.attrs.alt,
                        caption: flowImageSelection.attrs.caption,
                        widthPercent: flowImageSelection.attrs.widthPercent,
                        layout: flowImageSelection.attrs.layout,
                      })
                      .run();
                  }
                }}
                onDelete={() => {
                  if (selectedObject) {
                    void handleDeleteObject(selectedObject.pageId, selectedObject.id);
                  } else if (flowImageSelection && editorInstance) {
                    editorInstance
                      .chain()
                      .focus()
                      .setNodeSelection(flowImageSelection.pos)
                      .deleteSelection()
                      .run();
                    setFlowImageSelection(null);
                  }
                }}
                onZOrder={
                  selectedObject
                    ? (action) =>
                        void handleZOrderObject(selectedObject.pageId, selectedObject.id, action)
                    : undefined
                }
                onConvertToFloating={
                  flowImageSelection ? () => void handleConvertFlowToFloating() : undefined
                }
                onClose={() => {
                  setSelectedObjectIds([]);
                  setFlowImageSelection(null);
                }}
              />
            </div>
          ) : null}
        </div>
      </div>

      {/* Mobile / tablet pages drawer */}
      {mobileRailOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Notebook pages drawer"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <button
            type="button"
            aria-label="Close pages drawer"
            className="fixed inset-0 bg-background/65 backdrop-blur-xs"
            onClick={() => setMobileRailOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-card shadow-2xl">
            <PageThumbnailRail
              pages={pages}
              activePageId={activePageId}
              reordering={reordering}
              onSelectPage={(id) => selectPageById(id)}
              onMovePage={(from, to) => void handleMovePage(from, to)}
              onAddPage={() => {
                setMobileRailOpen(false);
                setAddOpen(true);
              }}
              onCloseMobile={() => setMobileRailOpen(false)}
            />
          </aside>
        </div>
      ) : null}

      <AddPageDialog
        open={addOpen}
        templates={templates}
        editorPreferences={editorPreferences}
        onClose={() => setAddOpen(false)}
        onCreate={handleCreatePage}
      />

      <PageSettingsDrawer
        open={settingsOpen}
        page={activePage}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />

      <VersionHistoryDialog
        open={historyOpen}
        notebookId={notebookId}
        page={activePage}
        saveSnapshot={activeSnapshot}
        regional={preferences?.regional}
        onClose={() => setHistoryOpen(false)}
        onEnsurePersisted={handleEnsurePagePersisted}
        onRestored={handleVersionRestored}
        onConflict={handleVersionConflict}
      />

      <DraftRecoveryDialog
        open={recoveryPrompt !== null}
        draft={recoveryPrompt?.draft ?? null}
        serverPage={recoveryPrompt?.serverPage ?? null}
        regional={preferences?.regional}
        busy={resolvingConflict}
        onRestoreLocal={() => void handleRestoreDraft()}
        onKeepServer={() => void handleKeepServerFromRecovery()}
      />

      <ConflictResolutionDialog
        open={conflictDialogOpen}
        conflict={activeSnapshot?.conflict ?? null}
        regional={preferences?.regional}
        busy={resolvingConflict}
        onKeepLocal={(latestRev) => void handleConflictKeepLocal(latestRev)}
        onKeepServer={() => void handleConflictKeepServer()}
        onClose={() => setConflictDialogOpen(false)}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete page?"
        description={
          currentSummary
            ? `Permanently delete "${currentSummary.title}" (Page ${currentSummary.pageNumber})? Remaining pages will be renumbered sequentially. This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete page"
        destructive
        busy={busyAction}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteConfirmOpen(false)}
      />

      <input
        ref={mediaFileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file || !editorInstance) return;
          const validationError = validateEmbedImageFile(file);
          if (validationError) {
            setFeedback({ ok: false, text: validationError });
            return;
          }
          try {
            const asset = await uploadAssetFile(file, 'general');
            editorInstance
              .chain()
              .focus()
              .insertMediaEmbed({
                assetId: asset.id,
                src: asset.optimizedUrl || asset.secureUrl,
                alt: file.name.replace(/\.[^.]+$/, ''),
                caption: '',
                widthPercent: 100,
              })
              .run();
          } catch (err) {
            setFeedback({
              ok: false,
              text: err instanceof Error ? err.message : 'Failed to upload image.',
            });
          }
        }}
      />

      <MathEditorDialog
        key={`${mathDialog.mode}-${mathDialog.pos ?? 'new'}-${mathDialog.open ? 'open' : 'closed'}`}
        open={mathDialog.open}
        mode={mathDialog.mode}
        initialLatex={mathDialog.latex}
        isEditingExisting={typeof mathDialog.pos === 'number'}
        onClose={() => setMathDialog((prev) => ({ ...prev, open: false }))}
        onSubmit={(latex) => {
          if (!editorInstance) return;
          if (typeof mathDialog.pos === 'number') {
            if (mathDialog.mode === 'inline') {
              editorInstance.chain().focus().updateInlineMath({ latex, pos: mathDialog.pos }).run();
            } else {
              editorInstance.chain().focus().updateBlockMath({ latex, pos: mathDialog.pos }).run();
            }
          } else if (mathDialog.mode === 'inline') {
            editorInstance.chain().focus().insertInlineMath({ latex }).run();
          } else {
            editorInstance.chain().focus().insertBlockMath({ latex }).run();
          }
          setMathDialog((prev) => ({ ...prev, open: false }));
        }}
      />

      <ReusableBlocksDialog
        open={reusableBlocksOpen}
        editor={editorInstance}
        onClose={() => setReusableBlocksOpen(false)}
      />

      <AssetLibraryDialog
        open={assetLibraryState.open}
        mode={assetLibraryState.mode}
        onClose={() => setAssetLibraryState((prev) => ({ ...prev, open: false }))}
        onSelectAsset={(asset, insertAs) => void handleSelectAssetFromLibrary(asset, insertAs)}
      />

      {activePage && recognitionOpen ? (
        <HandwritingRecognitionDialog
          open={recognitionOpen}
          notebookId={notebookId}
          pageId={activePage.id}
          pageWidthMm={activePage.width}
          pageHeightMm={activePage.height}
          selectedStrokes={(pageObjectsByPage[activePage.id] ?? []).filter(
            (o) => selectedObjectIds.includes(o.id) && o.type === 'ink',
          )}
          onClose={() => setRecognitionOpen(false)}
          onConfirmInsert={async (text, mode, strokeIds) => {
            if (!editorInstance) {
              throw new Error('Text editor is not ready.');
            }
            const nodes = plainTextToTiptapNodes(text);
            if (nodes.length === 0) {
              throw new Error('Recognized text is empty.');
            }
            const inserted = editorInstance.chain().focus().insertContent(nodes).run();
            if (!inserted) {
              throw new Error('Could not insert recognized text into the page.');
            }
            if (mode === 'replace') {
              const idSet = new Set(strokeIds);
              const current = pageObjectsByPage[activePage.id] ?? [];
              const remaining = current.filter((o) => !idSet.has(o.id) || o.locked);
              handleCommitCanvasObjects(activePage.id, remaining, true);
              setSelectedObjectIds([]);
            }
          }}
        />
      ) : null}

      {editorInstance ? (
        <LinkDialog
          open={bubbleLinkOpen}
          initialUrl={String(editorInstance.getAttributes('link').href ?? '')}
          onApply={(url) => {
            editorInstance.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
          }}
          onRemove={() => {
            editorInstance.chain().focus().extendMarkRange('link').unsetLink().run();
          }}
          onClose={() => setBubbleLinkOpen(false)}
        />
      ) : null}

      <NotebookAssistantDrawer
        open={notebookAiOpen}
        notebookId={notebookId}
        pages={pages}
        activePageId={activePageId}
        editor={editorInstance}
        onSelectPage={selectPageById}
        onFlushPageSave={async (targetPageId) => {
          const coordinator = coordinatorRef.current;
          if (!coordinator) return { ok: true };
          await coordinator.flushPage(targetPageId);
          const snap = coordinator.getSnapshot(targetPageId);
          if (snap?.status === 'conflict') {
            return {
              ok: false,
              conflict: true,
              error:
                'Revision conflict (HTTP 409) detected while saving. Local draft preserved — resolve conflict in the top bar.',
            };
          }
          if (snap?.status === 'error') {
            return {
              ok: false,
              error:
                snap.lastError ??
                'Save failed. Changes are preserved in your local draft for retry.',
            };
          }
          return { ok: true };
        }}
        onClose={() => setNotebookAiOpen(false)}
      />
    </section>
  );
}
