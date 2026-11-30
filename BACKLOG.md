# Backlog

Deferred work for GPT Translator. Each item says what the problem is, why it matters, and a proposed approach. Once an item ships, move it to "Done" with the date.

## Open

### Encrypt the OpenAI API key at rest

- **Added:** 2026-11-30
- **Problem:** The API key is stored in plain text in `~/Library/Application Support/hotkey-translator-electron/config.json` (electron-store, key `openAiApiKey`). Any process running as the user can read it. The General Settings window also shows it in a plain `<input type="text">`.
- **Context:** The settings file lives outside the app bundle, so it survives reinstalling new builds, and it is shared by the dev version (`npm start`) and the installed app — the folder name comes from `name` in `package.json`, not from `productName`.
- **Proposed approach:**
  - Use Electron `safeStorage` (backed by the macOS Keychain): store `safeStorage.encryptString(key).toString('base64')` in electron-store, decrypt with `safeStorage.decryptString(...)` when calling OpenAI. Check `safeStorage.isEncryptionAvailable()` after `app` is ready.
  - Migrate on launch: if a plain-text `openAiApiKey` exists, encrypt it, save it under a new key, and delete the plain one.
  - Change the settings input to `type="password"` and avoid sending the full key to the renderer (e.g. show only that a key is set / last 4 characters).
  - Note: ad-hoc signed builds change identity on every build, so the Keychain may ask for access again after reinstalling a new build. Test the dev and installed versions separately, since both share one settings file.
- **Files:** `settings.js`, `settings.html`, `shortcut-prompt.js`, `translate-textarea.js` (all read `openAiApiKey`).

## Done

_Nothing yet._
