# Project Setup Guide

A step-by-step guide to running the project.

## 1) Navigate to the project directory

```bash
cd /Users/andreymorkovin/experiments/hotkey-translator-electron
```

## 2) Check the Node version from `.nvmrc`

The required Node version is pinned in `.nvmrc`:

```bash
cat .nvmrc
```

Expected value:

```text
v23.7.0
```

## 3) Make sure `nvm` is available and switch to the required version

If `nvm` is not available as a command in the current shell session, load it manually:

```bash
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
```

Switch to the version from `.nvmrc`:

```bash
nvm use
```

Verify:

```bash
node -v
npm -v
```

Expected: `node v23.7.0`.

## 4) Install dependencies

```bash
npm ci
```

Note: `npm ci` installs dependencies strictly from `package-lock.json` and produces a reproducible installation.

## 5) Start the application

```bash
npm start
```

After launch, an icon should appear in the system tray (macOS menu bar).

## 6) Grant macOS permissions (required during development)

Keystroke emulation is performed via AppleScript (`osascript` + `System Events`).
`osascript` is launched from the **Electron** process, so macOS checks permissions on Electron — granting permissions to the terminal will not help.

Without this, pressing a hotkey will produce the following error:
```
osascript is not allowed to send keystrokes. (1002)
```

> **Development only.** In a production build (`npm run dist`) macOS will automatically show a system dialog requesting permissions on first launch.

**How to add `Electron.app` to Accessibility (once after `npm ci`):**

1. Open `System Settings → Privacy & Security → Accessibility`
2. Click the `+` button
3. In Finder press `Cmd+Shift+G` and enter the path:
   ```
   <path-to-project>/node_modules/electron/dist
   ```
   For example:
   ```
   /Users/andreymorkovin/experiments/hotkey-translator-electron/node_modules/electron/dist
   ```
4. Select `Electron.app` and click **Open**
5. Make sure the toggle next to `Electron.app` is **enabled**
6. Restart the application (`npm start`)

This only needs to be done once. If you reinstall dependencies (`npm ci`), you will need to repeat these steps — `node_modules` is recreated and macOS loses the reference to the old binary.

### Potential issue: hotkeys not working after `npm start`

Even if `Electron.app` is already added to Accessibility, macOS sometimes fails to recognize the permissions when launched via `npm start`. As a result, hotkeys that cut the selected text and paste its translation do not fire, and the following error appears in the console:

```
osascript is not allowed to send keystrokes. (1002)
```

**Fix:** go to `System Settings → Privacy & Security → Accessibility`, disable the toggle next to `Electron.app`, then enable it again. After that, restart the application.

## 7) Stopping the application

If the application was started from the terminal, stop it with `Ctrl+C` in the same terminal window.
