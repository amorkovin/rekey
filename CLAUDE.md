# CLAUDE.md

Notes for Claude Code. What the app does, how to install, build, grant permissions and troubleshoot is in **README.md** — read it when you need that context. Changes go in **CHANGELOG.md**, deferred work in **BACKLOG.md**.

## Project in one paragraph

Rekey (formerly GPT Translator): a personal macOS menu-bar Electron app. **Actions** (name + shortcut + prompt + result mode) take the selected text (emulated `Cmd+X`/`Cmd+C` via `osascript` → System Events), send it to the AI provider chosen in Settings (OpenAI, Anthropic, Google Gemini or DeepSeek; any model id, with a default per provider) and replace the selection (`Cmd+V`), copy the answer or show it in a window; another shortcut opens a translation window. Main-process ES modules at repo root, windows in `ui/` (vanilla JS + plain CSS in `ui/ui.css`), no build step, no tests, no linter. The UI follows the design canvas at https://claude.ai/artifact/DtdP5qYu6YKGPfjCuPGVNV. The owner communicates in Russian.

## Decisions

- **Superseded by the native Swift app** (`../rekey-swift`, Rekey 2.0.0, 2026-12-02, same bundle id `com.andreymorkovin.rekey`). This Electron app (1.1.0) is the port baseline (`0355a8c`) and is no longer developed; new work goes to the Swift repo. (Earlier decision, now reversed: stay on Electron and reject a Swift rewrite.)
- Keep it simple: vanilla JS + plain CSS, no bundler or framework. (Bootstrap was dropped in the 2026-12-01 redesign.)

## Commands

```bash
nvm use        # Node v23.7.0 (.nvmrc); in Claude's shell nvm may not switch — Node 22 works too
npm ci
npm start      # run from source
npm run dist   # build dmg/zip into dist/ (ad-hoc signed)
```

## Workflow

