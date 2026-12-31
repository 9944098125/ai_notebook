import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import type { AppConfiguration } from '../../config/configuration';
import { isPlaceholderSecret } from '../../config/env.schema';

const OPENAI_API_BASE = 'https://api.openai.com/v1';
const DEFAULT_AUDIO_TIMEOUT_MS = 30_000;
const DEFAULT_STT_MODEL = 'gpt-4o-mini-transcribe';
const DEFAULT_TTS_MODEL = 'gpt-4o-mini-tts';
const DEFAULT_TTS_VOICE = 'marin';
export const MAX_STT_AUDIO_BYTES = 15 * 1024 * 1024;
export const MAX_TTS_INPUT_CHARS = 4096;

export const ALLOWED_STT_MIME_TYPES = new Set([
  'audio/webm',
  'video/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/ogg',
  'audio/flac',
]);

export interface OpenAiTranscriptionResult {
  text: string;
  model: string;
  durationMs: number;
}

export interface OpenAiSpeechResult {
  audioBuffer: Buffer;
  contentType: 'audio/mpeg';
  model: string;
  voice: string;
  durationMs: number;
}

function normalizeMimeType(raw: string): string {
  return (raw.split(';')[0] ?? '').trim().toLowerCase();
}

function extensionForMime(mime: string): string {
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('mp4') || mime.includes('m4a')) return 'm4a';
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('flac')) return 'flac';
  return 'webm';
}

@Injectable()
export class OpenAiAudioService {
  private readonly logger = new Logger(OpenAiAudioService.name);

  constructor(private readonly configService: ConfigService<AppConfiguration, true>) {}

  isAvailable(): boolean {
    const openAi = this.configService.get('openAi', { infer: true });
    const apiKey = openAi?.apiKey?.trim() ?? '';
    return apiKey.length > 0 && !isPlaceholderSecret(apiKey);
  }

  getConfiguredModels(): { sttModel: string; ttsModel: string; ttsVoice: string } {
    const openAi = this.configService.get('openAi', { infer: true });
    return {
      sttModel: openAi?.sttModel?.trim() || DEFAULT_STT_MODEL,
      ttsModel: openAi?.ttsModel?.trim() || DEFAULT_TTS_MODEL,
      ttsVoice: openAi?.ttsVoice?.trim() || DEFAULT_TTS_VOICE,
    };
  }

