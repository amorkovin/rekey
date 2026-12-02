# Rekey

**AI text actions on a hotkey, in any Mac app.** Select text, press a shortcut — Rekey fixes the grammar, rewrites, translates or explains it with OpenAI, Claude, Gemini or DeepSeek and puts the answer right back where you were typing. No copy-pasting into a chat window, no switching apps.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/hero-dark.png">
    <img src="docs/screenshots/hero-light.png" alt="Selected text with the Fix grammar indicator next to the cursor, then the corrected text pasted in its place" width="860">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/amorkovin/rekey/releases/latest"><b>⬇ Download Rekey for macOS</b></a>
  &nbsp;·&nbsp; Apple Silicon and Intel &nbsp;·&nbsp; macOS 13 or later
</p>

> **There are two Rekeys.** This repository is the original Electron app (1.x). [**amorkovin/rekey-swift**](https://github.com/amorkovin/rekey-swift) is the native Swift rewrite (2.0): the same actions, translation window and providers in a much smaller app that needs only the Accessibility permission (Apple Silicon, macOS 14 or later). Your settings carry over from this app; API keys are entered again.

- **Works everywhere you type.** Mail, Slack, Notes, the browser, your IDE — if you can select text there, Rekey can rewrite it.
- **Fully flexible.** An action is just a name, a shortcut and a prompt you write yourself, in any language. Fix grammar, simplify, translate, make it polite, turn notes into a bullet list, check your English and explain the mistakes — whatever you can describe, Rekey can do on a hotkey. See [an example](#example-your-own-english-checker).
- **Three ways to get the answer.** Replace the selection (undo with `⌘Z`), copy it to the clipboard, or show it in a small window.
- **Stays out of the way.** Lives in the menu bar, no Dock icon. A small pill next to the cursor shows what is running; `Esc` cancels.
- **Careful with your stuff.** On an error your text is left as it was, and the clipboard is restored after a replace — images and rich text included.
- **A translation window too.** `⌃⇧T` opens it with the selected text already translated.
- **Your provider, your key, your model.** Pick OpenAI, Anthropic (Claude), Google (Gemini) or DeepSeek, bring your own API key (stored encrypted in the macOS Keychain) and type any model id — each provider starts with a fast, cheap default.

## Supported AI providers

Rekey talks to the provider's API directly with your own key. Supported providers:

| Provider | Default model | Get an API key |
|---|---|---|
| **OpenAI** | `gpt-4o-mini` | [platform.openai.com](https://platform.openai.com/api-keys) |
| **Anthropic (Claude)** | `claude-haiku-5-5` | [console.anthropic.com](https://console.anthropic.com/settings/keys) |
| **Google (Gemini)** | `gemini-3.5-flash-lite` | [aistudio.google.com](https://aistudio.google.com/apikey) |
| **DeepSeek** | `deepseek-flash` (thinking turned off for speed) | [platform.deepseek.com](https://platform.deepseek.com/api_keys) |

Choose the provider in **Settings → General**, paste its key and, if you like, type another model id. The defaults are fast and cheap models that suit short text edits. Each provider keeps its own key (encrypted in the macOS Keychain) and its own model, so you can switch between them at any time. Model ids change often: the **Model** field suggests the models your key can use, and clearing it brings back the default. The selected text is sent only to the provider chosen there, straight from your Mac.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/providers-dark.png">
    <img src="docs/screenshots/providers-light.png" alt="Settings → General with Anthropic (Claude) selected as the provider, its API key connected and the claude-haiku-5-5 model" width="640">
  </picture>
</p>

## Install

1. Download the `.dmg` from the [latest release](https://github.com/amorkovin/rekey/releases/latest): `Rekey-<version>-arm64.dmg` for Apple Silicon (M1 and later), `Rekey-<version>.dmg` for Intel. A `.zip` of the same app is there too.
2. Open it and drag **Rekey** to **Applications**.
3. Rekey is not notarized by Apple, so macOS blocks the first launch. Run this once in Terminal, then open Rekey as usual:

   ```bash
   xattr -cr /Applications/Rekey.app
   ```

   Or try to open it, click **Done**, and then click **Open Anyway** in **System Settings → Privacy & Security**.
4. A welcome window walks through the setup: pick a provider and paste its API key ([OpenAI](https://platform.openai.com/api-keys), [Anthropic](https://console.anthropic.com/settings/keys), [Google AI Studio](https://aistudio.google.com/apikey) or [DeepSeek](https://platform.deepseek.com/api_keys)), then allow Accessibility (see [macOS permissions](#macos-permissions)).
5. Select some text in TextEdit and press `⌃⌥⇧G`. On first use macOS asks whether Rekey may control **System Events** — allow it.

You need an API account with credits at one of the [supported providers](#supported-ai-providers); requests are billed by that provider to your key.

To build the app yourself, see [Development](#development).

**Upgrading from GPT Translator** (the old name): quit and delete `/Applications/GPT Translator.app`, remove **GPT Translator** from the Accessibility list, then install Rekey. Settings carry over.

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

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/actions-dark.png">
    <img src="docs/screenshots/actions-light.png" alt="Settings → Actions: a list of actions with their shortcuts, and the Fix grammar action's name, shortcut, result mode and prompt" width="640">
  </picture>
</p>

With **Show in window**, the answer opens in a small window you can copy from or listen to — handy for "explain this" or "summarize" actions where you don't want to touch the original text:

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/result-dark.png">
    <img src="docs/screenshots/result-light.png" alt="Result window titled Explain with the answer, a speak button and a Copy button" width="480">
  </picture>
</p>

### Example: your own English checker

Rekey has no built-in list of things it can do — every action is a prompt you write. Here is a real one: select a sentence you wrote in English, press `⌃⌥⇧⌘E`, and get a short review in a window — what is wrong, why, and how a native speaker would say it. The prompt is in Russian, so the explanation comes back in Russian too.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/custom-action-dark.png">
    <img src="docs/screenshots/custom-action-light.png" alt="Settings → Actions: a custom action named Проверка правописания EN with shortcut Control-Option-Shift-Command-E, result Show in window, and a Russian prompt asking to find mistakes and suggest a more natural English phrasing" width="640">
  </picture>
</p>

The prompt (in English: *"Check the text I gave you. Look for mistakes and list the ones you found, or say there are none. If this phrase is usually written differently in English, suggest a better version. Text to check: %text%"*):

```text
Проверь текст, который я тебе передал. Посмотри, есть ли ошибки и напиши, какие ошибки ты обнаружил или напиши, если ошибок нет. А также напиши, если принято данную фразу на английском писать как-то по другому, предложи более правильный вариант.

Текст для проверки:
%text%
```

Select "I am agree with you, lets discuss it tomorrow." and press the shortcut:

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/custom-result-dark.png">
    <img src="docs/screenshots/custom-result-light.png" alt="Result window: two mistakes explained in Russian, the corrected sentence, and a more natural phrasing" width="480">
  </picture>
</p>

The same way you can build "Reply politely", "Summarize in 3 bullets", "Write a commit message from this diff", "Explain this error" — one prompt and one shortcut each. Use **Replace selection** when the answer should go into your text, **Show in window** when you only want to read it.

If something goes wrong, the indicator shows a short reason with a button (**Settings**, **Fix** or **Details**) and the document is left as it was. With the indicator turned off, a dialog explains the error instead.

### Translation window

`⌃⇧T` opens the translation window. Text selected in the frontmost app is copied into it and translated right away; you can also type or paste text.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/translate-dark.png">
    <img src="docs/screenshots/translate-light.png" alt="Translation window: Russian text detected automatically and its English translation, with language buttons and Copy" width="560">
  </picture>
</p>

| Shortcut | Action |
|---|---|
| `⌘↩` | Translate |
| `⌘←` / `⌘→` | Previous / next language (translates again); configurable in **Settings → Translator** |
| `⌘⌥C` | Copy the translation |
| `Esc` | Close |

The source language is detected automatically. Both the text and the translation can be read aloud (macOS speech). The shortcut, the previous/next language keys, languages (drag to reorder) and prompt (`%text%`, `%lang%`) are in **Settings → Translator**. Because `⌘←` / `⌘→` switch languages, they no longer move the cursor to the start/end of a line in the text field; pick other keys if you need that.

### Menu

The menu-bar menu shows the status (ready with the current model, paused or no API key), the enabled actions with their shortcuts (click one to run it on the current selection), **Edit Actions…**, **Translation Window**, **Settings…**, **Pause Rekey** (turns every shortcut off until **Resume Rekey**) and **Quit Rekey**.

### Settings

One window with three tabs. Changes are saved as you make them — there is no Save button.

- **General** — AI provider, its API key (checked with the provider, stored encrypted in the Keychain) and model (any id, with a default per provider). Each provider keeps its own key and model, so switching back and forth needs no re-typing. Then Open Rekey at login, Show progress next to the cursor, Restore clipboard after replacing text, Play a sound when done, Accessibility status.
- **Actions** — the list of actions and their settings.
- **Translator** — translation window shortcut, previous/next language keys, languages and prompt.

<table>
  <tr>
    <td>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/general-dark.png">
        <img src="docs/screenshots/general-light.png" alt="Settings → General: provider, API key connected, model, behavior switches and Accessibility status">
      </picture>
    </td>
    <td>
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/translator-settings-dark.png">
        <img src="docs/screenshots/translator-settings-light.png" alt="Settings → Translator: shortcuts, languages and the translation prompt">
      </picture>
    </td>
  </tr>
</table>

Rekey follows the system appearance — light or dark.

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

### Screenshots

The screenshots in this README are rendered from the real windows in `ui/` with sample data (headless Google Chrome, `scripts/screenshots/stub.js` in place of Electron). After changing the UI, regenerate them:

```bash
scripts/screenshots/render.sh
```

## Settings and data

Settings are stored in:

```
~/Library/Application Support/hotkey-translator-electron/config.json
```

The file is outside the app, so it survives reinstalling, and it is shared by the installed app and `npm start`. Delete the folder (with the app closed) to reset everything to defaults.

| Key | Content |
|---|---|
| `apiKeys` | OpenAI API key encrypted with Electron `safeStorage` (Keychain): `app` written by the installed build, `dev` by `npm start` |
| `providerKeys` | The other providers' keys, same format: `{ anthropic: { app, dev }, google: …, deepseek: … }` |
| `actions` | Actions: `[{ id, name, shortcut, prompt, mode, enabled }]`, `mode` is `replace`, `copy` or `window` |
| `general` | `{ provider, models, model, showIndicator, restoreClipboard, playSound }` — `provider` is `openai`, `anthropic`, `google` or `deepseek`; `models` maps a provider to the model typed in Settings (missing = default); `model` mirrors the OpenAI model for older builds |
| `preferencesTextareaTranslator` | Translation window: `{ shortcut, languages, prompt, selectedLanguage, switchPrev, switchNext }` |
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
| "… out of credit", `429 (insufficient_quota)`, `402` | The provider account is out of credits. Top up the balance in its console. |
| "API key rejected", `401 (invalid_api_key)` | Wrong or revoked API key — enter a new one in **Settings → General** (the key belongs to the provider selected there). |
| "Model not available" | The model id is wrong, retired or not open to your key — pick one from the suggestions in **Settings → General → Model**, or clear the field for the default. |
| "Add your … API key" right after installing a new build | Keychain access was denied — see [Keychain prompt after a new build](#keychain-prompt-after-a-new-build), then enter the key again. |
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
| `shortcut-prompt.js` | Running an action: selection → AI provider → replace / copy / window, cancel, errors |
| `indicator.js` | Progress indicator next to the cursor |
| `result-window.js` | "Show in window" result window |
| `translate-textarea.js` | Translation window and its IPC |
| `settings.js` | Settings window and its IPC |
| `onboarding.js` | First-run window |
| `speech.js` | Text-to-speech IPC (`say`) |
| `store.js` | Settings storage, migrations, encrypted API keys, chosen provider and models |
| `providers.js` | Requests to OpenAI, Anthropic, Google Gemini and DeepSeek, model lists, error texts |
| `bus.js` | Events between main-process modules |
| `utils.js` | Keystroke emulation, clipboard, speech, sound |
| `default-values.js` | Default actions, languages, prompts; providers with their default models and key links |

Windows (`ui/`): `settings.html` + `settings-renderer.js`, `translate.html`, `result.html`, `onboarding.html`, `indicator.html`; shared `ui.css` (light and dark), `shared.js` (key caps, DOM helpers), `speak.js` (speak buttons).

Other: `build/entitlements.mac.plist` (hardened-runtime entitlements), `scripts/` (icon drawing, README screenshots).

See also [CHANGELOG.md](CHANGELOG.md) and [BACKLOG.md](BACKLOG.md).

## License

[MIT](LICENSE) © 2026 Andrey Morkovin
