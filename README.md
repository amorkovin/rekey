# Rekey

Rekey is a macOS menu-bar app (no Dock icon) built with Electron. Each **action** has a name, a shortcut and a prompt: select text in any app, press the shortcut, and Rekey sends the text to OpenAI with that prompt and puts the answer back. A separate shortcut opens a translation window.

## Features

### Actions

Select text in any app and press an action's shortcut. A small indicator next to the mouse cursor shows the action while it runs; press `Esc` to cancel. What happens to the answer depends on the action's **Result** setting:

| Result | What happens |
|---|---|
| Replace selection | The selection is cut and the answer is pasted in its place (`⌘Z` undoes it) |
| Copy to clipboard | The selection stays; the answer goes to the clipboard |
| Show in window | The selection stays; the answer opens in a small window with Copy and Speak buttons |

Default actions on a fresh install:

| Shortcut | Action |
|---|---|
| `⌃⌥⇧G` | Fix grammar |
| `⌃⌥⇧S` | Simplify |
| `⌃⌥⇧E` | Translate to English |
| `⌃⌥⇧U` | Translate to Ukrainian |

Actions are edited in **Settings → Actions**: name, shortcut (click the field and press the keys), result mode, on/off switch and prompt. A prompt uses `%text%` for the selected text. **Try on sample text…** runs the prompt without leaving Settings.

If something goes wrong, the indicator shows a short reason with a button (**Settings**, **Fix** or **Details**) and the document is left as it was. With the indicator turned off, a dialog explains the error instead.

### Translation window

`⌃⇧T` opens the translation window. Text selected in the frontmost app is copied into it and translated right away; you can also type or paste text.

| Shortcut | Action |
|---|---|
| `⌘↩` | Translate |
| `⌥↑` / `⌥↓` | Previous / next language (translates again) |
| `⌘⌥C` | Copy the translation |
| `Esc` | Close |

The source language is detected automatically. Both the text and the translation can be read aloud (macOS speech). The shortcut, languages (drag to reorder) and prompt (`%text%`, `%lang%`) are in **Settings → Translator**.

### Menu

The menu-bar menu shows the status (ready with the current model, paused or no API key), the enabled actions with their shortcuts (click one to run it on the current selection), **Edit Actions…**, **Translation Window**, **Settings…**, **Pause Rekey** (turns every shortcut off until **Resume Rekey**) and **Quit Rekey**.

### Settings

One window with three tabs. Changes are saved as you make them — there is no Save button.

- **General** — OpenAI API key (checked with OpenAI, stored encrypted in the Keychain), model, Open Rekey at login, Show progress next to the cursor, Restore clipboard after replacing text, Play a sound when done, Accessibility status.
- **Actions** — the list of actions and their settings.
- **Translator** — translation window shortcut, languages and prompt.

## Install

