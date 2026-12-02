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

### Stream the answer into the result and translation windows

- **Added:** 2026-12-02
- **Problem:** `ask()` waits for the whole answer, so the result window and the translation window stay empty for several seconds and then show everything at once. Competitors with a result window (Raycast AI, Kerlig, BoltAI) print the text as it is generated, which feels much faster even when the total time is the same.
- **Context:** all four providers support server-sent events: OpenAI and DeepSeek `stream: true` on `/chat/completions`, Anthropic `stream: true` on `/messages`, Gemini `:streamGenerateContent?alt=sse`. Requests go through axios in `providers.js` (`responseType: 'stream'` works in Node). Streaming only helps where the user reads the text: **Show in window** and the translation window. **Replace selection** and **Copy to clipboard** need the full text anyway, so they keep the non-streaming call. Cancel (`Esc`, closing the window) must abort the stream via the existing `AbortSignal`.
- **Proposed approach:**
  1. `providers.js`: `askStream(prompt, {signal, onDelta})` next to `ask()`, one SSE parser per provider format, resolves with the full text; errors normalized by `toApiError` like today (an error can also arrive mid-stream as an SSE event).
  2. `result-window.js`: open the window right away with a "thinking" state, then send `result:delta` chunks over IPC; `ui/result.html` appends them and enables Copy / Speak when done.
  3. `translate-textarea.js` / `ui/translate.html`: the same for the translation, so a new translation replaces the old one as it streams in.
  4. `shortcut-prompt.js`: window mode uses `askStream`; the indicator closes as soon as the window opens.
- **Files:** `providers.js`, `shortcut-prompt.js`, `result-window.js`, `ui/result.html`, `translate-textarea.js`, `ui/translate.html`, `scripts/screenshots/stub.js`.

### Action picker on one shortcut

- **Added:** 2026-12-02
- **Problem:** every action needs its own global shortcut. With 8–10 actions they are hard to remember and run out of free key combinations. PopClip shows a popup over the selection, Raycast and Kerlig open a searchable list on one shortcut. In Rekey the only alternative is the menu-bar menu (two or three clicks).
- **Context:** the picker must not break the action flow: the selection has to be taken **before** the picker gets focus (or the picker must give focus back to the original app before `Cmd+V`), otherwise the cut/paste lands in the picker. The indicator window already shows how to place a window by the cursor.
- **Proposed approach:**
  1. A new "Action picker" shortcut in Settings → General (or Actions), off by default.
  2. On the shortcut: remember the frontmost app, open a small window by the cursor with the enabled actions (name + shortcut), arrow keys / type-to-filter / `1`–`9` / `Enter`, `Esc` closes.
  3. On choice: hide the picker, re-activate the remembered app (`osascript` `tell application id … to activate`), wait briefly, then run the normal action flow in `shortcut-prompt.js` (it takes the selection itself). Actions without a shortcut become possible — the field can be empty.
  4. Optional: list order by recent use.
- **Files:** new `picker.js` + `ui/picker.html`, `shortcuts.js`, `shortcut-prompt.js` (export a "run action by id" entry point if needed), `store.js` (picker shortcut), `ui/settings.html`, `ui/settings-renderer.js`, `default-values.js`, `README.md`.

### Read the selection through the Accessibility API

- **Added:** 2026-12-02
- **Problem:** the selection is taken by emulating `Cmd+X` / `Cmd+C` after an 800 ms delay (`getHighlightedText` in `utils.js`). That delay is added to every action, the clipboard is touched even when the result only goes to a window, and some apps react oddly to emulated keystrokes. PopClip and Kerlig read the selected text directly through the Accessibility API, which is instant and leaves the clipboard alone.
- **Context:** `AXFocusedUIElement` → `AXSelectedText` (and `AXSelectedTextRange` for writing back) works in most native Cocoa apps and in Chromium/Electron apps with accessibility enabled, but not everywhere (some web views, Java apps, terminals, games). Rekey already has Accessibility permission. Electron has no API for this, so it needs a native helper: a small Swift command-line tool bundled with the app (built by a script like the icon scripts, no Xcode project), or JXA via `osascript -l JavaScript` with `ObjC.import('ApplicationServices')` — slower but no extra binary. See the "Keystroke timing is fragile" note in CLAUDE.md before touching the flow.
- **Proposed approach:**
  1. Copy / window modes and the translation window: try AX first; if it returns nothing or fails, fall back to the current `Cmd+C` path. No 800 ms delay is needed for AX, since it doesn't depend on released modifiers.
  2. Replace mode: keep `Cmd+X` / `Cmd+V` at first (writing back via `AXSelectedText` is less reliable and breaks undo in some apps); revisit after AX reading has proven itself.
  3. Measure in several apps (Mail, Notes, Slack, Safari, Chrome, VS Code, Telegram) and keep a list of apps where AX fails.
  4. If a Swift helper: add it to `build.files`, sign it together with the app (hardened runtime), and check that macOS attributes the Accessibility access to Rekey, not to the helper.
- **Files:** `utils.js`, `shortcut-prompt.js`, `translate-textarea.js`, new `scripts/…` helper source and build step, `package.json` (`build.files`), `CLAUDE.md` (gotchas).

### Developer ID signing, notarization and auto-update

- **Added:** 2026-12-02
- **Problem:** builds are signed ad hoc and not notarized. Users have to run `xattr -cr` or go through "Open Anyway" on first launch, and after every update they must remove and re-add Rekey in Accessibility and confirm a Keychain prompt, because the ad-hoc signature (cdhash) changes with each build. There is no auto-update, so users don't learn about new versions. For anyone except the owner this is the biggest barrier compared to commercial apps.
- **Context:** needs an Apple Developer Program membership ($99/year) for a "Developer ID Application" certificate. With a stable Team ID, macOS keeps the Accessibility grant and the Keychain item's access across updates. electron-builder 26 notarizes via `mac.notarize` with an App Store Connect API key or Apple ID + app-specific password (secrets must stay out of the public repo — use env vars). electron-updater can update from GitHub Releases (`publish: github`), which is where releases already go; it needs `latest-mac.yml` and the `.zip` + blockmaps uploaded (today they are deliberately skipped), and auto-update on macOS requires a signed app. A cheaper partial step — a stable self-signed identity — is already noted in CLAUDE.md: it fixes the Accessibility re-grant but not the Gatekeeper warning.
- **Proposed approach:**
  1. Decide on the Developer Program membership (cost) — owner's decision.
  2. `package.json`: `mac.identity` → the Developer ID certificate, `mac.notarize`, drop `cs.disable-library-validation` from the entitlements if no longer needed.
  3. Add `electron-updater` (runtime dependency → `build.files`), check for updates on start and from the menu ("Check for Updates…"), install on quit.
  4. Release process: upload `latest-mac.yml` and blockmaps too; update the Releases section of CLAUDE.md and the README install/upgrade steps (no more `xattr`, no more Accessibility re-grant).
- **Files:** `package.json`, `build/entitlements.mac.plist`, `main.mjs`, `tray.js`, new `updater.js`, `README.md`, `CLAUDE.md`.

## Done

### Encrypt the OpenAI API key at rest

- **Added:** 2026-11-30 · **Done:** 2026-12-01
- The key is encrypted with Electron `safeStorage` (Keychain) in `apiKeys.app` / `apiKeys.dev`, the plain-text `openAiApiKey` is migrated and removed, and windows only get "set / last 4 characters". See `store.js`.
