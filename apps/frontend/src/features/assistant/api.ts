import { env } from '@/config/env';
import {
  CSRF_HEADER_NAME,
  apiRequest,
  ensureCsrfToken,
  getActiveCsrfToken,
} from '@/lib/api-client';
import type {
  AiActionPlan,
  AiContextSelection,
  AiConversationSummary,
  AiMessage,
  AiScope,
  AiStatus,
  SendAiMessagePayload,
} from './types';

export function fetchAiStatus(): Promise<AiStatus> {
  return apiRequest<AiStatus>('/ai/status', { method: 'GET' });
}

export function listAiConversations(
  scope: AiScope = 'global',
  notebookId?: string,
): Promise<AiConversationSummary[]> {
  const params = new URLSearchParams({ scope });
  if (notebookId) params.set('notebookId', notebookId);
  return apiRequest<AiConversationSummary[]>(`/ai/conversations?${params.toString()}`, {
    method: 'GET',
  });
}

export function createAiConversation(options: {
  scope: AiScope;
  notebookId?: string;
  title?: string;
  context?: AiContextSelection;
}): Promise<AiConversationSummary> {
  return apiRequest<AiConversationSummary>('/ai/conversations', {
    method: 'POST',
    body: options,
  });
}

export function getAiConversation(conversationId: string): Promise<{
  conversation: AiConversationSummary;
  messages: AiMessage[];
  plans: AiActionPlan[];
}> {
  return apiRequest(`/ai/conversations/${conversationId}`, { method: 'GET' });
}

export function renameAiConversation(
  conversationId: string,
  title: string,
): Promise<AiConversationSummary> {
  return apiRequest<AiConversationSummary>(`/ai/conversations/${conversationId}`, {
    method: 'PATCH',
    body: { title },
  });
}

export function clearAiConversationMessages(
  conversationId: string,
): Promise<{ deletedMessages: number }> {
  return apiRequest<{ deletedMessages: number }>(`/ai/conversations/${conversationId}/messages`, {
    method: 'DELETE',
  });
}

export function deleteAiConversation(conversationId: string): Promise<{ deletedId: string }> {
  return apiRequest<{ deletedId: string }>(`/ai/conversations/${conversationId}`, {
    method: 'DELETE',
  });
}

export function sendAiMessage(
  conversationId: string,
  payload: SendAiMessagePayload,
  signal?: AbortSignal,
): Promise<{
  userMessage: AiMessage;
  assistantMessage: AiMessage;
  plan: AiActionPlan | null;
}> {
  return apiRequest(`/ai/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: payload,
    signal,
  });
}

export async function streamAiMessage(
  conversationId: string,
  payload: SendAiMessagePayload,
  handlers: {
    onDelta: (text: string) => void;
    onDone: (result: {
      userMessage: AiMessage;
      assistantMessage: AiMessage;
      plan: AiActionPlan | null;
    }) => void;
  },
  signal?: AbortSignal,
): Promise<void> {
  const url = `${env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '')}/ai/conversations/${conversationId}/messages/stream`;
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const csrfToken = (await ensureCsrfToken()) ?? getActiveCsrfToken();
  if (csrfToken) {
    headers.set(CSRF_HEADER_NAME, csrfToken);
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok || !response.body) {
    const fallback = await response.json().catch(() => null);
    const msg =
      fallback && typeof fallback.message === 'string'
        ? fallback.message
        : 'AI request failed. Please try again.';
    throw new Error(msg);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';

    for (const rawEvent of events) {
      const lines = rawEvent.split('\n');
      let eventType = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event:')) eventType = line.slice(6).trim();
        if (line.startsWith('data:')) dataStr += line.slice(5).trim();
      }
      if (!dataStr) continue;
      const parsed = JSON.parse(dataStr) as Record<string, unknown>;
      if (eventType === 'delta' && typeof parsed.text === 'string') {
        handlers.onDelta(parsed.text);
      } else if (eventType === 'error') {
        throw new Error(typeof parsed.message === 'string' ? parsed.message : 'AI request failed.');
      } else if (eventType === 'done') {
        handlers.onDone(
          parsed as unknown as {
            userMessage: AiMessage;
            assistantMessage: AiMessage;
            plan: AiActionPlan | null;
          },
        );
      }
    }
  }
}

export function approveAiPlan(planId: string, selectedActionIds: string[]): Promise<AiActionPlan> {
  return apiRequest<AiActionPlan>(`/ai/plans/${planId}/approve`, {
    method: 'POST',
    body: { selectedActionIds },
  });
}

export function cancelAiPlan(planId: string): Promise<AiActionPlan> {
  return apiRequest<AiActionPlan>(`/ai/plans/${planId}/cancel`, {
    method: 'POST',
  });
}

export async function transcribeAssistantAudio(
  audioBlob: Blob,
  language?: string,
): Promise<{ text: string; model: string; durationMs: number }> {
  const formData = new FormData();
  formData.append('audio', audioBlob, 'recording.webm');
  if (language) formData.append('language', language);
  return apiRequest<{ text: string; model: string; durationMs: number }>('/ai/audio/transcribe', {
    method: 'POST',
    body: formData,
  });
}

export async function synthesizeAssistantSpeech(
  text: string,
  voice?: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const url = `${env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '')}/ai/audio/speech`;
  const headers = new Headers({ 'Content-Type': 'application/json' });
  const csrfToken = (await ensureCsrfToken()) ?? getActiveCsrfToken();
  if (csrfToken) {
    headers.set(CSRF_HEADER_NAME, csrfToken);
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    credentials: 'include',
    signal,
    body: JSON.stringify({ text, ...(voice ? { voice } : {}) }),
  });

  if (!response.ok) {
    const fallback = await response.json().catch(() => null);
    const msg =
      fallback && typeof fallback.message === 'string'
        ? fallback.message
        : 'Unable to generate speech audio.';
    throw new Error(msg);
  }

  return response.blob();
}
