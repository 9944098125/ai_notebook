# Privacy and Secrets

1. **Environment files**:
   - `apps/frontend/.env` MUST contain ONLY browser-safe `NEXT_PUBLIC_*` variables (`env.ts`).
   - `apps/backend/.env` holds server secrets validated by `env.schema.ts`.
   - Agents MUST NOT commit `.env` or `inputs.txt`, modify `inputs.txt`, or print secret values in logs, error responses, tests, or chat replies.
2. **AI Privacy Setting (`preferences.privacy.aiEnabled`)**:
   - Stored in `User.preferences.privacy.aiEnabled` (`PrivacyPreferencesSubdoc` in `user.schema.ts`).
   - When `false`, the backend MUST block Global Assistant, Notebook Assistant, streaming, action-plan approval, STT, and TTS with HTTP `403` and `ApiErrorCode.AI_DISABLED`, making **zero** OpenRouter/OpenAI calls and **zero** database writes (including re-checking before persistence if disabled mid-flight).
3. **Sensitive Data in Logs**:
   - Never log passwords, JWTs, CSRF tokens, cookies, MongoDB URIs, API keys, raw audio buffers, or private user note/transcription text.
