# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

**GPT Translator** — a small macOS menu-bar (tray) Electron app, a personal tool of the repo owner, that translates / rewrites text with the OpenAI Chat Completions API via global hotkeys. No Dock icon; everything is driven from the tray menu and global shortcuts. macOS-only in practice (AppleScript, `say`, `app.dock`).

Two features:

1. **In-place replace (hotkey → prompt).** User selects text in any app and presses a configured hotkey. The app emulates `Cmd+X` to grab the selection via the clipboard, substitutes it into the prompt's `%text%` placeholder, sends it to OpenAI, writes the answer to the clipboard, and emulates `Cmd+V` to paste it back over the original. The tray icon switches to a clock (`trayBusyTemplate.png`) while the request is in flight.
2. **Translation window.** A hotkey (default `Control+Shift+T`) opens a window with a textarea, language `<select>`, translate button (`Cmd+Enter`), copy (`Cmd+Alt+C`), language switching (`Alt+↑/↓`) and text-to-speech via macOS `say`.

**Status (2026-11-30):** both features work, in dev (`npm start`) and as the installed build (`/Applications/GPT Translator.app`, built with `npm run dist`). See "History" at the end for what was changed to get there.

**Decisions:** the app stays on Electron — a native Swift rewrite was considered and rejected; fix problems within Electron.

## Commands

```bash
nvm use          # Node v23.7.0 from .nvmrc (npm ci / dist also work on Node 22)
npm ci
npm start        # electron .  — runs from source
npm run dist     # electron-builder → dist/ (dmg + zip, x64 + arm64, ad-hoc signed)
```

There are **no tests, no linter, no TypeScript, no bundler**.

### Workflow

