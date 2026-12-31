import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import type { AppConfiguration } from '../../config/configuration';
import { isPlaceholderSecret } from '../../config/env.schema';

const DEFAULT_AI_TIMEOUT_MS = 35_000;
const DEFAULT_OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_OPENROUTER_MODEL = 'openai/gpt-4o-mini';

export interface OpenRouterMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OpenRouterChatOptions {
  messages: OpenRouterMessage[];
  temperature?: number;
  maxTokens?: number;
  responseFormatJson?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface OpenRouterUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface OpenRouterChatResult {
  content: string;
  model: string;
  usage: OpenRouterUsage | null;
  durationMs: number;
  statusCode: number;
}

function extractTextFromChoiceContent(rawContent: unknown): string {
  if (typeof rawContent === 'string') {
    return rawContent.trim();
  }
  if (Array.isArray(rawContent)) {
    return rawContent
      .map((part) => {
        if (part && typeof part === 'object' && 'text' in part) {
          return typeof (part as { text?: unknown }).text === 'string'
            ? (part as { text: string }).text
            : '';
        }
        return '';
      })
      .join('')
      .trim();
  }
  return '';
}

@Injectable()
export class OpenRouterService {
  private readonly logger = new Logger(OpenRouterService.name);

  constructor(private readonly configService: ConfigService<AppConfiguration, true>) {}

  isAvailable(): boolean {
    const openRouter = this.configService.get('openRouter', { infer: true });
    const apiKey = openRouter?.apiKey?.trim() ?? '';
    return apiKey.length > 0 && !isPlaceholderSecret(apiKey);
  }

  getConfiguredModel(): string {
    const openRouter = this.configService.get('openRouter', { infer: true });
    const model = openRouter?.model?.trim() || DEFAULT_OPENROUTER_MODEL;
    if (!/^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._:-]+)+$/.test(model)) {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'Configured AI model identifier is invalid.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return model;
  }

