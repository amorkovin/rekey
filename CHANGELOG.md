# Changelog

Notable changes to Rekey (formerly GPT Translator). Newest first. The app version in `package.json` is still `1.0.0`, so entries are dated.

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
