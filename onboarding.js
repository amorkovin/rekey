// First-run window: what Rekey does → OpenAI key → Accessibility access.
import {app, BrowserWindow, ipcMain, nativeTheme, systemPreferences} from 'electron';
import path from 'path';
import {fileURLToPath} from 'url';
import {getActions, getApiKeyHint, setApiKey, setOnboardingDone} from './store.js';
import {listModels} from './utils.js';
import {bus} from './bus.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let win = null;

export function showOnboarding() {
    if (win && !win.isDestroyed()) {
        win.show();
        win.focus();
        app.focus({steal: true});
        return;
    }

    win = new BrowserWindow({
        width: 720,
        height: 520,
        show: false,
        resizable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        titleBarStyle: 'hidden',
        trafficLightPosition: {x: 12, y: 9},
        backgroundColor: nativeTheme.shouldUseDarkColors ? '#232325' : '#F7F7F9',
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });
    win.loadFile(path.join(__dirname, 'ui', 'onboarding.html'));
    win.once('ready-to-show', () => {
        win.show();
        app.focus({steal: true});
    });
    win.on('closed', async () => {
        win = null;
        // Closing it early is fine once a key is set; otherwise it comes back on the next launch
        if ((await getApiKeyHint()).hasKey) {
            setOnboardingDone();
        }
    });
}

function isAccessibilityAllowed() {
    return process.platform !== 'darwin' || systemPreferences.isTrustedAccessibilityClient(false);
}

ipcMain.handle('onboarding:get', async () => {
    const action = getActions().find(a => a.enabled && a.shortcut);
    return {
        exampleShortcut: action ? action.shortcut : '',
        exampleAction: action ? action.name : '',
        apiKey: await getApiKeyHint(),
        accessibility: isAccessibilityAllowed()
    };
});

// Saves the key and checks it with OpenAI: {ok} or {ok: false, error}
ipcMain.handle('onboarding:set-key', async (event, key) => {
    const value = String(key || '').trim();
    try {
        await listModels(value);
    } catch (error) {
        if (error.status === 401) {
            return {ok: false, error: 'OpenAI rejected this key. Check that it was copied whole.'};
        }
        // Offline or OpenAI is down — keep the key anyway, it can be checked later in Settings
        console.error('Key check failed:', error?.message);
    }
    await setApiKey(value);
    bus.emit('settings-changed');
    return {ok: true};
});

ipcMain.handle('onboarding:accessibility', () => isAccessibilityAllowed());

ipcMain.on('onboarding:finish', () => {
    setOnboardingDone();
    bus.emit('settings-changed');
    if (win && !win.isDestroyed()) {
        win.close();
    }
});