- Test changes with `npm start` first; run `npm run dist` only once the change works, or when testing something that only exists in the build (signing, icons, Info.plist, the installed app's own permissions). Quit the installed app before `npm start` (and vice versa) — both register the same global hotkeys.
- Claude cannot launch Electron from its shell (the process hangs without a window), so the user runs the app. Main-process logic can be checked under plain Node by mocking `electron` (and `child_process`, so no real keystrokes are sent) with a `module.register` resolve hook. The mock must mirror the real Electron signatures in `node_modules/electron/electron.d.ts` (e.g. async clipboard), or it hides bugs.

### macOS permissions

Keystroke emulation runs `osascript` → `System Events` as a child process. macOS attributes it to the app that spawned it, so that app needs **System Settings → Privacy & Security → Accessibility** (on macOS 27 the list is titled "Device Control and Data Access"). Symptom when missing: dialog "GPT Translator needs Accessibility access" with `osascript is not allowed to send keystrokes. (1002)`.

- **Dev (`npm start`)**: the app is `node_modules/electron/dist/Electron.app` — grant it, not the terminal. After `npm ci` / an Electron upgrade the binary changes and the entry must be re-added. Full steps in `README.md`.
- **Installed build**: the app is `GPT Translator.app`. Builds are ad-hoc signed, so macOS identifies the app by the **cdhash of that exact build** (`codesign -d -r- "/Applications/GPT Translator.app"` → `designated => cdhash H"…"`). After installing a new build, the old entry stays listed and switched on but no longer applies. **Fix: remove the entry with "−" and add `/Applications/GPT Translator.app` again with "+"** (toggling alone may not help), then restart the app. A stable signing identity (e.g. a self-signed code-signing certificate set as `mac.identity`) would make the grant survive rebuilds — proposed, not decided.
- The app also asks once for Automation → System Events (`NSAppleEventsUsageDescription` is set for this).

### Electron upgrade and XProtect

On 2026-11-30 (macOS 27), XProtect blocked the official Electron 31.7.7 binary ("Malware Blocked and Moved to Bin"; the download checksum matched the official release) and removed `Electron.app` from `node_modules`. Upgrading to Electron 45.x (electron-builder 26.x) fixed it. Electron ≥ 45 has no postinstall: the binary is downloaded on the first `npm start` (or `node node_modules/electron/install.js`). If `Electron.app` disappears again, check for the XProtect alert before reinstalling.

## Architecture

Plain ES modules (`"type": "module"`), all files at repo root. Electron 45.x. Main process code imports Electron directly; renderer HTML pages use `require('electron').ipcRenderer` (all windows are created with `nodeIntegration: true, contextIsolation: false` — no preload scripts).

| File | Role |
|---|---|
| `main.mjs` | Entry. Hides Dock, asks for Accessibility (`systemPreferences.isTrustedAccessibilityClient(true)`) if not trusted, creates `Tray` + context menu (General Settings / Translation settings / Translation Window / Exit), registers hotkeys, exports `resetShortcuts()` (unregister all + re-register). Handles `update-tray-icon` IPC (no sender uses it). |
| `shortcut-prompt.js` | Feature 1. Reads `promptsSettings` from store (seeds defaults if empty), registers one global shortcut per entry; handler = grab selection → `requestGPT` → paste, with error dialogs. |
| `translate-textarea.js` | Feature 2. Registers the translation-window hotkey, opens `translate-textarea.html`, and the settings window `textarea-preference.html`. Hosts IPC for translate / speak / stop / save language / load+save preferences. |
| `prompts-settings.js` + `.html` | "Translation settings" window: list of `{shortcut, prompt}` pairs. Saving calls `resetShortcuts()`. |
| `settings.js` + `.html` | "General Settings" window: OpenAI API key. |
| `utils.js` | `getHighlightedText` (save + clear clipboard → delay 800 ms → `Cmd+X` → delay 200 ms → read clipboard), `pasteFromClipboard`, `pressMacShortcut` (AppleScript `key code` with a physical keycode map so it works with any keyboard layout; rethrows osascript's stderr), `requestGPT` (axios → `gpt-4o-mini`, throws with OpenAI's error code/message) / `workWithGPT` (same, returns `'Translation error: …'` string), `speakText` / `stopSpeaking` / `getAvailableVoices` (macOS `say`). |
| `default-values.js` | Default prompt hotkeys (`Control+Shift+Alt+U` → Ukrainian, `Control+Shift+Alt+E` → English), translation-window defaults, UI strings. |
| `translater.js` | **Dead code** — older `translateText`/`spellCheck` (gpt-3.5-turbo, Russian prompts). Not imported anywhere. |
| `build/entitlements.mac.plist` | Hardened-runtime entitlements incl. `automation.apple-events` (needed for osascript) and `cs.disable-library-validation` (needed for ad-hoc signing). Tracked even though `build/` is in `.gitignore`. |
| `icon.icns`, `icon.png`, `icon_new.iconset/` | App icon (blue squircle, speech bubbles "A" / "Я"; electron-builder uses `icon.icns` for `mac.icon` / `dmg.icon`). Generated from `scripts/draw-icon.swift`: `swift scripts/draw-icon.swift /tmp/icon-1024.png`, then `sips -z` into `icon_new.iconset/` (16–512 @1x/@2x), `iconutil -c icns icon_new.iconset -o icon.icns`, and copy the 1024 PNG to `icon.png`. |
| `trayTemplate.png`, `trayBusyTemplate.png` (+ `@2x`) | Menu-bar icons: idle (two speech bubbles) / request in progress (clock). macOS template images — the `Template` suffix makes Electron mark them so macOS recolors them for light/dark menu bars; `@2x` is picked up automatically. Regenerate with `swift scripts/draw-tray-icons.swift .` from the repo root. |
| `BACKLOG.md` | Deferred work (see "Backlog"). |

### Persistent state (`electron-store`, `config.json` in userData)

Lives in `~/Library/Application Support/hotkey-translator-electron/config.json` — outside the app bundle, so it survives reinstalling new builds. The folder name comes from `name` in `package.json` (`productName` is only under `build`), so **the dev version (`npm start`) and the installed app share one settings file**.

- `openAiApiKey` — string (plain text; see `BACKLOG.md`).
- `promptsSettings` — `[{ shortcut, prompt }]`; prompt uses `%text%`.
- `preferencesTextareaTranslator` — `{ shortcut, languages[], prompt, selectedLanguage }`; prompt uses `%text%` and `%lang%`.

Each module creates its own `new Store()` instance (same file).

### IPC channels

`save-api-key` / `api-key-saved`, `request-api-key` / `send-api-key`, `request-prompts-settings` / `load-prompts-settings`, `save-prompts-settings`, `load-preferencesTextareaTranslator` / `-reply`, `save-preferencesTextareaTranslator` / `preferencesTextareaTranslator-saved`, `save-selected-language`, `translate-textArea` / `translate-textarea-reply`, `speak-text` / `speech-started` / `speech-finished`, `stop-speaking` / `speech-stopped`, `update-tray-icon`.

## Packaging notes

- `package.json → build.files` whitelists what goes into the app: root `*.js`, `*.html`, `*.png`, and only `electron-store`, `axios`, `bootstrap` from `node_modules`. **A new runtime dependency must be added to this list**, or the packaged app will fail to import it. (electron-store's / axios's own deps are collected by electron-builder.) `*.md` is excluded.
- HTML pages load Bootstrap via relative `node_modules/bootstrap/...` paths.
- Signing is ad-hoc (`mac.identity: "-"`) with `hardenedRuntime: true`; this needs `cs.disable-library-validation` in the entitlements or the app won't launch. Without `identity: "-"` electron-builder 26 skips signing entirely and leaves a broken signature (`codesign --verify --deep --strict` fails). No Developer ID / notarization, so a build copied to another Mac needs `xattr -cr "/Applications/GPT Translator.app"`. Ad-hoc signatures change on every build → Accessibility must be re-added after installing a new build (see "macOS permissions").
- `mac.extendInfo` sets `LSUIElement` (no Dock icon) and `NSAppleEventsUsageDescription` (required for the System Events automation prompt under hardened runtime).
- To check a build: `codesign --verify --deep --strict "dist/mac-arm64/GPT Translator.app"`, and `npx @electron/asar extract "dist/mac-arm64/GPT Translator.app/Contents/Resources/app.asar" <scratch-dir>` to inspect bundled sources (extract into a scratch dir, not the repo).
- The dmg window shows `.background.tiff` / `.VolumeIcon.icns` only when Finder shows hidden files — normal for dmg installers.
- `dist/` is build output and git-ignored.

## Known quirks and bugs (read before touching related code)

- **Keystroke timing is fragile.** The 800 ms delay before `Cmd+X` exists so the user has released the hotkey modifiers (otherwise the OS sees e.g. `Ctrl+Shift+Alt+Cmd+X`). Git history shows many back-and-forth attempts (Cmd+C vs Cmd+X, 300 ms vs 800 ms, `keystroke` vs `key code`, targeting frontmost process). Change only with a clear reason and manual testing in several apps.
- **Electron 45 clipboard is async**: `clipboard.readText()` / `writeText()` return Promises (no sync variants; `clear()` is still sync). Always `await` them — un-awaited calls sent `"[object Promise]"` to GPT and threw "Error processing argument at index 0, conversion failure". When upgrading Electron, check `node_modules/electron/electron.d.ts` for API signature changes.
- **Cmd+X is intentional**: the paste then replaces the cut region. `getHighlightedText` clears the clipboard before cutting so "nothing selected" is detectable, and restores the previous clipboard if nothing was cut or osascript failed. On a successful translation the clipboard ends up holding the translation (previous content is not restored).
- **Hotkey flow error handling** (`shortcut-prompt.js`): uses `requestGPT` (throws) rather than `workWithGPT` (returns an error string, used by the translation window). On an API error the cut text is pasted back. Errors are shown with `dialog.showMessageBox`; osascript `1002` → Accessibility hint + button to open that settings pane, `-1743` → Automation. The tray icon is restored in `finally`. Never `console.error` the raw axios error — it contains the `Authorization` header with the API key.
- OpenAI HTTP 429 with `insufficient_quota` means the OpenAI account is out of credits (happened once) — not a rate limit or an app bug.
- **Register `ipcMain.on(...)` handlers once, at module level** — never inside a window-creation function. They used to live inside `openTranslateWindow` etc., so every window open added another listener (N reopens → N OpenAI requests per click). Handlers use `event.reply` / `event.sender`, so they work for any window.
- Translation-window preferences are read through `getTextareaPreferences()` in `translate-textarea.js`, which seeds defaults into the store when nothing is configured. The settings form does not send `selectedLanguage`; the save handler merges it from the current value.
- Settings windows (`settings.js`, `textarea-preference`) hide on close via `preventDefault()` but a new `BrowserWindow` is created on every menu click, so hidden windows accumulate.
- Circular import: `prompts-settings.js` and `translate-textarea.js` import `resetShortcuts` from `main.mjs`, which imports them. Works because it is only called at runtime.
- `speakText` builds a shell string for `exec('say "..."')` with minimal escaping — `$(...)`/backticks in the text are not escaped. Prefer `execFile('say', [text])` if touching this.
- API key is stored in plain text in electron-store and shown in a plain `<input type="text">` — encryption is planned, see `BACKLOG.md`.
- `npm audit` reports ~30 vulnerabilities in dev/build dependencies (not reviewed). `electron-rebuild` in devDependencies is unused (no native modules).
- Main-process comments are partly Russian; user-facing strings are English.
- Function name typo `propmtsSettingWindow` is used across files — keep it consistent or rename everywhere.

## Backlog

Deferred work lives in `BACKLOG.md` at the repo root (not packaged into the app — `build.files` excludes `*.md`).

- When the user postpones something ("let's do it later"), add an item under **Open**: date added, problem, context, proposed approach, affected files.
- Check `BACKLOG.md` before starting related work; when an item is implemented, move it to **Done** with the date.
- Problems found in passing that the user hasn't decided on go in "Known quirks and bugs" above, not in the backlog.

## Conventions

- Commit messages: conventional-ish prefixes (`fix:`, `feat:`, `build:`, `docs:`, `chore:`), English.
- User-facing UI text, README, CLAUDE.md and BACKLOG.md are in English; code comments are a mix of Russian and English. The owner communicates in Russian.
- Keep it simple: vanilla JS + Bootstrap, no build step for the source.

## History

### 2026-11-30 — getting the app working again

Starting point: commit `704aaa0`, Electron 31, hotkeys unreliable. What changed:

1. **IPC / defaults bugs**: IPC handlers moved to module level (were duplicated on every window open); `getDefaultValues('preferencesTextareaTranslator')` crash fixed; prompt hotkeys now register on first launch; `selectedLanguage` no longer wiped on save.
2. **Electron 31.7.7 → 45.5.0, electron-builder 25 → 26** after XProtect blocked the Electron 31 binary.
3. **Build fixes**: ad-hoc signing (`identity: "-"`), `LSUIElement`, `NSAppleEventsUsageDescription`.
4. **New icons**: sharp app icon (old one was a ~12 px glyph upscaled) and template menu-bar icons, both drawn by Swift scripts in `scripts/`.
5. **Hotkey flow**: Accessibility prompt on launch; error dialogs with a button to the right settings pane; tray icon always restored; cut text pasted back on API errors; nothing sent when nothing is selected; OpenAI error codes shown (e.g. `insufficient_quota`); `await` for the async Electron 45 clipboard.
6. **Docs**: this file and `BACKLOG.md` (API key encryption deferred).

Final blocker was the stale Accessibility entry for an earlier ad-hoc build — fixed by removing and re-adding `GPT Translator.app`.