  private getApiKeyOrThrow(): string {
    const openAi = this.configService.get('openAi', { infer: true });
    const apiKey = openAi?.apiKey?.trim() ?? '';
    if (!apiKey || isPlaceholderSecret(apiKey)) {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'OpenAI audio services are unavailable because OPENAI_API_KEY is not configured.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return apiKey;
  }

  private mapUpstreamError(status: number, capability: 'STT' | 'TTS'): AppException {
    if (status === 401 || status === 403) {
      return new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        `OpenAI ${capability} authentication failed. Please verify server configuration.`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    if (status === 429) {
      return new AppException(
        ApiErrorCode.RATE_LIMIT_EXCEEDED,
        `OpenAI ${capability} rate limit or quota exceeded. Please try again later.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (status === 400 || status === 404) {
      return new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        `OpenAI ${capability} rejected the audio request or model configuration.`,
        HttpStatus.BAD_REQUEST,
      );
    }
    return new AppException(
      ApiErrorCode.INTERNAL_ERROR,
      `OpenAI ${capability} service returned an unexpected error.`,
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  async transcribeAudio(input: {
    buffer: Buffer;
    mimeType: string;
    language?: string;
    signal?: AbortSignal;
  }): Promise<OpenAiTranscriptionResult> {
    const apiKey = this.getApiKeyOrThrow();
    const { sttModel } = this.getConfiguredModels();
    const cleanMime = normalizeMimeType(input.mimeType);

    if (!ALLOWED_STT_MIME_TYPES.has(cleanMime)) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Unsupported audio format. Allowed: webm, mp4, m4a, mp3, wav, ogg, flac.',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!input.buffer || input.buffer.length === 0) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Audio recording cannot be empty.',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (input.buffer.length > MAX_STT_AUDIO_BYTES) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Audio recording exceeds the 15 MB limit.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const formData = new FormData();
    const ext = extensionForMime(cleanMime);
    const blob = new Blob([new Uint8Array(input.buffer)], { type: cleanMime });
    formData.append('file', blob, `recording.${ext}`);
    formData.append('model', sttModel);
    if (input.language?.trim()) {
      formData.append('language', input.language.trim().slice(0, 12));
    }

    const timeoutSignal = AbortSignal.timeout(DEFAULT_AUDIO_TIMEOUT_MS);
    const combinedSignal = input.signal
      ? AbortSignal.any([input.signal, timeoutSignal])
      : timeoutSignal;

    const startedAt = Date.now();
    let response: Response;
    try {
      response = await fetch(`${OPENAI_API_BASE}/audio/transcriptions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        body: formData,
        signal: combinedSignal,
      });
    } catch (error: unknown) {
      const isTimeout =
        error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        isTimeout
          ? 'Speech-to-text request timed out. Please try again.'
          : 'Could not reach OpenAI speech-to-text service.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (!response.ok) {
      this.logger.warn(`OpenAI STT upstream error (status=${response.status}, model=${sttModel})`);
      throw this.mapUpstreamError(response.status, 'STT');
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'OpenAI speech-to-text returned a malformed response.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const text =
      payload &&
      typeof payload === 'object' &&
      typeof (payload as { text?: unknown }).text === 'string'
        ? (payload as { text: string }).text.replace(/\0/g, '').trim()
        : '';

    const durationMs = Date.now() - startedAt;
    this.logger.log(`OpenAI STT succeeded (model=${sttModel}, durationMs=${durationMs})`);

    return {
      text,
      model: sttModel,
      durationMs,
    };
  }

  async synthesizeSpeech(input: {
    text: string;
    voice?: string;
    signal?: AbortSignal;
  }): Promise<OpenAiSpeechResult> {
    const apiKey = this.getApiKeyOrThrow();
    const { ttsModel, ttsVoice } = this.getConfiguredModels();
    const cleanedText = input.text.replace(/\0/g, '').trim();

    if (!cleanedText) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Text for speech synthesis cannot be empty.',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (cleanedText.length > MAX_TTS_INPUT_CHARS) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        `Text for speech synthesis must not exceed ${MAX_TTS_INPUT_CHARS} characters.`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const voice = input.voice?.trim() || ttsVoice;
    const timeoutSignal = AbortSignal.timeout(DEFAULT_AUDIO_TIMEOUT_MS);
    const combinedSignal = input.signal
      ? AbortSignal.any([input.signal, timeoutSignal])
      : timeoutSignal;

    const startedAt = Date.now();
    let response: Response;
    try {
      response = await fetch(`${OPENAI_API_BASE}/audio/speech`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: ttsModel,
          voice,
          input: cleanedText,
          response_format: 'mp3',
        }),
        signal: combinedSignal,
      });
    } catch (error: unknown) {
      const isTimeout =
        error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        isTimeout
          ? 'Text-to-speech request timed out. Please try again.'
          : 'Could not reach OpenAI text-to-speech service.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (!response.ok) {
      this.logger.warn(`OpenAI TTS upstream error (status=${response.status}, model=${ttsModel})`);
      throw this.mapUpstreamError(response.status, 'TTS');
    }

    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = Buffer.from(arrayBuffer);
    if (audioBuffer.length === 0) {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'OpenAI text-to-speech returned empty audio.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const durationMs = Date.now() - startedAt;
    this.logger.log(`OpenAI TTS succeeded (model=${ttsModel}, durationMs=${durationMs})`);

    return {
      audioBuffer,
      contentType: 'audio/mpeg',
      model: ttsModel,
      voice,
      durationMs,
    };
  }
}
