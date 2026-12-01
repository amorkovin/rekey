# Changelog

Notable changes to Rekey (formerly GPT Translator). Newest first. The app version in `package.json` is still `1.0.0`, so entries are dated.

## 2026-12-01 — AI providers

### Added

- Rekey works with **Anthropic (Claude)**, **Google (Gemini)** and **DeepSeek** as well as OpenAI. Pick the provider in **Settings → General** (or in the welcome window); each provider keeps its own API key in the Keychain and its own model.
- The **Model** field is a text field: type any model id. It starts with a default per provider — `gpt-4o-mini` (unchanged), `claude-haiku-5-5`, `gemini-3.5-flash-lite`, `deepseek-flash` — suggests the models your key can use, and goes back to the default when cleared.
- Errors name the provider ("Add your Anthropic API key", "DeepSeek: out of credit", "Google is overloaded").

### Changed

- Existing settings keep working: the OpenAI key and the chosen OpenAI model are picked up as they are.

## 2026-12-01 — after 1.0.0

### Fixed

- The speak button in the "Show in window" result window was always disabled.

## 2026-12-01 — language switch keys

### Changed

- The translation window switches languages with `⌘←` / `⌘→` instead of `⌥↑` / `⌥↓`. Both keys can be changed (or cleared) in **Settings → Translator** → Previous language / Next language.

## 2026-12-01 — redesign

New look from the design mockups, plus the features they show.

### Added

- **Settings** is one window with three tabs — General, Actions, Translator — instead of three separate windows. Changes are saved as you make them; there is no Save button. Light and dark appearance.
- **Actions** (the old prompt hotkeys) have a name, an on/off switch and a result mode: replace the selection, copy the answer to the clipboard, or show it in a window. Shortcuts are recorded by pressing the keys; conflicts and shortcuts taken by other apps are reported next to the field. **Try on sample text…** runs a prompt from Settings.
- A **progress indicator** next to the cursor shows the running action; `Esc` cancels it. It also reports "Replaced", "Copied", "Select some text first" and errors with a button to fix them.
- **General** settings: model picker (list loaded from OpenAI), API key check ("Connected"), Open Rekey at login, Restore clipboard after replacing text, Play a sound when done, show/hide the indicator, Accessibility status.
- **Welcome window** on the first run: what Rekey does, the OpenAI key, Accessibility access.
- **Menu**: status line (ready with the model, paused, no API key), enabled actions with their shortcuts (click to run), Edit Actions…, Pause / Resume Rekey.
- **Translation window**: takes the selected text when opened with its shortcut and translates it right away, language buttons instead of a drop-down (switching re-translates), detected source language, speak/stop toggles, `Esc` closes.
- Default actions on a fresh install: Fix grammar, Simplify, Translate to English, Translate to Ukrainian.

### Changed

- The OpenAI API key is stored encrypted with the macOS Keychain (Electron `safeStorage`) instead of plain text, and is never sent to a window. After installing a new build macOS may ask once for Keychain access — click **Always Allow**.
- Existing prompt hotkeys are kept: they become actions named after their prompt ("Translate to Ukrainian") or "Action N".
- After replacing text the previous clipboard content (including images and rich text) is put back; turn this off in General.
- Bootstrap is no longer used.

### Fixed

- Reading text aloud passed it through the shell (`say "…"`), so `$(…)` or backticks in the text were executed. The text now goes to `say` through stdin.
- Opening a settings window from the menu created a new hidden window every time.
- `$&` / `$1` in the selected text were treated as replacement patterns when filling the prompt.

## 2026-12-01

The app is renamed to Rekey.

### Changed

- The app is renamed from GPT Translator to Rekey: the app bundle is `Rekey.app`, the bundle id is `com.andreymorkovin.rekey`, and the GitHub repo is `amorkovin/rekey`.
- Settings are kept in the same folder, so the API key and prompts carry over.
- After installing, delete the old `/Applications/GPT Translator.app`, remove its entry from Accessibility and add Rekey. macOS will ask again for permission to control System Events.

## 2026-11-30

Getting the app working again on macOS 27.

### Fixed

- Prompt hotkeys did nothing on Electron 45: the clipboard API became asynchronous, so `"[object Promise]"` was sent to OpenAI and restoring the clipboard failed with "conversion failure". All clipboard calls are now awaited.
- A hotkey without Accessibility access left the menu-bar icon stuck on the clock with no message. The app now asks for Accessibility on launch, shows a dialog with the reason and a button to the right settings pane, and always restores the icon.
- On an OpenAI error the cut text disappeared from the document (or the error text was pasted into it). The original text is now pasted back and the error is shown in a dialog.
- With nothing selected, the previous clipboard content was sent to OpenAI. Now nothing is sent and the clipboard is restored.
- Opening a window several times registered its IPC handlers again, so one click could send several OpenAI requests.
- Translation window defaults crashed instead of being created; prompt hotkeys were not registered on the very first launch; saving translation window settings reset the selected language.
- Errors now include OpenAI's code and message (e.g. `429 (insufficient_quota)`), and the API key is no longer written to the log on errors.

### Changed

- Electron 31.7.7 → 45.5.0 and electron-builder 25 → 26, after macOS XProtect blocked the Electron 31 binary as malware.
- Builds are signed ad hoc with hardened runtime; `Info.plist` gets `LSUIElement` and an Apple Events usage description. Previously the build had a broken signature.
- New sharp app icon (the old one was an upscaled ~12 px glyph) and new menu-bar icons as template images with Retina versions, so they adapt to light and dark menu bars. Both are drawn by scripts in `scripts/`.

### Docs

- Rewrote `README.md` (install, permissions, troubleshooting, build), added `CLAUDE.md` (notes for Claude Code), `BACKLOG.md` (deferred work) and this changelog.

## Earlier

See `git log` up to commit `7b34073` ("rename menu item … Translation Window"): the initial app, the move from robotjs to AppleScript keystroke emulation, text-to-speech in the translation window, and tuning of the keystroke delays.
