# CLAUDE.md

Notes for Claude Code. What the app does, how to install, build, grant permissions and troubleshoot is in **README.md** — read it when you need that context. Changes go in **CHANGELOG.md**, deferred work in **BACKLOG.md**.

## Project in one paragraph

Rekey (formerly GPT Translator): a personal macOS menu-bar Electron app. Prompt hotkeys cut the selected text (emulated `Cmd+X` via `osascript` → System Events), send it to OpenAI (`gpt-4o-mini`) and paste the answer back (`Cmd+V`); a second hotkey opens a translation window. Plain ES modules at repo root, vanilla JS + Bootstrap, no build step, no tests, no linter. The owner communicates in Russian.

## Decisions

- Stay on Electron (currently 45.x). A native Swift rewrite was considered and rejected — fix problems within Electron.
- Keep it simple: vanilla JS + Bootstrap, no bundler or framework.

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

- **Electron 45 clipboard is async**: `clipboard.readText()` / `writeText()` return Promises; always `await`. `clear()` is sync. When upgrading Electron, diff API signatures in `electron.d.ts`.
- **Register `ipcMain.on(...)` once at module level**, never inside a window-creation function (that duplicated handlers → several OpenAI requests per click). Handlers reply via `event.reply` / `event.sender`.
- **Keystroke timing is fragile**: the 800 ms delay before `Cmd+X` lets the user release the hotkey modifiers. History shows many failed variants (Cmd+C, 300 ms, `keystroke` instead of `key code`). Change only with a clear reason and manual testing in several apps. `Cmd+X` is intentional — the paste replaces the cut region.
- **Hotkey flow** (`shortcut-prompt.js`) uses `requestGPT` (throws); the translation window uses `workWithGPT` (returns `'Translation error: …'`). In the hotkey flow: errors → `dialog.showMessageBox` (osascript `1002` → Accessibility, `-1743` → Automation, with a button to the settings pane); tray icon restored in `finally`; on API error the cut text is pasted back; never paste error text into the user's document.
- **Never log the raw axios error** — it contains the `Authorization` header with the API key. Log `error.message`.
- **Settings file is shared**: `~/Library/Application Support/hotkey-translator-electron/config.json` is used by both `npm start` and the installed app (folder name comes from `name` in `package.json`). Don't put test values there without telling the user.
- Windows use `nodeIntegration: true, contextIsolation: false` (renderers `require('electron')`); no preload scripts.
- Circular import: `prompts-settings.js` / `translate-textarea.js` import `resetShortcuts` from `main.mjs`, which imports them — works because it's only called at runtime.
- `translater.js` is dead code; `update-tray-icon` IPC has no sender; `electron-rebuild` devDependency is unused.
- `speakText` uses `exec('say "…"')` with weak escaping (`$(...)`, backticks) — prefer `execFile('say', [text])` when touching it.
- Settings windows create a new `BrowserWindow` on every menu click and only hide on close, so hidden windows accumulate.
- Function name typo `propmtsSettingWindow` is used across files — rename everywhere or nowhere.
- `npm audit` reports ~30 vulnerabilities in dev/build deps (not reviewed).

## Packaging gotchas

- `build.files` in `package.json` whitelists packaged files: root `*.js`, `*.html`, `*.png`, `tray*Template*.png`, and only `electron-store`, `axios`, `bootstrap` from `node_modules` (their deps are collected automatically). **A new runtime dependency must be added there.** `*.md` is excluded.
- `mac.identity: "-"` is required: without it electron-builder 26 skips signing and leaves a broken signature. Ad-hoc + hardened runtime needs `cs.disable-library-validation` in `build/entitlements.mac.plist` (tracked despite `build/` in `.gitignore`).
- `mac.extendInfo` must keep `NSAppleEventsUsageDescription` (System Events prompt) and `LSUIElement`.
- Ad-hoc signatures change every build, so macOS ties Accessibility to the build's cdhash: after installing a new build the user must remove and re-add **Rekey** in Accessibility (README → "After installing a new build"). A stable self-signed signing identity would fix this — proposed, not decided.
- Electron 31 was blocked by macOS XProtect on macOS 27; Electron 45 is fine. Electron ≥ 45 downloads its binary on first `npm start` (or `node node_modules/electron/install.js`).
- The app was renamed from GPT Translator to Rekey on 2026-12-01 (`productName`, `appId` `com.andreymorkovin.rekey`, repo `amorkovin/rekey`). `name` in `package.json` stays `hotkey-translator-electron` on purpose so the settings folder doesn't move — never add a top-level `productName` (Electron would use it for the userData path).

## Backlog

`BACKLOG.md` holds deferred work (not packaged).

- When the user postpones something, add an item under **Open**: date, problem, context, proposed approach, affected files.
- Check it before starting related work; move finished items to **Done** with the date.
- Problems noticed in passing that the user hasn't decided on go under "Code rules and gotchas" above, not in the backlog.

## Conventions

- Commit messages: `fix:`, `feat:`, `build:`, `docs:`, `chore:` prefixes, English; split work into logical commits.
- README, CLAUDE.md, CHANGELOG.md, BACKLOG.md and UI text are in English; code comments mix Russian and English.
- Work is committed on `master`; remote `origin` = github.com/amorkovin/rekey (private for now, planned to go public). Push only `master` (`git push origin master`), not `--all`/`--mirror` — temporary local branches (e.g. Claude worktrees `claude/*`) shouldn't end up on GitHub. History was rewritten on 2026-11-30 to remove old work emails from author metadata. Commit identity is set in the repo config: `Andrey Morkovin <amorkovin@gmail.com>`.
- Push over HTTPS via the GitHub CLI: `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin master`.
