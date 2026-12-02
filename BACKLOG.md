# Backlog

Deferred work for Rekey. Each item says what the problem is, why it matters, and a proposed approach. Once an item ships, move it to "Done" with the date.

## Open

### Local model as an AI provider

- **Added:** 2026-12-02
- **Problem:** every action sends the selected text to a cloud provider (OpenAI, Anthropic, Gemini, DeepSeek). That needs an API key, costs money, needs the network, and the text leaves the Mac. A model running locally (Ollama, LM Studio, llama.cpp server, MLX) would work offline, for free and privately.
- **Context:** Ollama (`http://localhost:11434/v1`), LM Studio (`http://localhost:1234/v1`) and `llama-server` all expose an OpenAI-compatible `/chat/completions` and `/models`, so `chatCompletions()` in `providers.js` already speaks their protocol. What's missing: a configurable base URL, no key requirement (`requestAI` throws `NO_API_KEY` without a key; the tray, onboarding and Settings treat "no key" as "not ready"), and errors for "server not running" (`ECONNREFUSED`) and "model not pulled" (404). Local models are slower, especially on the first request while the model loads, so the indicator and timeouts must not give up early.
- **Proposed approach:**
  1. New provider `local` in `PROVIDERS`: name "Local (Ollama / LM Studio)", `baseUrl` setting with the Ollama default, optional key (some servers need one), no fixed default model — take the first one from `/models`.
  2. `providers.js`: request via `chatCompletions(baseUrl, …)`; model list from `GET {baseUrl}/models` (Ollama also has `/api/tags`); skip the key check for `local`; `toApiError` maps `ECONNREFUSED` → "Local model server isn't running at …" and 404 → "Model not found — pull it first".
  3. Settings → General: a "Server URL" field instead of the key field for `local`, a "Check" button that lists the models; tray status "Ready · <model> (local)".
  4. Later, optional: let Rekey start the server itself (`ollama serve`, or `ollama run <model>` to preload) when it isn't running, and stop it on quit only if Rekey started it. Needs the path to the binary (`/opt/homebrew/bin/ollama`, `/usr/local/bin/ollama`), since a packaged app doesn't get the shell `PATH`.
  5. `scripts/screenshots/stub.js`: the same entry; README: how to install Ollama and pull a model.
- **Files:** `default-values.js`, `providers.js`, `store.js` (base URL setting), `settings.js`, `ui/settings-renderer.js`, `ui/settings.html`, `tray.js`, `onboarding.js`, `shortcut-prompt.js` (error titles), `scripts/screenshots/stub.js`, `README.md`.

## Done

### Encrypt the OpenAI API key at rest

- **Added:** 2026-11-30 · **Done:** 2026-12-01
- The key is encrypted with Electron `safeStorage` (Keychain) in `apiKeys.app` / `apiKeys.dev`, the plain-text `openAiApiKey` is migrated and removed, and windows only get "set / last 4 characters". See `store.js`.