- **Claude cannot launch Electron from its shell** (the process hangs without a window). The user runs the app and reports back.
- Test with `npm start` first; run `npm run dist` only when the change works or when testing build-only things (signing, icons, Info.plist, the installed app's permissions). Don't rebuild after every change.
- To check main-process logic without Electron: run the modules under Node with a `module.register` resolve hook that maps `electron` (and `child_process`, so no real keystrokes reach the user's apps) to mocks. **Mocks must mirror the real signatures in `node_modules/electron/electron.d.ts`** — a sync clipboard mock once hid a real bug.
- To inspect a build: `codesign --verify --deep --strict "dist/mac-arm64/Rekey.app"`; extract `app.asar` with `npx @electron/asar extract … <scratch dir>` — never `extract-file` in the repo (it writes into the cwd).
- After user-visible changes, add an entry to `CHANGELOG.md`. User-facing docs go in `README.md`; agent rules and gotchas go here.

## Code rules and gotchas

- **Electron 45 clipboard is async**: `clipboard.readText()` / `writeText()` / `read()` / `write()` return Promises; always `await`. `clear()` is sync. `snapshotClipboard()` / `restoreClipboard()` in `utils.js` save and restore all formats via `ClipboardItem`. When upgrading Electron, diff API signatures in `electron.d.ts`.
- **Register `ipcMain.on/handle(...)` once at module level**, never inside a window-creation function (that duplicated handlers → several OpenAI requests per click). Renderers use `ipcRenderer.invoke` for request/response.
- **Modules talk through `bus.js`** (`settings-changed`, `busy`, `open-settings`) so they don't import each other in cycles; `main.mjs` wires them up. Don't import `settings.js` / `tray.js` from the action flow.
- **Keystroke timing is fragile**: the 800 ms delay before `Cmd+X`/`Cmd+C` lets the user release the hotkey modifiers. History shows many failed variants (300 ms, `keystroke` instead of `key code`). An early `Cmd+C` attempt failed together with `keystroke`; with key codes it is now used for the copy/window result modes and the translation window. Change only with a clear reason and manual testing in several apps. Replace mode uses `Cmd+X` on purpose — the paste replaces the cut region.
- **Clipboard restore waits 600 ms after `Cmd+V`** (`RESTORE_CLIPBOARD_DELAY_MS` in `shortcut-prompt.js`): the target app reads the clipboard asynchronously; restoring earlier pastes the old content.
- **Providers** live in `providers.js` (HTTP calls, model lists, `shortErrorText`) and `PROVIDERS` in `default-values.js` (names, default models, fallback suggestions, key links). Everything that talks to a model calls `ask(prompt, {signal})`, which uses the provider/model from `getActiveModel()` and that provider's key. Errors are plain `Error`s with `code` (`NO_API_KEY`/`CANCELED`), `status`, `apiCode`, `provider`; Google's invalid key (400 `API_KEY_INVALID`) is normalized to `status 401`. DeepSeek requests send `thinking: {type: 'disabled'}` (its models think by default). Model ids change often — check the providers' docs before changing a default. Adding a provider: an entry in `PROVIDERS`, a request function and a model-list function in `providers.js`, and the same entry in `scripts/screenshots/stub.js`.
- **Action flow** (`shortcut-prompt.js`) uses `ask` (throws, see above); the translation window shows errors itself. One action at a time. `Esc` is registered as a global shortcut only while an action runs. On error or cancel after a cut, the cut text is pasted back; never paste error text into the user's document. Errors go to the indicator (button → Settings / detailed dialog); if the indicator is off, to `dialog.showMessageBox` (osascript `1002` → Accessibility, `-1743` → Automation).
- **The indicator window must never take focus** (`focusable: false`, `type: 'panel'`, `showInactive()`), otherwise the emulated `Cmd+V` lands in it. The page reports its size via `indicator-size`, then the window is placed by the cursor.
- **Global shortcuts** are (re)registered only in `shortcuts.js` (`registerShortcuts()` → list of failures). While the Settings recorder listens for keys, shortcuts are suspended (`settings:suspend-shortcuts` / `resume`) — otherwise the OS delivers them to Rekey instead of the window.
- **API keys**: one per provider, encrypted with `safeStorage` in `store.js`, slots `app` (packaged) / `dev` (`npm start`). The OpenAI key stays in `apiKeys` (older builds read it there), the others in `providerKeys.<id>`. Never send a key to a renderer (`getApiKeyHint(provider)` gives `hasKey` + last 4).
- **Models**: `general.models[provider]` holds what the user typed ('' / missing = `PROVIDERS[id].defaultModel`, so changing a default reaches everyone who didn't pick a model); `general.model` is kept in sync with the OpenAI model because older builds share the settings file. Use `modelFor()` / `getActiveModel()`, never `general.model`. Ad-hoc builds may trigger a Keychain access prompt after each new build.
- **Never log the raw axios error** — it contains the API key in its request headers. `providers.js` converts it to a plain `Error` (`toApiError`); log `error.message`.
- **Settings file is shared**: `~/Library/Application Support/hotkey-translator-electron/config.json` is used by both `npm start` and the installed app (folder name comes from `name` in `package.json`). Don't put test values there without telling the user. Keys and migrations are in `store.js` (old `promptsSettings` is copied into `actions` and kept; old `general.model` becomes `general.models.openai`).
- Windows use `nodeIntegration: true, contextIsolation: false` (renderers `require('electron')`); no preload scripts. Windows draw their own title bar (`titleBarStyle: 'hidden'`, `-webkit-app-region: drag`); keep `trafficLightPosition` in sync with the title bar height.
- The Settings, translation and result windows are single instances (focused, not recreated, on a second open).
- To preview a window in a browser, serve a copy of `ui/` with a stub `window.require = () => ({ipcRenderer})` that answers the `invoke` channels with sample data.
- `translater.js` is dead code; `electron-rebuild` devDependency is unused.
- `npm audit` reports ~30 vulnerabilities in dev/build deps (not reviewed).

## Packaging gotchas

- `build.files` in `package.json` whitelists packaged files: root `*.js`, `*.html`, `*.png`, `tray*Template*.png`, `ui/**/*`, and only `electron-store` and `axios` from `node_modules` (their deps are collected automatically). **A new runtime dependency or a new folder must be added there.** `*.md` is excluded.
- `mac.identity: "-"` is required: without it electron-builder 26 skips signing and leaves a broken signature. Ad-hoc + hardened runtime needs `cs.disable-library-validation` in `build/entitlements.mac.plist` (tracked despite `build/` in `.gitignore`).
- `mac.extendInfo` must keep `NSAppleEventsUsageDescription` (System Events prompt) and `LSUIElement`.
- Ad-hoc signatures change every build, so macOS ties Accessibility to the build's cdhash: after installing a new build the user must remove and re-add **Rekey** in Accessibility (README → "After installing a new build"). A stable self-signed signing identity would fix this — proposed, not decided.
- Electron 31 was blocked by macOS XProtect on macOS 27; Electron 45 is fine. Electron ≥ 45 downloads its binary on first `npm start` (or `node node_modules/electron/install.js`).
- The app was renamed from GPT Translator to Rekey on 2026-12-01 (`productName`, `appId` `com.andreymorkovin.rekey`, repo `amorkovin/rekey`). `name` in `package.json` stays `hotkey-translator-electron` on purpose so the settings folder doesn't move — never add a top-level `productName` (Electron would use it for the userData path).

## Releases and screenshots

- Builds are published as GitHub Releases (`amorkovin/rekey`, README links `releases/latest`). Tag `v<version>` = `version` in `package.json` (bump it for every new release). Upload only `Rekey-<v>-arm64.dmg`, `Rekey-<v>.dmg` (Intel), `Rekey-<v>-arm64-mac.zip`, `Rekey-<v>-mac.zip` from `dist/` (`gh release create v<v> --target master …`); blockmaps and `latest-mac.yml` are for auto-update, which Rekey doesn't have. Build from a committed tree so the tag matches the binaries. Creating a release is outward-facing — only when the user asks.
- Release notes start with a Download table with direct links to each file (`releases/download/v<v>/<file>`), not just file names: the asset list is at the bottom of the page, and the owner wants the download right at the top. Copy the layout from the v1.0.0 release notes.
- The repo is public (since 2026-12-01): anything pushed to `master`, tags and release notes are visible to everyone.
- README screenshots in `docs/screenshots/` are rendered by `scripts/screenshots/render.sh` (headless Chrome + `stub.js` with sample data, light and dark). Re-run it after visible UI changes; `hero.html` is a mock document window around the real `indicator.html`.

## Backlog

`BACKLOG.md` holds deferred work (not packaged).

- When the user postpones something, add an item under **Open**: date, problem, context, proposed approach, affected files.
- Check it before starting related work; move finished items to **Done** with the date.
- Problems noticed in passing that the user hasn't decided on go under "Code rules and gotchas" above, not in the backlog.

## Conventions

- Commit messages: `fix:`, `feat:`, `build:`, `docs:`, `chore:` prefixes, English; split work into logical commits.
- README, CLAUDE.md, CHANGELOG.md, BACKLOG.md and UI text are in English; code comments mix Russian and English.
- Work is committed on `master`; remote `origin` = github.com/amorkovin/rekey (public since 2026-12-01). Push only `master` (`git push origin master`), not `--all`/`--mirror` — temporary local branches (e.g. Claude worktrees `claude/*`) shouldn't end up on GitHub. History was rewritten on 2026-11-30 to remove old work emails from author metadata. Commit identity is set in the repo config: `Andrey Morkovin <amorkovin@gmail.com>`.
- Push over HTTPS via the GitHub CLI: `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin master`.
