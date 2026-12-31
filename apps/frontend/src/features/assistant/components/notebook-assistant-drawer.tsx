'use client';

import * as React from 'react';
import Link from 'next/link';
import type { Editor } from '@tiptap/react';
import {
  BookOpen,
  Check,
  Eraser,
  Info,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldOff,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import type { NotebookPageSummary } from '@/features/pages/types';
import { formatWithPreferences } from '@/features/settings/constants';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { emitWorkspaceDataChanged } from '@/lib/workspace-events';
import {
  clearAiConversationMessages,
  createAiConversation,
  deleteAiConversation,
  fetchAiStatus,
  getAiConversation,
  listAiConversations,
  sendAiMessage,
  streamAiMessage,
} from '../api';
import type {
  AiConversationSummary,
  AiDiagramType,
  AiExplainDepth,
  AiMessage,
  AiMutationMode,
  AiStatus,
  AiSummaryStyle,
  AiTaskType,
  AiWritingAction,
  PageEditOperation,
} from '../types';
import { applyPageEditOperations } from '../editor-mutations';
import {
  NOTEBOOK_AI_STARTER_PROMPTS,
  NOTEBOOK_AI_TASK_OPTIONS,
  markdownToTiptapNodes,
} from '../utils';
import { ResponseRenderer } from './response-renderer';
import { VoiceInputButton } from './voice-controls';

interface CapturedEditorSelection {
  text: string;
  from: number;
  to: number;
}

interface PendingMutationPreview {
  mode: AiMutationMode;
  originalText: string;
  proposedText: string;
  from?: number;
  to?: number;
}

interface NotebookAssistantDrawerProps {
  open: boolean;
  notebookId: string;
  notebookTitle?: string;
  pages: NotebookPageSummary[];
  activePageId: string | null;
  editor: Editor | null;
  onSelectPage?: (pageId: string) => void;
  onFlushPageSave?: (
    pageId: string,
  ) => Promise<{ ok: boolean; conflict?: boolean; error?: string }>;
  onClose: () => void;
}

export function NotebookAssistantDrawer({
  open,
  notebookId,
  notebookTitle,
  pages,
  activePageId,
  editor,
  onSelectPage,
  onFlushPageSave,
  onClose,
}: NotebookAssistantDrawerProps) {
  const { preferences } = useWorkspace();
  const regional = preferences?.regional;

  const [status, setStatus] = React.useState<AiStatus | null>(null);
  const [conversations, setConversations] = React.useState<AiConversationSummary[]>([]);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<AiMessage[]>([]);

  const [selectedPageIds, setSelectedPageIds] = React.useState<string[]>([]);
  const [capturedSelection, setCapturedSelection] = React.useState<CapturedEditorSelection | null>(
    null,
  );
  const [includeImages, setIncludeImages] = React.useState(false);

  const [taskType, setTaskType] = React.useState<AiTaskType>('chat');
  const [mutationMode, setMutationMode] = React.useState<AiMutationMode>('insert');
  const [writingAction, setWritingAction] = React.useState<AiWritingAction>('improve');
  const [explainDepth, setExplainDepth] = React.useState<AiExplainDepth>('intermediate');
  const [summaryStyle, setSummaryStyle] = React.useState<AiSummaryStyle>('structured');
  const [diagramType, setDiagramType] = React.useState<AiDiagramType>('flowchart');

  const [prompt, setPrompt] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [streamingText, setStreamingText] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [pendingMutation, setPendingMutation] = React.useState<PendingMutationPreview | null>(null);

  const abortRef = React.useRef<AbortController | null>(null);
  const panelRef = React.useRef<HTMLElement | null>(null);
  const editorRef = React.useRef<Editor | null>(editor);
  const activePageIdRef = React.useRef<string | null>(activePageId);

  React.useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (target.closest('button[aria-label="Notebook AI"]')) return;
      if (
        target.closest('[data-radix-popper-content-wrapper]') ||
        target.closest('[role="listbox"]') ||
        target.closest('[role="menu"]') ||
        target.closest('[data-radix-dialog-content]')
      ) {
        return;
      }
      onClose();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  React.useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  React.useEffect(() => {
    activePageIdRef.current = activePageId;
  }, [activePageId]);

  const executePageEditPlan = React.useCallback(
    async (targetPageNumber: number | null, operations: PageEditOperation[]): Promise<void> => {
      if (operations.length === 0) return;

      const resolvedPage =
        (typeof targetPageNumber === 'number'
          ? pages.find((p) => p.pageNumber === targetPageNumber)
          : null) ??
        pages.find((p) => p.id === activePageIdRef.current) ??
        pages[0] ??
        null;

      if (!resolvedPage) {
        setError('Could not resolve target page in this notebook.');
        return;
      }

      if (resolvedPage.id !== activePageIdRef.current && onSelectPage) {
        onSelectPage(resolvedPage.id);
        await new Promise((resolve) => window.setTimeout(resolve, 140));
      }

      const activeEditor = editorRef.current;
      if (!activeEditor) {
        setError(`Page ${resolvedPage.pageNumber} editor is unavailable.`);
        return;
      }

      const execResult = applyPageEditOperations(activeEditor, operations);
      if (execResult.error) {
        setError(execResult.error);
        return;
      }
      if (execResult.appliedCount === 0) {
        setError('No matching content changes were applied.');
        return;
      }

      if (onFlushPageSave) {
        const saveRes = await onFlushPageSave(resolvedPage.id);
        if (!saveRes.ok) {
          setError(
            saveRes.error ??
              `Page ${resolvedPage.pageNumber} edited locally, but saving failed. Draft preserved.`,
          );
          return;
        }
      }

      setFeedback(
        `Page ${resolvedPage.pageNumber} (${resolvedPage.title}) updated & saved: ${execResult.descriptions.join('; ')}.`,
      );
      emitWorkspaceDataChanged({ scope: 'notebook', notebookId });
    },
    [onFlushPageSave, onSelectPage, pages],
  );

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void Promise.all([
      fetchAiStatus().catch(() => null),
      listAiConversations('notebook', notebookId).catch(() => [] as AiConversationSummary[]),
    ]).then(([st, convs]) => {
      if (cancelled) return;
      if (st) setStatus(st);
      setConversations(convs);
      setActiveId((prev) =>
        prev && convs.some((c) => c.id === prev) ? prev : (convs[0]?.id ?? null),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [open, notebookId]);

  React.useEffect(() => {
    if (!open || !activeId) return;
    let cancelled = false;
    getAiConversation(activeId)
      .then((res) => {
        if (!cancelled) setMessages(res.messages);
      })
      .catch(() => {
        if (!cancelled) setError('Unable to load conversation.');
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeId]);

  if (!open) return null;

  const aiDisabled = status?.aiEnabled === false;

  const captureFromEditor = () => {
    if (!editor) {
      setError('Open a page in the editor to capture selected text.');
      return;
    }
    const { from, to } = editor.state.selection;
    if (from === to) {
      setError('Select some text in the page editor first.');
      return;
    }
    const text = editor.state.doc.textBetween(from, to, '\n').trim();
    if (!text) return;
    setError(null);
    setCapturedSelection({ text: text.slice(0, 8000), from, to });
    setFeedback('Captured editor selection as AI context.');
  };

  const togglePageContext = (pageId: string) => {
    setSelectedPageIds((prev) =>
      prev.includes(pageId) ? prev.filter((id) => id !== pageId) : [...prev, pageId],
    );
  };

  const handleNewConversation = async () => {
    setError(null);
    try {
      const created = await createAiConversation({
        scope: 'notebook',
        notebookId,
        title: 'Notebook chat',
      });
      setConversations((prev) => [created, ...prev]);
      setActiveId(created.id);
      setMessages([]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to create conversation.');
    }
  };

  const handleSubmit = async (overridePrompt?: string, overrideTask?: AiTaskType) => {
    const text = (overridePrompt ?? prompt).trim();
    const chosenTask = overrideTask ?? taskType;
    if (!text || sending) return;
    if (aiDisabled) {
      setError('AI Assistant is disabled in your privacy settings.');
      return;
    }

    setError(null);
    setFeedback(null);
    setSending(true);
    setStreamingText('');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let targetConversationId = activeId;
      if (!targetConversationId) {
        const created = await createAiConversation({
          scope: 'notebook',
          notebookId,
          title: text.slice(0, 60),
        });
        setConversations((prev) => [created, ...prev]);
        setActiveId(created.id);
        targetConversationId = created.id;
      }

      const payload = {
        prompt: text,
        taskType: chosenTask,
        ...(chosenTask === 'content_mutation' ? { mutationMode } : {}),
        ...(chosenTask === 'writing' ? { writingAction } : {}),
        ...(chosenTask === 'explain' ? { explainDepth } : {}),
        ...(chosenTask === 'summarize' ? { summaryStyle } : {}),
        ...(chosenTask === 'diagram' ? { diagramType } : {}),
        context: {
          topicIds: [],
          notebookIds: [],
          pageIds: selectedPageIds,
          ...(activePageId ? { activePageId } : {}),
          ...(capturedSelection?.text ? { selectedText: capturedSelection.text } : {}),
          includeImages,
        },
      };

      const expectsJson =
        chosenTask === 'flashcards' ||
        chosenTask === 'quiz' ||
        chosenTask === 'practice_questions' ||
        chosenTask === 'diagram' ||
        chosenTask === 'content_mutation';

      const handleStructuredResponse = async (assistantMessage: AiMessage) => {
        const data = assistantMessage.structuredData;
        if (!data) return;
        if (data.kind === 'page_edit') {
          const ops = Array.isArray(data.operations)
            ? (data.operations as PageEditOperation[])
            : [];
          const targetPageNumber =
            typeof data.targetPageNumber === 'number' ? data.targetPageNumber : null;
          const requiresConfirmation = Boolean(data.requiresConfirmation);
          if (!requiresConfirmation && ops.length > 0) {
            await executePageEditPlan(targetPageNumber, ops);
          }
        } else if (data.kind === 'content_mutation') {
          setPendingMutation({
            mode: (data.mode as AiMutationMode) ?? mutationMode,
            originalText: capturedSelection?.text ?? '',
            proposedText: String(data.proposedText ?? ''),
            from: capturedSelection?.from,
            to: capturedSelection?.to,
          });
        }
      };

      if (expectsJson) {
        const res = await sendAiMessage(targetConversationId, payload, controller.signal);
        setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
        await handleStructuredResponse(res.assistantMessage);
      } else {
        let doneRes: { userMessage: AiMessage; assistantMessage: AiMessage } | null = null;
        await streamAiMessage(
          targetConversationId,
          payload,
          {
            onDelta: (delta) => setStreamingText((prev) => prev + delta),
            onDone: (res) => {
              setStreamingText('');
              setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
              doneRes = res;
            },
          },
          controller.signal,
        );
        if (doneRes) {
          await handleStructuredResponse(
            (doneRes as { assistantMessage: AiMessage }).assistantMessage,
          );
        }
      }

      if (!overridePrompt) setPrompt('');
      const refreshed = await listAiConversations('notebook', notebookId).catch(() => null);
      if (refreshed) setConversations(refreshed);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setFeedback('Generation stopped.');
      } else {
        setError(err instanceof Error ? err.message : 'Notebook Assistant request failed.');
      }
      setStreamingText('');
    } finally {
      setSending(false);
      abortRef.current = null;
    }
  };

  const handleApplyMutation = () => {
    if (!pendingMutation || !editor) {
      setError('Active page editor is unavailable.');
      return;
    }

    try {
      const { mode, proposedText, from, to } = pendingMutation;
      if (mode === 'delete') {
        if (typeof from === 'number' && typeof to === 'number' && to > from) {
          editor.chain().focus().deleteRange({ from, to }).run();
          setFeedback('Selected content removed. Autosave will persist your change.');
        } else {
          setError('No editor selection range available to delete.');
          return;
        }
      } else if (
        (mode === 'replace' || mode === 'rewrite') &&
        typeof from === 'number' &&
        typeof to === 'number' &&
        to > from
      ) {
        const nodes = markdownToTiptapNodes(proposedText);
        editor.chain().focus().insertContentAt({ from, to }, nodes).run();
        setFeedback('Selection replaced. Autosave and version history will persist this update.');
      } else {
        const nodes = markdownToTiptapNodes(proposedText);
        editor.chain().focus().insertContent(nodes).run();
        setFeedback('Content inserted into active page. Autosave will persist your change.');
      }
      setPendingMutation(null);
      setCapturedSelection(null);
    } catch {
      setError('Could not apply change to editor; original content was preserved.');
    }
  };

  return (
    <aside
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-label="Notebook AI Assistant"
      className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-border bg-card text-card-foreground shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-muted/20 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <BookOpen className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 truncate text-sm font-semibold">
              Notebook AI Assistant
              <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
            </h2>
            <p className="truncate text-[11px] text-muted-foreground">
              {notebookTitle ? `Active: ${notebookTitle}` : `Notebook ${notebookId.slice(-6)}`}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="New notebook conversation"
            onClick={() => void handleNewConversation()}
          >
            <MessageSquarePlus className="size-3.5" />
          </Button>
          {activeId ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7"
                aria-label="Clear messages"
                onClick={() =>
                  void clearAiConversationMessages(activeId).then(() => setMessages([]))
                }
              >
                <Eraser className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 text-destructive hover:bg-destructive/10"
                aria-label="Delete conversation"
                onClick={() =>
                  void deleteAiConversation(activeId).then(() => {
                    setConversations((prev) => prev.filter((c) => c.id !== activeId));
                    setActiveId(null);
                    setMessages([]);
                  })
                }
              >
                <Trash2 className="size-3.5" />
              </Button>
            </>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="Close Notebook AI Assistant"
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        </div>
      </div>

      {/* Conversation switcher + Explicit Context Selector */}
      <div className="space-y-2 border-b border-border/70 bg-muted/15 px-4 py-2.5 text-xs">
        {conversations.length > 0 ? (
          <Select
            ariaLabel="Notebook conversation history"
            value={activeId ?? ''}
            placeholder="Select conversation…"
            onValueChange={setActiveId}
            options={conversations.map((c) => ({
              value: c.id,
              label: `${c.title} (${formatWithPreferences(c.lastMessageAt, regional)})`,
            }))}
            className="h-7 text-xs"
          />
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="font-medium text-foreground">Pages sent as context:</span>
          <div className="flex items-center gap-2">
            {activePageId && !selectedPageIds.includes(activePageId) ? (
              <button
                type="button"
                onClick={() => togglePageContext(activePageId)}
                className="cursor-pointer text-[11px] text-primary hover:underline"
              >
                + Include current page
              </button>
            ) : null}
            <button
              type="button"
              onClick={captureFromEditor}
              className="cursor-pointer text-[11px] text-primary hover:underline"
            >
              + Capture selection
            </button>
          </div>
        </div>

        <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto">
          {pages.map((p) => {
            const checked = selectedPageIds.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => togglePageContext(p.id)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] transition-colors ${
                  checked
                    ? 'border-primary bg-primary/15 font-medium text-foreground'
                    : 'border-border/80 bg-background text-muted-foreground hover:text-foreground'
                }`}
              >
                {checked ? <Check className="size-2.5 text-primary" /> : null}
                <span>
                  #{p.pageNumber} {p.title}
                </span>
              </button>
            );
          })}
        </div>

        {capturedSelection ? (
          <div className="flex items-center justify-between gap-2 rounded border border-primary/30 bg-primary/5 px-2 py-1 text-[11px]">
            <span className="truncate">Selected text ({capturedSelection.text.length} chars)</span>
            <button
              type="button"
              onClick={() => setCapturedSelection(null)}
              className="cursor-pointer text-muted-foreground hover:text-foreground"
              aria-label="Clear selected text"
            >
              <X className="size-3" />
            </button>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <Info className="size-3 text-primary" />
            {selectedPageIds.length === 0 && !capturedSelection
              ? 'Active notebook & pages auto-connected (or pin specific pages).'
              : `Pinned ${selectedPageIds.length} page(s)${capturedSelection ? ' + selection' : ''} (+ auto-resolved refs).`}
          </span>
          <label className="flex cursor-pointer items-center gap-1">
            <input
              type="checkbox"
              checked={includeImages}
              onChange={(e) => setIncludeImages(e.target.checked)}
              className="accent-primary"
            />
            <span>Image captions</span>
          </label>
        </div>
      </div>

      {aiDisabled ? (
        <div className="m-3 flex items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs">
          <span className="flex items-center gap-1.5">
            <ShieldOff className="size-3.5 text-amber-600" />
            AI disabled in privacy settings.
          </span>
          <Link href="/settings?section=security" className="underline">
            Settings
          </Link>
        </div>
      ) : null}

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {messages.length === 0 && !streamingText ? (
          <div className="space-y-2.5 py-4 text-center">
            <Badge variant="outline" className="text-[10px]">
              Notebook Scope · Safe Page Edits
            </Badge>
            <p className="text-xs text-muted-foreground">
              Select pages or highlight text in the editor, then ask for explanations, summaries,
              flashcards, quizzes, or previewed edits.
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {NOTEBOOK_AI_STARTER_PROMPTS.map((starter) => (
                <button
                  key={starter.label}
                  type="button"
                  disabled={aiDisabled || sending}
                  onClick={() => {
                    setTaskType(starter.taskType);
                    void handleSubmit(starter.prompt, starter.taskType);
                  }}
                  className="cursor-pointer rounded-full border border-border bg-background px-2.5 py-1 text-[11px] hover:border-primary/50 hover:bg-accent"
                >
                  {starter.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {messages.map((msg, idx) => {
          const prevUser =
            msg.role === 'assistant' && idx > 0 && messages[idx - 1]?.role === 'user'
              ? messages[idx - 1]
              : undefined;
          return (
            <div
              key={msg.id}
              className={`rounded-lg p-3 text-xs ${
                msg.role === 'user'
                  ? 'ml-auto max-w-[85%] bg-primary/10 text-foreground'
                  : 'border border-border/70 bg-muted/20'
              }`}
            >
              {msg.role === 'user' ? (
                <p className="whitespace-pre-wrap">{msg.content}</p>
              ) : (
                <ResponseRenderer
                  message={msg}
                  onCopy={(text) => {
                    void navigator.clipboard?.writeText(text);
                    setFeedback('Copied.');
                  }}
                  onInsertIntoPage={(text) =>
                    setPendingMutation({
                      mode: 'insert',
                      originalText: '',
                      proposedText: text,
                    })
                  }
                  onAudioError={setError}
                  onRetry={
                    prevUser
                      ? () => void handleSubmit(prevUser.content, prevUser.taskType)
                      : undefined
                  }
                />
              )}
            </div>
          );
        })}

        {streamingText ? (
          <div className="rounded-lg border border-primary/30 bg-muted/20 p-3 text-xs">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-primary">
              <Loader2 className="size-3 animate-spin" />
              Streaming…
            </div>
            <p className="whitespace-pre-wrap">{streamingText}</p>
          </div>
        ) : null}
      </div>

      {/* Confirmation Preview for Insert / Replace / Rewrite / Delete */}
      {pendingMutation ? (
        <div className="mx-3 mb-2 space-y-2 rounded-xl border border-primary/40 bg-background p-3 text-xs shadow-sm">
          <div className="flex items-center justify-between">
            <span className="font-semibold capitalize">
              Confirm {pendingMutation.mode} on active page
            </span>
            <button
              type="button"
              onClick={() => setPendingMutation(null)}
              aria-label="Dismiss preview"
              className="cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>
          {pendingMutation.originalText ? (
            <div className="max-h-20 overflow-y-auto rounded bg-destructive/10 p-2 text-[11px] text-muted-foreground">
              <span className="font-semibold text-destructive">Original: </span>
              {pendingMutation.originalText}
            </div>
          ) : null}
          {pendingMutation.mode !== 'delete' ? (
            <div className="max-h-24 overflow-y-auto rounded bg-primary/10 p-2 text-[11px] whitespace-pre-wrap text-foreground">
              <span className="font-semibold text-primary">Proposed: </span>
              {pendingMutation.proposedText}
            </div>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setPendingMutation(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={pendingMutation.mode === 'delete' ? 'destructive' : 'default'}
              size="sm"
              className="h-7 text-xs"
              onClick={handleApplyMutation}
            >
              Confirm {pendingMutation.mode}
            </Button>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="mx-3 mb-2 rounded border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
          {error}
        </div>
      ) : null}
      {feedback ? (
        <div className="mx-3 mb-2 rounded border border-primary/30 bg-primary/10 px-2.5 py-1.5 text-[11px] text-primary">
          {feedback}
        </div>
      ) : null}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit();
        }}
        className="space-y-2 border-t border-border/70 p-3"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <Select
            ariaLabel="Notebook AI task"
            value={taskType}
            onValueChange={(v) => setTaskType(v as AiTaskType)}
            options={NOTEBOOK_AI_TASK_OPTIONS}
            className="h-7 flex-1 text-xs"
          />
          {taskType === 'content_mutation' ? (
            <Select
              ariaLabel="Mutation mode"
              value={mutationMode}
              onValueChange={(v) => setMutationMode(v as AiMutationMode)}
              options={[
                { value: 'insert', label: 'Insert' },
                { value: 'replace', label: 'Replace' },
                { value: 'rewrite', label: 'Rewrite' },
                { value: 'delete', label: 'Delete' },
              ]}
              className="h-7 w-24 text-xs"
            />
          ) : null}
          {taskType === 'writing' ? (
            <Select
              ariaLabel="Writing action"
              value={writingAction}
              onValueChange={(v) => setWritingAction(v as AiWritingAction)}
              options={[
                { value: 'improve', label: 'Improve' },
                { value: 'continue', label: 'Continue' },
                { value: 'rewrite', label: 'Rewrite' },
                { value: 'simplify', label: 'Simplify' },
                { value: 'expand', label: 'Expand' },
                { value: 'shorten', label: 'Shorten' },
                { value: 'fix_grammar', label: 'Fix grammar' },
                { value: 'titles', label: 'Titles' },
                { value: 'outlines', label: 'Outlines' },
              ]}
              className="h-7 w-28 text-xs"
            />
          ) : null}
          {taskType === 'explain' ? (
            <Select
              ariaLabel="Explanation depth"
              value={explainDepth}
              onValueChange={(v) => setExplainDepth(v as AiExplainDepth)}
              options={[
                { value: 'beginner', label: 'Beginner' },
                { value: 'intermediate', label: 'Intermediate' },
                { value: 'advanced', label: 'Advanced' },
                { value: 'step_by_step', label: 'Step-by-step' },
              ]}
              className="h-7 w-28 text-xs"
            />
          ) : null}
          {taskType === 'summarize' ? (
            <Select
              ariaLabel="Summary style"
              value={summaryStyle}
              onValueChange={(v) => setSummaryStyle(v as AiSummaryStyle)}
              options={[
                { value: 'structured', label: 'Structured' },
                { value: 'key_points', label: 'Key points' },
                { value: 'action_items', label: 'Action items' },
                { value: 'revision_notes', label: 'Revision notes' },
              ]}
              className="h-7 w-28 text-xs"
            />
          ) : null}
          {taskType === 'diagram' ? (
            <Select
              ariaLabel="Diagram type"
              value={diagramType}
              onValueChange={(v) => setDiagramType(v as AiDiagramType)}
              options={[
                { value: 'flowchart', label: 'Flowchart' },
                { value: 'mindmap', label: 'Mind map' },
                { value: 'sequence', label: 'Sequence' },
                { value: 'outline', label: 'Outline' },
                { value: 'table', label: 'Table' },
              ]}
              className="h-7 w-28 text-xs"
            />
          ) : null}
          <VoiceInputButton
            disabled={aiDisabled || sending}
            onTranscribed={(text) => setPrompt((prev) => (prev ? `${prev} ${text}` : text))}
            onError={setError}
          />
        </div>

        <div className="flex items-end gap-1.5">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            disabled={aiDisabled || sending}
            placeholder="Ask Notebook AI about selected pages or text…"
            aria-label="Notebook AI prompt"
            className="min-w-0 flex-1 resize-none rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs focus:outline-2 focus:outline-ring"
          />
          {sending ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-8 shrink-0"
              aria-label="Stop generation"
              onClick={() => abortRef.current?.abort()}
            >
              <Square className="size-3.5" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              className="size-8 shrink-0"
              disabled={aiDisabled || !prompt.trim()}
              aria-label="Send to Notebook AI"
            >
              <Send className="size-3.5" />
            </Button>
          )}
        </div>
      </form>
    </aside>
  );
}
