// Progress indicator: a small pill next to the mouse cursor while a hotkey action runs.
// It's a non-activating panel — it must never take focus, or the emulated Cmd+V would land in it.
import {BrowserWindow, ipcMain, screen} from 'electron';
import path from 'path';
import {fileURLToPath} from 'url';
import {getGeneral} from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const MARGIN = 10;          // transparent space around the pill for its shadow (matches indicator.html)
const CURSOR_OFFSET = 14;   // below the cursor
const FADE_MS = 180;
export const AUTO_HIDE_MS = 1500;
const ERROR_HIDE_MS = 12000; // errors wait for a click, but don't stay forever

let win = null;
let loaded = null;
let anchor = null;      // {x, y} where the current run started
let visible = false;
let hideTimer = null;
let clickHandler = null;

function ensureWindow() {
    if (win && !win.isDestroyed()) {
        return win;
    }

    win = new BrowserWindow({
        width: 240,
        height: 54,
        show: false,
        frame: false,
        transparent: true,
        hasShadow: false,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        focusable: false,
        skipTaskbar: true,
        alwaysOnTop: true,
        acceptFirstMouse: true,
        type: 'panel',
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });
    win.setAlwaysOnTop(true, 'pop-up-menu');
    win.setVisibleOnAllWorkspaces(true, {visibleOnFullScreen: true});
    loaded = win.loadFile(path.join(__dirname, 'ui', 'indicator.html'));
    win.on('closed', () => {
        win = null;
        visible = false;
    });
    return win;
}

// state: {kind: 'working'|'done'|'copied'|'error'|'empty', label, hint, button, onClick}
// Returns false when the indicator is turned off in Settings.
export async function showIndicator(state) {
    if (!getGeneral().showIndicator) {
        return false;
    }

    clearTimeout(hideTimer);
    clickHandler = state.onClick || null;

    if (!visible || state.kind === 'working') {
        anchor = screen.getCursorScreenPoint();
    }

    const window = ensureWindow();
    await loaded;
    if (window.isDestroyed()) {
        return false;
    }
    window.webContents.send('indicator-state', {
        kind: state.kind,
        label: state.label || '',
        hint: state.hint || '',
        button: state.button || ''
    });
    // Shown once the page reports its size (see 'indicator-size')

    if (state.kind === 'error') {
        hideTimer = setTimeout(hideIndicator, ERROR_HIDE_MS);
    } else if (state.kind !== 'working') {
        hideTimer = setTimeout(hideIndicator, AUTO_HIDE_MS);
    }
    return true;
}

export function hideIndicator() {
    clearTimeout(hideTimer);
    clickHandler = null;
    if (!win || win.isDestroyed() || !visible) {
        return;
    }
    win.webContents.send('indicator-hide');
    hideTimer = setTimeout(() => {
        if (win && !win.isDestroyed()) {
            win.hide();
        }
        visible = false;
    }, FADE_MS);
}

function placeWindow(width, height) {
    const display = screen.getDisplayNearestPoint(anchor);
    const area = display.workArea;
    let x = anchor.x - MARGIN;
    let y = anchor.y + CURSOR_OFFSET - MARGIN;

    x = Math.min(Math.max(x, area.x), area.x + area.width - width);
    if (y + height > area.y + area.height) {
        // No room below the cursor — show above it
        y = anchor.y - CURSOR_OFFSET - height + MARGIN;
    }
    y = Math.max(y, area.y);

    win.setBounds({x: Math.round(x), y: Math.round(y), width: Math.ceil(width), height: Math.ceil(height)});
}

// The page measured the pill: resize, place and show without activating the app
ipcMain.on('indicator-size', (event, {width, height}) => {
    if (!win || win.isDestroyed() || event.sender !== win.webContents || !anchor) {
        return;
    }
    placeWindow(width, height);
    if (!visible) {
        win.showInactive();
        visible = true;
    }
});

ipcMain.on('indicator-click', event => {
    if (!win || event.sender !== win.webContents) {
        return;
    }
    const handler = clickHandler;
    hideIndicator();
    if (handler) {
        handler();
    }
});
