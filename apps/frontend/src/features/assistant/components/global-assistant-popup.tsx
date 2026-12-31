'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Eraser,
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
import { formatWithPreferences } from '@/features/settings/constants';
import { useWorkspace } from '@/features/workspace/workspace-provider';
import { emitWorkspaceDataChanged } from '@/lib/workspace-events';
import {
  approveAiPlan,
  cancelAiPlan,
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
  AiActionPlan,
  AiConversationSummary,
  AiMessage,
  AiStatus,
  AiTaskType,
} from '../types';
import { GLOBAL_AI_STARTER_PROMPTS } from '../utils';
import { ActionPlanCard } from './action-plan-card';
import { ResponseRenderer } from './response-renderer';
import { VoiceInputButton } from './voice-controls';

interface GlobalAssistantPopupProps {
  open: boolean;
  onClose: () => void;
}

export function GlobalAssistantPopup({ open, onClose }: GlobalAssistantPopupProps) {
  const { preferences } = useWorkspace();
  const regional = preferences?.regional;

  const [status, setStatus] = React.useState<AiStatus | null>(null);
  const [conversations, setConversations] = React.useState<AiConversationSummary[]>([]);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<AiMessage[]>([]);
  const [plans, setPlans] = React.useState<AiActionPlan[]>([]);

  const [taskType, setTaskType] = React.useState<AiTaskType>('global_crud');
  const [prompt, setPrompt] = React.useState('');
  const [sending, setSending] = React.useState(false);
  const [streamingText, setStreamingText] = React.useState('');
  const [planBusyId, setPlanBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const abortRef = React.useRef<AbortController | null>(null);
  const panelRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (target.closest('[aria-label="Global AI Assistant"]')) return;
      if (
        target.closest('[data-radix-popper-content-wrapper]') ||
        target.closest('[role="listbox"]') ||
        target.closest('[role="menu"]')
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
    if (!open) return;
    let cancelled = false;
    void Promise.all([
      fetchAiStatus().catch(() => null),
      listAiConversations('global').catch(() => [] as AiConversationSummary[]),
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
  }, [open]);

  React.useEffect(() => {
    if (!open || !activeId) return;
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
  }, [open, activeId]);

  if (!open) return null;

  const aiDisabled = status?.aiEnabled === false;

  const handleNewConversation = async () => {
    setError(null);
    try {
      const created = await createAiConversation({
        scope: 'global',
        title: 'New workspace chat',
      });
      setConversations((prev) => [created, ...prev]);
      setActiveId(created.id);
      setMessages([]);
      setPlans([]);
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
          scope: 'global',
          title: text.slice(0, 60),
        });
        setConversations((prev) => [created, ...prev]);
        setActiveId(created.id);
        targetConversationId = created.id;
      }

      if (chosenTask === 'global_crud') {
        const res = await sendAiMessage(
          targetConversationId,
          { prompt: text, taskType: chosenTask },
          controller.signal,
        );
        setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
        if (res.plan) {
          setPlans((prev) => [res.plan!, ...prev]);
        }
      } else {
        await streamAiMessage(
          targetConversationId,
          { prompt: text, taskType: chosenTask },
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
      const refreshed = await listAiConversations('global').catch(() => null);
      if (refreshed) setConversations(refreshed);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setFeedback('Generation stopped.');
      } else {
        setError(err instanceof Error ? err.message : 'Global Assistant request failed.');
      }
      setStreamingText('');
    } finally {
      setSending(false);
      abortRef.current = null;
    }
  };

  const handleApprovePlan = async (planId: string, selectedActionIds: string[]) => {
    setPlanBusyId(planId);
    setError(null);
    try {
      const updated = await approveAiPlan(planId, selectedActionIds);
      setPlans((prev) => prev.map((p) => (p.id === planId ? updated : p)));
      emitWorkspaceDataChanged({
        scope: 'global',
        actions: updated.operations.filter((op) => op.status === 'completed').map((op) => op.type),
      });
      setFeedback(
        updated.status === 'executed'
          ? 'Workspace changes applied.'
          : 'Completed with some failed steps.',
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
    } finally {
      setPlanBusyId(null);
    }
  };

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-label="Global AI Assistant"
      className="fixed right-3 top-16 z-50 flex max-h-[calc(100vh-5rem)] w-[calc(100vw-1.5rem)] max-w-md flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl sm:right-6"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border/80 bg-muted/20 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold">Global AI Assistant</h2>
            <p className="truncate text-[10px] text-muted-foreground">
              Manages Topics, Notebooks &amp; Favorites
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="New global conversation"
            onClick={() => void handleNewConversation()}
          >
            <MessageSquarePlus className="size-3.5" aria-hidden="true" />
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
                  void clearAiConversationMessages(activeId).then(() => {
                    setMessages([]);
                    setPlans([]);
                  })
                }
              >
                <Eraser className="size-3.5" aria-hidden="true" />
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
                    setPlans([]);
                  })
                }
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </Button>
            </>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label="Close Global AI Assistant"
            onClick={onClose}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Conversation switcher */}
      {conversations.length > 0 ? (
        <div className="border-b border-border/60 px-3 py-1.5">
          <Select
            ariaLabel="Global conversation history"
            value={activeId ?? ''}
            placeholder="Select conversation…"
            onValueChange={setActiveId}
            options={conversations.map((c) => ({
              value: c.id,
              label: `${c.title} (${formatWithPreferences(c.lastMessageAt, regional)})`,
            }))}
            className="h-7 text-xs"
          />
        </div>
      ) : null}

      {aiDisabled ? (
        <div className="m-3 flex items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs">
          <span className="flex items-center gap-1.5">
            <ShieldOff className="size-3.5 text-amber-600" />
            AI disabled in privacy settings.
          </span>
          <Link href="/settings?section=security" onClick={onClose} className="underline">
            Settings
          </Link>
        </div>
      ) : null}

      {/* Messages */}
      <div className="min-h-[220px] flex-1 space-y-3 overflow-y-auto p-3">
        {messages.length === 0 && !streamingText ? (
          <div className="space-y-2.5 py-3 text-center">
            <Badge variant="outline" className="text-[10px]">
              Global Scope · No Page Edits
            </Badge>
            <p className="text-xs text-muted-foreground">
              Ask me to create, rename, move, or favorite Topics &amp; Notebooks. To edit page
              content, open a notebook and use the Notebook Assistant.
            </p>
            <div className="flex flex-wrap justify-center gap-1.5 pt-1">
              {GLOBAL_AI_STARTER_PROMPTS.map((starter) => (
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
          const linkedPlan = msg.structuredData?.planId
            ? plans.find((p) => p.id === msg.structuredData?.planId)
            : undefined;
          const prevUser =
            msg.role === 'assistant' && idx > 0 && messages[idx - 1]?.role === 'user'
              ? messages[idx - 1]
              : undefined;

          return (
            <div
              key={msg.id}
              className={`rounded-lg p-2.5 text-xs ${
                msg.role === 'user'
                  ? 'ml-auto max-w-[85%] bg-primary/10 text-foreground'
                  : 'border border-border/70 bg-muted/20'
              }`}
            >
              {msg.role === 'user' ? (
                <p className="whitespace-pre-wrap">{msg.content}</p>
              ) : (
                <>
                  <ResponseRenderer
                    message={msg}
                    onCopy={(text) => {
                      void navigator.clipboard?.writeText(text);
                      setFeedback('Copied.');
                    }}
                    onAudioError={setError}
                    onRetry={
                      prevUser
                        ? () => void handleSubmit(prevUser.content, prevUser.taskType)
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
          <div className="rounded-lg border border-primary/30 bg-muted/20 p-2.5 text-xs">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-primary">
              <Loader2 className="size-3 animate-spin" />
              Streaming…
            </div>
            <p className="whitespace-pre-wrap">{streamingText}</p>
          </div>
        ) : null}
      </div>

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
        className="space-y-2 border-t border-border/70 p-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <Select
            ariaLabel="Global Assistant mode"
            value={taskType}
            onValueChange={(v) => setTaskType(v as AiTaskType)}
            options={[
              { value: 'global_crud', label: 'Workspace Actions (CRUD)' },
              { value: 'knowledge_organization', label: 'Organize Workspace' },
              { value: 'chat', label: 'General Question' },
            ]}
            className="h-7 text-xs"
          />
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
            placeholder="e.g. Create a topic 'System Design'…"
            aria-label="Global AI prompt"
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
              aria-label="Send to Global AI"
            >
              <Send className="size-3.5" />
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
