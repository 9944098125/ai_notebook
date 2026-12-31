import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { ApiErrorCode, AppException } from '../../../common/exceptions/error-codes';
import type { AppConfiguration } from '../../../config/configuration';
import { isPlaceholderSecret } from '../../../config/env.schema';
import type {
  HandwritingRecognitionAdapter,
  HandwritingRecognitionInput,
  HandwritingRecognitionResult,
} from './handwriting-recognition.adapter';

const DEFAULT_RECOGNITION_TIMEOUT_MS = 20_000;

@Injectable()
export class OpenRouterVisionHandwritingAdapter implements HandwritingRecognitionAdapter {
  readonly providerName = 'openrouter-vision';

  constructor(private readonly configService: ConfigService<AppConfiguration, true>) {}

  isAvailable(): boolean {
    const openRouter = this.configService.get('openRouter', { infer: true });
    const apiKey = openRouter?.apiKey?.trim() ?? '';
    return apiKey.length > 0 && !isPlaceholderSecret(apiKey);
  }

  async recognize(
    input: HandwritingRecognitionInput,
    signal?: AbortSignal,
  ): Promise<HandwritingRecognitionResult> {
    const openRouter = this.configService.get('openRouter', { infer: true });
    const apiKey = openRouter?.apiKey?.trim() ?? '';
    if (!apiKey || isPlaceholderSecret(apiKey)) {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'Handwriting recognition provider is not configured.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const baseUrl = (openRouter?.baseUrl ?? 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
    const model = openRouter?.model?.trim() || 'openai/gpt-4o-mini';

    const timeoutSignal = AbortSignal.timeout(DEFAULT_RECOGNITION_TIMEOUT_MS);
    const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    const systemPrompt =
      'You are a precise OCR handwriting transcription engine. Transcribe the handwritten text in the image into plain text. Preserve line breaks. Do not wrap in markdown code fences, do not add explanations, and do not emit HTML.';
    const userPrompt = input.languageHint
      ? `Transcribe the handwritten text (language hint: ${input.languageHint}). Return only the transcribed plain text.`
      : 'Transcribe the handwritten text in this image. Return only the transcribed plain text.';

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
          temperature: 0,
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: [
                { type: 'text', text: userPrompt },
                { type: 'image_url', image_url: { url: input.imageDataUrl } },
              ],
            },
          ],
        }),
        signal: combinedSignal,
      });
    } catch (error: unknown) {
      const isTimeout =
        error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        isTimeout
          ? 'Handwriting recognition timed out. Please try again.'
          : 'Could not reach the handwriting recognition service.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    if (!response.ok) {
      throw new AppException(
        ApiErrorCode.INTERNAL_ERROR,
        'Handwriting recognition provider returned an error. Please try again later.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const rawContent = payload?.choices?.[0]?.message?.content;
    const text = typeof rawContent === 'string' ? rawContent.replace(/\0/g, '').trim() : '';

    return {
      text,
      ...(input.languageHint ? { language: input.languageHint } : {}),
    };
  }
}
