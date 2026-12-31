export const HANDWRITING_RECOGNITION_ADAPTER = Symbol('HANDWRITING_RECOGNITION_ADAPTER');

export interface HandwritingRecognitionInput {
  imageDataUrl: string;
  strokeCount: number;
  languageHint?: string;
}

export interface HandwritingRecognitionAlternative {
  text: string;
  confidence?: number;
}

export interface HandwritingRecognitionResult {
  text: string;
  confidence?: number;
  language?: string;
  alternatives?: HandwritingRecognitionAlternative[];
}

export interface HandwritingRecognitionAdapter {
  readonly providerName: string;
  isAvailable(): boolean;
  recognize(
    input: HandwritingRecognitionInput,
    signal?: AbortSignal,
  ): Promise<HandwritingRecognitionResult>;
}