  private getValidatedConfig(): { apiKey: string; baseUrl: string; model: string } {
    const openRouter = this.configService.get('openRouter', { infer: true });
    const apiKey = openRouter?.apiKey?.trim() ?? '';
    if (!apiKey || isPlaceholderSecret(apiKey)) {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'AI Assistant is unavailable because the OpenRouter API key is not configured.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const baseUrl = (openRouter?.baseUrl ?? DEFAULT_OPENROUTER_BASE_URL).replace(/\/+$/, '');
    const model = this.getConfiguredModel();
    return { apiKey, baseUrl, model };
  }

  private mapUpstreamError(status: number): AppException {
    if (status === 401 || status === 403) {
      return new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'AI provider authentication failed. Please check server OpenRouter configuration.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    if (status === 402 || status === 429) {
      return new AppException(
        ApiErrorCode.RATE_LIMIT_EXCEEDED,
        'AI provider quota or rate limit reached. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (status === 400 || status === 404) {
      return new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'AI provider rejected the configured model or request parameters.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return new AppException(
      ApiErrorCode.INTERNAL_ERROR,
      'AI provider returned an unexpected error. Please try again.',
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  async completeChat(options: OpenRouterChatOptions): Promise<OpenRouterChatResult> {
    const { apiKey, baseUrl, model } = this.getValidatedConfig();
    const timeoutMs = options.timeoutMs ?? DEFAULT_AI_TIMEOUT_MS;
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const combinedSignal = options.signal
      ? AbortSignal.any([options.signal, timeoutSignal])
      : timeoutSignal;

    const startedAt = Date.now();
    let response: Response;
    try {
      response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: options.temperature ?? 0.3,
          max_tokens: options.maxTokens ?? 1800,
          ...(options.responseFormatJson ? { response_format: { type: 'json_object' } } : {}),
          messages: options.messages,
        }),
        signal: combinedSignal,
      });
    } catch (error: unknown) {
      const isTimeout =
        error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      this.logger.warn(
        `OpenRouter request failed (model=${model}, timeout=${isTimeout}, durationMs=${Date.now() - startedAt})`,
      );
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        isTimeout
          ? 'AI request timed out. Please try again.'
          : 'Could not reach the AI provider. Please try again.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (!response.ok) {
      this.logger.warn(
        `OpenRouter upstream error (status=${response.status}, model=${model}, durationMs=${Date.now() - startedAt})`,
      );
      throw this.mapUpstreamError(response.status);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'AI provider returned a malformed response.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const record = payload as {
      model?: unknown;
      choices?: Array<{ message?: { content?: unknown } }>;
      usage?: {
        prompt_tokens?: unknown;
        completion_tokens?: unknown;
        total_tokens?: unknown;
      };
    };

    const content = extractTextFromChoiceContent(record?.choices?.[0]?.message?.content);
    if (!content) {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'AI provider returned an empty response.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const usage: OpenRouterUsage | null =
      record?.usage &&
      typeof record.usage.prompt_tokens === 'number' &&
      typeof record.usage.completion_tokens === 'number'
        ? {
            promptTokens: record.usage.prompt_tokens,
            completionTokens: record.usage.completion_tokens,
            totalTokens:
              typeof record.usage.total_tokens === 'number'
                ? record.usage.total_tokens
                : record.usage.prompt_tokens + record.usage.completion_tokens,
          }
        : null;

    const durationMs = Date.now() - startedAt;
    this.logger.log(
      `OpenRouter completion succeeded (model=${typeof record.model === 'string' ? record.model : model}, durationMs=${durationMs})`,
    );

    return {
      content,
      model: typeof record.model === 'string' ? record.model : model,
      usage,
      durationMs,
      statusCode: response.status,
    };
  }

  async streamChat(
    options: OpenRouterChatOptions,
    onDelta: (chunk: string) => void,
  ): Promise<OpenRouterChatResult> {
    const { apiKey, baseUrl, model } = this.getValidatedConfig();
    const timeoutMs = options.timeoutMs ?? DEFAULT_AI_TIMEOUT_MS;
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const combinedSignal = options.signal
      ? AbortSignal.any([options.signal, timeoutSignal])
      : timeoutSignal;

    const startedAt = Date.now();
    let response: Response;
    try {
      response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          stream: true,
          temperature: options.temperature ?? 0.3,
          max_tokens: options.maxTokens ?? 1800,
          messages: options.messages,
        }),
        signal: combinedSignal,
      });
    } catch (error: unknown) {
      const isTimeout =
        error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        isTimeout
          ? 'AI request timed out. Please try again.'
          : 'Could not reach the AI provider. Please try again.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (!response.ok) {
      this.logger.warn(
        `OpenRouter stream upstream error (status=${response.status}, model=${model})`,
      );
      throw this.mapUpstreamError(response.status);
    }

    if (!response.body) {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'AI provider stream was empty.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullContent = '';
    let resolvedModel = model;
    let usage: OpenRouterUsage | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') continue;

        try {
          const parsed = JSON.parse(data) as {
            model?: unknown;
            choices?: Array<{ delta?: { content?: unknown } }>;
            usage?: {
              prompt_tokens?: unknown;
              completion_tokens?: unknown;
              total_tokens?: unknown;
            };
          };
          if (typeof parsed.model === 'string') {
            resolvedModel = parsed.model;
          }
          const delta = parsed.choices?.[0]?.delta?.content;
          if (typeof delta === 'string' && delta.length > 0) {
            fullContent += delta;
            onDelta(delta);
          }
          if (
            parsed.usage &&
            typeof parsed.usage.prompt_tokens === 'number' &&
            typeof parsed.usage.completion_tokens === 'number'
          ) {
            usage = {
              promptTokens: parsed.usage.prompt_tokens,
              completionTokens: parsed.usage.completion_tokens,
              totalTokens:
                typeof parsed.usage.total_tokens === 'number'
                  ? parsed.usage.total_tokens
                  : parsed.usage.prompt_tokens + parsed.usage.completion_tokens,
            };
          }
        } catch {
          // Ignore malformed SSE keepalive/partial chunks cleanly.
        }
      }
    }

    const trimmed = fullContent.trim();
    if (!trimmed) {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'AI provider returned an empty stream.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const durationMs = Date.now() - startedAt;
    this.logger.log(
      `OpenRouter stream succeeded (model=${resolvedModel}, durationMs=${durationMs})`,
    );

    return {
      content: trimmed,
      model: resolvedModel,
      usage,
      durationMs,
      statusCode: response.status,
    };
  }
}
