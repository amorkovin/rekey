# Rekey

Rekey is a macOS menu-bar app (no Dock icon) built with Electron. Each hotkey has its own prompt: pressing it cuts the selected text, sends it to OpenAI with that prompt, and pastes the rewritten text back in place. A separate hotkey opens a translation window.

## Features

### Replace selected text (prompt hotkeys)

Select text in any app and press a hotkey. The app cuts the selection, sends it to OpenAI with the prompt configured for that hotkey, and pastes the result in its place. While the request runs, the menu-bar icon changes to a clock.

Default hotkeys:

| Hotkey | Action |
|---|---|
| `Control+Shift+Option+U` | Translate to Ukrainian |
| `Control+Shift+Option+E` | Translate to English |

Hotkeys and prompts are configurable in **Translation settings**. A prompt uses `%text%` for the selected text.

If something goes wrong (missing permission, OpenAI error), a dialog explains it and the selected text stays in the document.

### Translation window

`Control+Shift+T` opens a window where you type text, pick a target language and translate.

| Shortcut | Action |
|---|---|
| `Cmd+Enter` | Translate |
| `Option+↑` / `Option+↓` | Previous / next language |
| `Cmd+Option+C` | Copy the translation |

Both the input and the translation can be read aloud (macOS speech). The hotkey, the language list and the prompt (`%text%`, `%lang%`) are configurable in **Translation Window** settings.

### Menu

| Item | Purpose |
|---|---|
| General Settings | OpenAI API key |
| Translation settings | Prompt hotkeys and prompts |
| Translation Window | Settings of the translation window |
| Exit | Quit the app |

## Install

1. Build the app (see [Build](#build)) or take an existing build from `dist/`.
2. Open `dist/Rekey-<version>-arm64.dmg` (Apple Silicon) or `dist/Rekey-<version>.dmg` (Intel) and drag **Rekey** to **Applications**.
3. Launch it. macOS asks for Accessibility access — click **Open System Settings** and turn on **Rekey** (see [macOS permissions](#macos-permissions)).
4. Menu-bar icon → **General Settings** → enter your OpenAI API key → **Save Key**.
5. Select some text in TextEdit and press `Control+Shift+Option+E`. On first use macOS asks whether Rekey may control **System Events** — allow it.

The build is not notarized. On another Mac, clear the quarantine flag after copying: `xattr -cr "/Applications/Rekey.app"`.

## macOS permissions

Replacing selected text works by emulating `Cmd+X` / `Cmd+V` (AppleScript via `osascript` → System Events). macOS allows that only for apps listed in **System Settings → Privacy & Security → Accessibility** (on macOS 27 the list is titled "Device Control and Data Access"). The translation window works without this permission.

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

Upgrading from GPT Translator: quit and delete `/Applications/GPT Translator.app`, remove **GPT Translator** from the Accessibility list, then install Rekey. Settings carry over.

## Development

Requirements: macOS, Node from `.nvmrc` (v23.7.0; Node 22 also works) via `nvm`.

```bash
nvm use
npm ci
npm start
```

The app appears in the menu bar. Stop it with `Ctrl+C` in the terminal. Grant Accessibility to `Electron.app` as described above.

Quit the installed Rekey before running from source, and vice versa: both register the same global hotkeys.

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
| `openAiApiKey` | OpenAI API key — currently stored as plain text (encryption is planned, see [BACKLOG.md](BACKLOG.md)) |
| `promptsSettings` | Prompt hotkeys: `[{ shortcut, prompt }]` |
| `preferencesTextareaTranslator` | Translation window: `{ shortcut, languages, prompt, selectedLanguage }` |

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Dialog "Rekey needs Accessibility access", `(1002)` | Permission missing or tied to an older build — see [After installing a new build](#after-installing-a-new-build). |
| `-1743` / not authorized to send Apple events | Allow Rekey → System Events in **Privacy & Security → Automation**. |
| `429 (insufficient_quota)` | The OpenAI account is out of credits. Top up the balance at platform.openai.com. |
| `401 (invalid_api_key)` | Wrong or revoked API key — enter a new one in General Settings. |
| Hotkey does nothing, no dialog | Nothing was selected, or another running instance (installed vs. `npm start`) owns the hotkey. |
| "Failed to register hotkey combination" | The shortcut is taken by another app or the other instance of Rekey. |
| "Malware Blocked" for `Electron.app` | Happened with Electron 31 on macOS 27; the project now uses Electron 45. Reinstall with `npm ci`. |
| Two faded files (`.background.tiff`, `.VolumeIcon.icns`) in the dmg window | Normal installer files, visible because Finder shows hidden files (`Cmd+Shift+.`). |

## Project structure

| File | Role |
|---|---|
| `main.mjs` | Entry point: menu-bar icon and menu, Accessibility prompt, hotkey registration |
| `shortcut-prompt.js` | Prompt hotkeys: cut selection → OpenAI → paste, error dialogs |
| `translate-textarea.js` + `translate-textarea.html` | Translation window and its hotkey, text-to-speech |
| `textarea-preference.html` | Translation window settings |
| `prompts-settings.js` + `.html` | Prompt hotkey settings |
| `settings.js` + `.html` | API key settings |
| `utils.js` | Keystroke emulation, clipboard, OpenAI requests, speech |
| `default-values.js` | Default hotkeys, prompts and languages |
| `build/entitlements.mac.plist` | Hardened-runtime entitlements |
| `scripts/` | Icon drawing scripts |

See also [CHANGELOG.md](CHANGELOG.md) and [BACKLOG.md](BACKLOG.md).
