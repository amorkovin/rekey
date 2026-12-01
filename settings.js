// Settings window (General / Actions / Translator tabs). Changes are saved as they're made — no Save button.
import {app, BrowserWindow, ipcMain, nativeTheme, shell, systemPreferences} from "electron";
import path from "path";
import {fileURLToPath} from "url";
import {
    getActions, getApiKey, getApiKeyHint, getGeneral, getTranslatorPrefs, newAction,
    setActions, setApiKey, setGeneral, setTranslatorPrefs
} from "./store.js";
import {chatModelsOnly, listModels, requestGPT} from "./utils.js";
import {DEFAULT_TRANSLATOR_PROMPT, FALLBACK_MODELS} from "./default-values.js";
import {getShortcutFailures, registerShortcuts, suspendShortcuts} from "./shortcuts.js";
import {ACCESSIBILITY_SETTINGS_URL} from "./shortcut-prompt.js";
import {bus} from "./bus.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const SETTINGS_TABS = ['general', 'actions', 'translator'];

let settingsWindow = null;
let shortcutsSuspended = false;
let modelCache = null; // model ids from OpenAI for the current key

// One window, reused: menu clicks focus it and switch the tab instead of opening another
export function showSettings(tab = 'general') {
    if (!SETTINGS_TABS.includes(tab)) {
        tab = 'general';
    }

    if (settingsWindow && !settingsWindow.isDestroyed()) {
        settingsWindow.webContents.send('settings-tab', tab);
        settingsWindow.show();
        settingsWindow.focus();
        app.focus({steal: true});
        return;
    }

    settingsWindow = new BrowserWindow({
        width: 760,
        height: 560,
        minWidth: 680,
        minHeight: 500,
        show: false,
        titleBarStyle: 'hidden',
        trafficLightPosition: {x: 12, y: 9},
        fullscreenable: false,
        backgroundColor: nativeTheme.shouldUseDarkColors ? '#2A2A2C' : '#EBEBED',
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });

    settingsWindow.loadFile(path.join(__dirname, 'ui', 'settings.html'), {query: {tab}});
    settingsWindow.once('ready-to-show', () => {
        settingsWindow.show();
        app.focus({steal: true});
    });
    settingsWindow.on('closed', () => {
        settingsWindow = null;
        resumeShortcuts();
    });
}

function resumeShortcuts() {
    if (shortcutsSuspended) {
        shortcutsSuspended = false;
        registerShortcuts();
    }
}

// Re-registers shortcuts and rebuilds the menu after a change; returns what failed to register
function applyChanges() {
    const failures = shortcutsSuspended ? getShortcutFailures() : registerShortcuts();
    bus.emit('settings-changed');
    return failures;
}

function isAccessibilityAllowed() {
    return process.platform !== 'darwin' || systemPreferences.isTrustedAccessibilityClient(false);
}

// {status: 'ok'|'invalid'|'error'|'none', message, models}
async function checkApiKey() {
    const key = await getApiKey();
    if (!key) {
        modelCache = null;
        return {status: 'none', models: FALLBACK_MODELS};
    }
    try {
        modelCache = chatModelsOnly(await listModels(key));
        return {status: 'ok', models: modelCache.length ? modelCache : FALLBACK_MODELS};
    } catch (error) {
        console.error('API key check failed:', error?.message);
        return {
            status: error.status === 401 ? 'invalid' : 'error',
            message: error.status === 401 ? 'Key rejected by OpenAI' : 'Couldn’t reach OpenAI',
            models: FALLBACK_MODELS
        };
    }
}

// ---------- IPC (registered once at module load) ----------

ipcMain.handle('settings:get', async () => {
    return {
        general: getGeneral(),
        openAtLogin: app.getLoginItemSettings().openAtLogin,
        apiKey: await getApiKeyHint(),
        models: modelCache || FALLBACK_MODELS,
        accessibility: isAccessibilityAllowed(),
        actions: getActions(),
        translator: getTranslatorPrefs(),
        defaultTranslatorPrompt: DEFAULT_TRANSLATOR_PROMPT,
        failures: getShortcutFailures()
    };
});

ipcMain.handle('settings:check-key', () => checkApiKey());

ipcMain.handle('settings:set-api-key', async (event, key) => {
    await setApiKey(key);
    const check = await checkApiKey();
    bus.emit('settings-changed');
    return {...check, apiKey: await getApiKeyHint()};
});

ipcMain.handle('settings:set-general', (event, patch) => {
    setGeneral(patch);
    bus.emit('settings-changed');
    return getGeneral();
});

ipcMain.handle('settings:set-open-at-login', (event, openAtLogin) => {
    app.setLoginItemSettings({openAtLogin: !!openAtLogin});
    return app.getLoginItemSettings().openAtLogin;
});

ipcMain.handle('settings:accessibility', () => isAccessibilityAllowed());

ipcMain.on('settings:open-accessibility', () => {
    // Adds Rekey to the Accessibility list (and shows macOS's prompt), then opens the pane
    if (process.platform === 'darwin') {
        systemPreferences.isTrustedAccessibilityClient(true);
    }
    shell.openExternal(ACCESSIBILITY_SETTINGS_URL);
});

ipcMain.handle('settings:new-action', () => newAction());

ipcMain.handle('settings:save-actions', (event, actions) => {
    const saved = setActions(actions);
    return {actions: saved, failures: applyChanges()};
});

ipcMain.handle('settings:save-translator', (event, patch) => {
    const allowed = {};
    for (const key of ['shortcut', 'languages', 'prompt', 'switchPrev', 'switchNext']) {
        if (key in patch) allowed[key] = patch[key];
    }
    const prefs = setTranslatorPrefs(allowed);
    return {translator: prefs, failures: applyChanges()};
});

// While a shortcut field is recording, the existing global shortcuts must not fire
ipcMain.on('settings:suspend-shortcuts', () => {
    shortcutsSuspended = true;
    suspendShortcuts();
});

ipcMain.handle('settings:resume-shortcuts', () => {
    resumeShortcuts();
    return getShortcutFailures();
});

// "Try on sample text…" in the Actions tab: {ok, text} or {ok: false, error}
ipcMain.handle('settings:try-action', async (event, {prompt, text}) => {
    try {
        const filled = String(prompt).replace(/%text%/g, () => text);
        const result = await requestGPT(filled, await getApiKey(), {model: getGeneral().model});
        return {ok: true, text: result};
    } catch (error) {
        return {ok: false, error: error.code === 'NO_API_KEY' ? 'Add your OpenAI API key in General first.' : error.message};
    }
});
