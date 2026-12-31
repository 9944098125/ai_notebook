import { apiRequest } from '@/lib/api-client';

export interface HandwritingAlternative {
  text: string;
  confidence?: number;
}

export interface HandwritingRecognitionResult {
  text: string;
  confidence?: number;
  language?: string;
  alternatives?: HandwritingAlternative[];
}

export function recognizeHandwriting(
  notebookId: string,
  pageId: string,
  payload: {
    strokeIds: string[];
    imageDataUrl: string;
    languageHint?: string;
  },
  signal?: AbortSignal,
): Promise<HandwritingRecognitionResult> {
  return apiRequest<HandwritingRecognitionResult>(
    `/notebooks/${encodeURIComponent(notebookId)}/pages/${encodeURIComponent(pageId)}/handwriting/recognize`,
    {
      method: 'POST',
      body: payload,
      signal,
    },
  );
}
