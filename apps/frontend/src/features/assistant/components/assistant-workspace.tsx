'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Eraser,
  Loader2,
  MessageSquarePlus,
  Pencil,
  Send,
  ShieldOff,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { listNotebooks } from '@/features/notebooks/api';
import type { Notebook } from '@/features/notebooks/types';
import { formatWithPreferences } from '@/features/settings/constants';
import { listTopics } from '@/features/topics/api';
import type { Topic } from '@/features/topics/types';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import {
  approveAiPlan,
  cancelAiPlan,
  clearAiConversationMessages,
  createAiConversation,
  deleteAiConversation,
  fetchAiStatus,
  getAiConversation,
  listAiConversations,
  renameAiConversation,
  sendAiMessage,
  streamAiMessage,
} from '../api';
import type {
  AiActionPlan,
  AiContextSelection,
  AiConversationSummary,
  AiDiagramType,
  AiExplainDepth,
  AiMessage,
  AiStatus,
  AiSummaryStyle,
  AiTaskType,
  AiWritingAction,
} from '../types';
import { AI_TASK_OPTIONS, STARTER_PROMPTS } from '../utils';
import { ActionPlanCard } from './action-plan-card';
import { ContextSelector } from './context-selector';
import { InsertPreviewDialog } from './insert-preview-dialog';
import { ResponseRenderer } from './response-renderer';