1. Build the app (see [Build](#build)) or take an existing build from `dist/`.
2. Open `dist/Rekey-<version>-arm64.dmg` (Apple Silicon) or `dist/Rekey-<version>.dmg` (Intel) and drag **Rekey** to **Applications**.
3. Launch it. On the first run a welcome window walks through the setup: paste your OpenAI API key, then allow Accessibility (see [macOS permissions](#macos-permissions)).
4. Select some text in TextEdit and press `⌃⌥⇧G`. On first use macOS asks whether Rekey may control **System Events** — allow it.

The build is not notarized. On another Mac, clear the quarantine flag after copying: `xattr -cr "/Applications/Rekey.app"`.

## macOS permissions

Actions work by emulating `Cmd+X` / `Cmd+C` / `Cmd+V` (AppleScript via `osascript` → System Events). macOS allows that only for apps listed in **System Settings → Privacy & Security → Accessibility** (on macOS 27 the list is titled "Device Control and Data Access"). **Settings → General** shows whether access is granted. The translation window works without this permission (it just opens empty instead of taking the selection).

Which app needs the permission:

| How you run it | App to allow |
|---|---|
| Installed build | `/Applications/Rekey.app` |
| From source (`npm start`) | `<project>/node_modules/electron/dist/Electron.app` — not Terminal |

### After installing a new build

Builds are signed ad hoc, so macOS ties the permission to one specific build. After installing a new build, the old **Rekey** entry stays in the list and looks enabled, but no longer applies. Hotkeys then fail with:

```
osascript is not allowed to send keystrokes. (1002)
```

**Fix:** quit the app, select **Rekey** in the Accessibility list, remove it with **−**, add `/Applications/Rekey.app` again with **+**, make sure it is on, and start the app again. Toggling the switch alone may not be enough.

The same applies to `Electron.app` after `npm ci` or an Electron upgrade: remove it and add it again from `node_modules/electron/dist`.

### Keychain prompt after a new build

The API key is encrypted with a secret that Electron keeps in the login Keychain (an item whose name ends in **Safe Storage**). Because each ad-hoc build has a new signature, the first request after installing a new build may make macOS ask whether Rekey may use that Keychain item. Enter your login password and click **Always Allow**. If you click **Deny**, Rekey behaves as if no key is set.

Upgrading from GPT Translator: quit and delete `/Applications/GPT Translator.app`, remove **GPT Translator** from the Accessibility list, then install Rekey. Settings carry over.

## Development

Requirements: macOS, Node from `.nvmrc` (v23.7.0; Node 22 also works) via `nvm`.

```bash
nvm use
npm ci
npm start
```

The app appears in the menu bar. Stop it with `Ctrl+C` in the terminal. Grant Accessibility to `Electron.app` as described above.

Quit the installed Rekey before running from source, and vice versa: both register the same global shortcuts.

There are no automated tests or linters; check changes by running the app.

### Build

```bash
npm run dist
```

Produces in `dist/`: `.dmg` and `.zip` for Apple Silicon (`arm64`) and Intel, plus unpacked apps in `dist/mac-arm64/` and `dist/mac/`.

Signing is ad hoc (`"identity": "-"` in `package.json`) with hardened runtime and the entitlements in `build/entitlements.mac.plist`. There is no Developer ID signing or notarization. To verify a build:

```bash
codesign --verify --deep --strict "dist/mac-arm64/Rekey.app"
```

Electron 45+ downloads its binary on the first `npm start` rather than during `npm install`.

### Icons

The app icon and the menu-bar icons are drawn by Swift scripts:

```bash
swift scripts/draw-tray-icons.swift .              # trayTemplate*.png, trayBusyTemplate*.png
swift scripts/draw-icon.swift /tmp/icon-1024.png   # app icon source
```

For the app icon, resize the 1024 px PNG into `icon_new.iconset/` (16–512 px at @1x and @2x, e.g. with `sips -z`), then run `iconutil -c icns icon_new.iconset -o icon.icns` and copy the 1024 px PNG to `icon.png`. Menu-bar icons are macOS template images (black on transparent), so macOS recolors them for light and dark menu bars.

## Settings and data

Settings are stored in:

```
~/Library/Application Support/hotkey-translator-electron/config.json
```

The file is outside the app, so it survives reinstalling, and it is shared by the installed app and `npm start`. Delete the folder (with the app closed) to reset everything to defaults.

| Key | Content |
|---|---|
| `apiKeys` | OpenAI API key encrypted with Electron `safeStorage` (Keychain): `app` written by the installed build, `dev` by `npm start` |
| `actions` | Actions: `[{ id, name, shortcut, prompt, mode, enabled }]`, `mode` is `replace`, `copy` or `window` |
| `general` | `{ model, showIndicator, restoreClipboard, playSound }` |
| `preferencesTextareaTranslator` | Translation window: `{ shortcut, languages, prompt, selectedLanguage }` |
| `paused` | `true` while Rekey is paused from the menu |
| `onboardingDone` | The welcome window was finished |
| `promptsSettings` | Hotkeys from older builds (`[{ shortcut, prompt }]`), copied into `actions` on first launch and no longer used |

"Open Rekey at login" is a macOS login item, not a key in this file.

Older builds kept the key as plain text in `openAiApiKey`; it is encrypted and removed on first launch. When one app (installed or `npm start`) has no copy of its own, it tries to read the other's; if macOS doesn't let it, enter the key again in **Settings → General**. Entering a new key replaces both copies.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| "Needs Accessibility access" / dialog with `(1002)` | Permission missing or tied to an older build — see [After installing a new build](#after-installing-a-new-build). |
| `-1743` / not authorized to send Apple events | Allow Rekey → System Events in **Privacy & Security → Automation**. |
| `429 (insufficient_quota)` | The OpenAI account is out of credits. Top up the balance at platform.openai.com. |
| "API key rejected", `401 (invalid_api_key)` | Wrong or revoked API key — enter a new one in **Settings → General**. |
| "Add an OpenAI API key" right after installing a new build | Keychain access was denied — see [Keychain prompt after a new build](#keychain-prompt-after-a-new-build), then enter the key again. |
| "Select some text first" | Nothing was selected, or the app didn't put the selection on the clipboard. |
| Shortcut does nothing, no indicator | Rekey is paused, the action is turned off, or another running instance (installed vs. `npm start`) owns the shortcut. |
| "couldn’t be registered" under a shortcut | The shortcut is taken by another app or the other instance of Rekey — pick a different one. |
| "Malware Blocked" for `Electron.app` | Happened with Electron 31 on macOS 27; the project now uses Electron 45. Reinstall with `npm ci`. |
| Two faded files (`.background.tiff`, `.VolumeIcon.icns`) in the dmg window | Normal installer files, visible because Finder shows hidden files (`Cmd+Shift+.`). |

## Project structure

Main process (repo root):

| File | Role |
|---|---|
| `main.mjs` | Entry point: startup, Accessibility prompt, wiring between modules |
| `tray.js` | Menu-bar icon and menu, pause |
| `shortcuts.js` | Registers the global shortcuts |
| `shortcut-prompt.js` | Running an action: selection → OpenAI → replace / copy / window, cancel, errors |
| `indicator.js` | Progress indicator next to the cursor |
| `result-window.js` | "Show in window" result window |
| `translate-textarea.js` | Translation window and its IPC |
| `settings.js` | Settings window and its IPC |
| `onboarding.js` | First-run window |
| `speech.js` | Text-to-speech IPC (`say`) |
| `store.js` | Settings storage, migrations, encrypted API key |
| `bus.js` | Events between main-process modules |
| `utils.js` | Keystroke emulation, clipboard, OpenAI requests, speech, sound |
| `default-values.js` | Default actions, languages, prompts and models |

Windows (`ui/`): `settings.html` + `settings-renderer.js`, `translate.html`, `result.html`, `onboarding.html`, `indicator.html`; shared `ui.css` (light and dark), `shared.js` (key caps, DOM helpers), `speak.js` (speak buttons).

Other: `build/entitlements.mac.plist` (hardened-runtime entitlements), `scripts/` (icon drawing).

See also [CHANGELOG.md](CHANGELOG.md) and [BACKLOG.md](BACKLOG.md).
