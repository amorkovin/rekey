# Backlog

Deferred work for Rekey. Each item says what the problem is, why it matters, and a proposed approach. Once an item ships, move it to "Done" with the date.

## Open

_Nothing yet._

## Done

### Encrypt the OpenAI API key at rest

- **Added:** 2026-11-30 · **Done:** 2026-12-01
- The key is encrypted with Electron `safeStorage` (Keychain) in `apiKeys.app` / `apiKeys.dev`, the plain-text `openAiApiKey` is migrated and removed, and windows only get "set / last 4 characters". See `store.js`.