export function AssistantWorkspace() {
  const { preferences } = useWorkspace();
  const regional = preferences?.regional;

  const [status, setStatus] = React.useState<AiStatus | null>(null);
  const [conversations, setConversations] = React.useState<AiConversationSummary[]>([]);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<AiMessage[]>([]);
  const [plans, setPlans] = React.useState<AiActionPlan[]>([]);

  const [topics, setTopics] = React.useState<Topic[]>([]);
  const [notebooks, setNotebooks] = React.useState<Notebook[]>([]);
  const [context, setContext] = React.useState<AiContextSelection>({
    topicIds: [],
    notebookIds: [],
    pageIds: [],
    selectedText: '',
    includeImages: false,
  });

  const [taskType, setTaskType] = React.useState<AiTaskType>('chat');
  const [writingAction, setWritingAction] = React.useState<AiWritingAction>('improve');
  const [explainDepth, setExplainDepth] = React.useState<AiExplainDepth>('intermediate');
  const [summaryStyle, setSummaryStyle] = React.useState<AiSummaryStyle>('structured');
  const [diagramType, setDiagramType] = React.useState<AiDiagramType>('flowchart');

  const [prompt, setPrompt] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [streamingText, setStreamingText] = React.useState('');
  const [planBusyId, setPlanBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [insertContent, setInsertContent] = React.useState<string | null>(null);
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [renameTitle, setRenameTitle] = React.useState('');

  const abortRef = React.useRef<AbortController | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    void Promise.all([
      fetchAiStatus().catch(() => null),
      listAiConversations().catch(() => [] as AiConversationSummary[]),
      listTopics({ isArchived: false, sort: 'title_asc', page: 1, limit: 50 })
        .then((r) => r.items)
        .catch(() => [] as Topic[]),
      listNotebooks({ sort: 'title_asc', page: 1, limit: 50 })
        .then((r) => r.items)
        .catch(() => [] as Notebook[]),
    ]).then(([st, convs, topicItems, nbItems]) => {
      if (cancelled) return;
      if (st) setStatus(st);
      setConversations(convs);
      setTopics(topicItems);
      setNotebooks(nbItems);
      if (convs[0]) {
        setActiveId(convs[0].id);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    getAiConversation(activeId)
      .then((res) => {
        if (cancelled) return;
        setMessages(res.messages);
        setPlans(res.plans);
      })
      .catch(() => {
        if (!cancelled) setError('Unable to load conversation.');
      });
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  const handleNewConversation = async () => {
    setError(null);
    try {
      const created = await createAiConversation('New conversation', context);
      setConversations((prev) => [created, ...prev]);
      setActiveId(created.id);
      setMessages([]);
      setPlans([]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to create conversation.');
    }
  };

  const handleSubmitPrompt = async (overridePrompt?: string, overrideTask?: AiTaskType) => {
    const text = (overridePrompt ?? prompt).trim();
    const chosenTask = overrideTask ?? taskType;
    if (!text || sending) return;
    if (status && !status.aiEnabled) {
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
        const created = await createAiConversation(text.slice(0, 60), context);
        setConversations((prev) => [created, ...prev]);
        setActiveId(created.id);
        targetConversationId = created.id;
      }

      const payload = {
        prompt: text,
        taskType: chosenTask,
        ...(chosenTask === 'writing' ? { writingAction } : {}),
        ...(chosenTask === 'explain' ? { explainDepth } : {}),
        ...(chosenTask === 'summarize' ? { summaryStyle } : {}),
        ...(chosenTask === 'diagram' ? { diagramType } : {}),
        context,
      };

      const expectsJson =
        chosenTask === 'flashcards' ||
        chosenTask === 'quiz' ||
        chosenTask === 'practice_questions' ||
        chosenTask === 'diagram' ||
        chosenTask === 'action_plan';

      if (expectsJson) {
        const res = await sendAiMessage(targetConversationId, payload, controller.signal);
        setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
        if (res.plan) {
          setPlans((prev) => [res.plan!, ...prev]);
        }
      } else {
        await streamAiMessage(
          targetConversationId,
          payload,
          {
            onDelta: (delta) => setStreamingText((prev) => prev + delta),
            onDone: (res) => {
              setStreamingText('');
              setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
              if (res.plan) {
                setPlans((prev) => [res.plan!, ...prev]);
              }
            },
          },
          controller.signal,
        );
      }

      if (!overridePrompt) setPrompt('');
      const refreshed = await listAiConversations().catch(() => null);
      if (refreshed) setConversations(refreshed);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setFeedback('Generation stopped.');
      } else {
        setError(err instanceof Error ? err.message : 'AI request failed.');
      }
      setStreamingText('');
    } finally {
      setSending(false);
      abortRef.current = null;
    }
  };

  const handleRenameSubmit = async (id: string) => {
    const trimmed = renameTitle.trim();
    if (!trimmed) {
      setRenamingId(null);
      return;
    }
    try {
      const updated = await renameAiConversation(id, trimmed);
      setConversations((prev) => prev.map((c) => (c.id === id ? updated : c)));
    } finally {
      setRenamingId(null);
    }
  };

  const handleClearMessages = async () => {
    if (!activeId) return;
    try {
      await clearAiConversationMessages(activeId);
      setMessages([]);
      setPlans([]);
      setFeedback('Conversation messages cleared.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to clear messages.');
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await deleteAiConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeId === id) {
        setActiveId(null);
        setMessages([]);
        setPlans([]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete conversation.');
    }
  };

  const handleApprovePlan = async (planId: string, selectedActionIds: string[]) => {
    setPlanBusyId(planId);
    setError(null);
    try {
      const updated = await approveAiPlan(planId, selectedActionIds);
      setPlans((prev) => prev.map((p) => (p.id === planId ? updated : p)));
      setFeedback(
        updated.status === 'executed'
          ? 'Approved action plan executed successfully.'
          : 'Action plan completed with some failed steps. Review step details below.',
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to execute action plan.');
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleCancelPlan = async (planId: string) => {
    setPlanBusyId(planId);
    try {
      const updated = await cancelAiPlan(planId);
      setPlans((prev) => prev.map((p) => (p.id === planId ? updated : p)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to cancel action plan.');
    } finally {
      setPlanBusyId(null);
    }
  };

  const aiDisabled = status?.aiEnabled === false;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
        <div>
          <h1 className="flex items-center gap-2 font-serif text-2xl font-medium tracking-tight">
            <Sparkles className="size-5 text-primary" aria-hidden="true" />
            AI Productivity Assistant
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Context-aware study, writing, and organization assistant powered by OpenRouter.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {status?.model ? (
            <Badge variant="outline" className="text-xs">
              Model: {status.model}
            </Badge>
          ) : null}
          <Button type="button" size="sm" onClick={() => void handleNewConversation()}>
            <MessageSquarePlus className="mr-1.5 size-4" aria-hidden="true" />
            New chat
          </Button>
        </div>
      </div>

      {aiDisabled ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs"
        >
          <div className="flex items-center gap-2">
            <ShieldOff className="size-4 text-amber-600" aria-hidden="true" />
            <span>
              AI Assistant is currently disabled in your privacy preferences. Enable it to send
              prompts.
            </span>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href="/settings?section=security">Manage Privacy Settings</Link>
          </Button>
        </div>
      ) : null}

      {status && !status.available ? (
        <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
          OpenRouter API key is not configured on the server. AI requests will return an unavailable
          status until configured.
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Conversation History Sidebar */}
        <aside className="space-y-2 rounded-xl border border-border/80 bg-card p-3">
          <p className="px-1 text-xs font-semibold text-muted-foreground">Conversations</p>
          {conversations.length === 0 ? (
            <p className="px-1 py-4 text-xs text-muted-foreground">No saved conversations yet.</p>
          ) : (
            <div className="space-y-1">
              {conversations.map((conv) => (
                <div
                  key={conv.id}
                  className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                    activeId === conv.id ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50'
                  }`}
                >
                  {renamingId === conv.id ? (
                    <input
                      autoFocus
                      value={renameTitle}
                      onChange={(e) => setRenameTitle(e.target.value)}
                      onBlur={() => void handleRenameSubmit(conv.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleRenameSubmit(conv.id);
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                      className="min-w-0 flex-1 rounded border border-input bg-background px-1.5 py-0.5 text-xs"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveId(conv.id)}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <p className="truncate font-medium">{conv.title}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {formatWithPreferences(conv.lastMessageAt, regional)}
                      </p>
                    </button>
                  )}

                  <div className="flex shrink-0 items-center gap-0.5 opacity-80 group-hover:opacity-100">
                    <button
                      type="button"
                      aria-label="Rename conversation"
                      onClick={() => {
                        setRenamingId(conv.id);
                        setRenameTitle(conv.title);
                      }}
                      className="cursor-pointer rounded p-1 hover:bg-background/60"
                    >
                      <Pencil className="size-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete conversation"
                      onClick={() => void handleDeleteConversation(conv.id)}
                      className="cursor-pointer rounded p-1 text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-col gap-3">
          <ContextSelector
            topics={topics}
            notebooks={notebooks}
            value={context}
            onChange={setContext}
          />

          {/* Messages Panel */}
          <div className="flex min-h-[360px] flex-col rounded-xl border border-border/80 bg-card">
            <div className="flex items-center justify-between border-b border-border/70 px-4 py-2">
              <span className="text-xs font-medium text-muted-foreground">
                {messages.length} {messages.length === 1 ? 'message' : 'messages'}
              </span>
              {activeId && messages.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 text-xs text-muted-foreground hover:text-destructive"
                  onClick={() => void handleClearMessages()}
                >
                  <Eraser className="size-3.5" aria-hidden="true" />
                  Clear messages
                </Button>
              ) : null}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4">
              {messages.length === 0 && !streamingText ? (
                <div className="space-y-3 py-6 text-center">
                  <p className="text-sm font-medium text-foreground">
                    How can I help with your studies today?
                  </p>
                  <p className="text-xs text-muted-foreground">
                    AI outputs are assistive and may contain inaccuracies. Verify critical facts.
                  </p>
                  <div className="mx-auto flex max-w-2xl flex-wrap justify-center gap-1.5 pt-2">
                    {STARTER_PROMPTS.map((starter) => (
                      <button
                        key={starter.label}
                        type="button"
                        disabled={aiDisabled || sending}
                        onClick={() => {
                          setTaskType(starter.taskType);
                          void handleSubmitPrompt(starter.prompt, starter.taskType);
                        }}
                        className="cursor-pointer rounded-full border border-border bg-background px-3 py-1.5 text-xs transition-colors hover:border-primary/50 hover:bg-accent disabled:opacity-50"
                      >
                        {starter.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {messages.map((msg, idx) => {
                const linkedPlan = msg.structuredData?.planId
                  ? plans.find((p) => p.id === msg.structuredData?.planId)
                  : undefined;
                const previousUserPrompt =
                  msg.role === 'assistant' && idx > 0 && messages[idx - 1]?.role === 'user'
                    ? messages[idx - 1]
                    : undefined;

                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl p-3.5 ${
                      msg.role === 'user'
                        ? 'ml-auto max-w-2xl bg-primary/10 text-foreground'
                        : 'border border-border/70 bg-muted/20'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      <span>{msg.role === 'user' ? 'You' : 'Souvenir AI'}</span>
                      <span>{formatWithPreferences(msg.createdAt, regional)}</span>
                    </div>

                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap text-sm">{msg.content}</p>
                    ) : (
                      <>
                        <ResponseRenderer
                          message={msg}
                          onCopy={(text) => {
                            void navigator.clipboard?.writeText(text);
                            setFeedback('Copied response to clipboard.');
                          }}
                          onInsertIntoPage={(text) => setInsertContent(text)}
                          onRetry={
                            previousUserPrompt
                              ? () =>
                                  void handleSubmitPrompt(
                                    previousUserPrompt.content,
                                    previousUserPrompt.taskType,
                                  )
                              : undefined
                          }
                        />
                        {linkedPlan ? (
                          <ActionPlanCard
                            plan={linkedPlan}
                            busy={planBusyId === linkedPlan.id}
                            onApprove={(pid, ids) => void handleApprovePlan(pid, ids)}
                            onCancel={(pid) => void handleCancelPlan(pid)}
                          />
                        ) : null}
                      </>
                    )}
                  </div>
                );
              })}

              {streamingText ? (
                <div className="rounded-xl border border-primary/30 bg-muted/20 p-3.5">
                  <div className="mb-1 flex items-center gap-2 text-[10px] font-medium uppercase tracking-wider text-primary">
                    <Loader2 className="size-3 animate-spin" />
                    <span>Souvenir AI (streaming)</span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-foreground">{streamingText}</p>
                </div>
              ) : null}
            </div>

            {error ? (
              <div className="mx-4 mb-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </div>
            ) : null}

            {feedback ? (
              <div className="mx-4 mb-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-primary">
                {feedback}
              </div>
            ) : null}

            {/* Prompt Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitPrompt();
              }}
              className="space-y-2 border-t border-border/70 p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  ariaLabel="AI task type"
                  value={taskType}
                  onValueChange={(v) => setTaskType(v as AiTaskType)}
                  options={AI_TASK_OPTIONS}
                  className="h-8 w-48 text-xs"
                />
                {taskType === 'writing' ? (
                  <Select
                    ariaLabel="Writing action"
                    value={writingAction}
                    onValueChange={(v) => setWritingAction(v as AiWritingAction)}
                    options={[
                      { value: 'improve', label: 'Improve writing' },
                      { value: 'continue', label: 'Continue writing' },
                      { value: 'rewrite', label: 'Rewrite' },
                      { value: 'simplify', label: 'Simplify' },
                      { value: 'expand', label: 'Expand' },
                      { value: 'shorten', label: 'Shorten' },
                      { value: 'fix_grammar', label: 'Fix grammar' },
                      { value: 'clarity', label: 'Improve clarity' },
                      { value: 'titles', label: 'Generate titles' },
                      { value: 'outlines', label: 'Generate outlines' },
                    ]}
                    className="h-8 w-40 text-xs"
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
                      { value: 'step_by_step', label: 'Step by step' },
                    ]}
                    className="h-8 w-36 text-xs"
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
                    className="h-8 w-36 text-xs"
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
                    className="h-8 w-32 text-xs"
                  />
                ) : null}
              </div>

              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSubmitPrompt();
                    }
                  }}
                  disabled={aiDisabled || sending}
                  placeholder={
                    aiDisabled
                      ? 'Enable AI in Settings to send prompts…'
                      : 'Ask Souvenir AI about your selected notes (Enter to send, Shift+Enter for newline)…'
                  }
                  aria-label="AI prompt input"
                  className="min-w-0 flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-2 focus:outline-ring disabled:opacity-50"
                />
                {sending ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Stop generation"
                    onClick={() => abortRef.current?.abort()}
                  >
                    <Square className="size-4" />
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    size="icon"
                    disabled={aiDisabled || !prompt.trim()}
                    aria-label="Send prompt"
                  >
                    <Send className="size-4" />
                  </Button>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>

      <InsertPreviewDialog
        open={insertContent !== null}
        content={insertContent ?? ''}
        notebooks={notebooks}
        onClose={() => setInsertContent(null)}
        onSuccess={(msg) => setFeedback(msg)}
      />
    </div>
  );
}
