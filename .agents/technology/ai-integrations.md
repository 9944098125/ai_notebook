# AI Integrations (OpenRouter & OpenAI)

1. **Provider separation**:
   - `OpenRouterService` (`OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`, `OPENROUTER_MODEL`) MUST handle all text chat, streaming SSE, structured JSON generation, and vision handwriting OCR (`VisionRecognitionAdapter`).
   - `OpenAiAudioService` (`OPENAI_API_KEY`, `OPENAI_STT_MODEL`, `OPENAI_TTS_MODEL`, `OPENAI_TTS_VOICE`) MUST handle STT and TTS exclusively.
2. **Privacy & limits**:
   - Respect `preferences.privacy.aiEnabled` (`403 AI_DISABLED`) before and after provider calls (blocking mid-flight persistence if disabled).
   - Enforce `AI_MAX_PROMPT_LENGTH`, `AI_MAX_CONTEXT_CHARS`, `MAX_STT_AUDIO_BYTES`, `MAX_RECORDING_DURATION_MS`, and `MAX_TTS_INPUT_CHARS`.
3. **Graceful degradation**: When `OPENROUTER_API_KEY` or `OPENAI_API_KEY` is missing/placeholder, `isAvailable()` returns `false` and requests fail cleanly with `503` without crashing the server.
