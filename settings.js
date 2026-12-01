// Settings window (General / Actions / Translator tabs). Changes are saved as they're made — no Save button.
import {app, BrowserWindow, ipcMain, nativeTheme, shell, systemPreferences} from "electron";
import path from "path";
import {fileURLToPath} from "url";
import {
    getActions, getActiveModel, getApiKey, getApiKeyHint, getGeneral, getTranslatorPrefs, modelFor, newAction,
    setActions, setApiKey, setGeneral, setModel, setTranslatorPrefs
} from "./store.js";
import {ask, listModels} from "./providers.js";
import {DEFAULT_TRANSLATOR_PROMPT, PROVIDER_IDS, PROVIDERS, providerName} from "./default-values.js";
import {getShortcutFailures, registerShortcuts, suspendShortcuts} from "./shortcuts.js";
import {ACCESSIBILITY_SETTINGS_URL} from "./shortcut-prompt.js";
import {bus} from "./bus.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const SETTINGS_TABS = ['general', 'actions', 'translator'];

let settingsWindow = null;
let shortcutsSuspended = false;
const modelCache = new Map(); // provider → model ids fetched with its current key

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

function checkProvider(provider) {
    if (!PROVIDER_IDS.includes(provider)) {
        throw new Error(`Unknown AI provider: ${provider}`);
    }
}

// Model suggestions for the Model field: the provider's own list, or our short fallback list
function modelSuggestions(provider) {
    return modelCache.get(provider)?.length ? modelCache.get(provider) : PROVIDERS[provider].models;
}

// What the General tab shows for a provider (no key check yet)
async function providerState(provider) {
    return {
        provider,
        model: modelFor(provider),
        models: modelSuggestions(provider),
        apiKey: await getApiKeyHint(provider)
    };
}

// {provider, status: 'ok'|'invalid'|'error'|'none', message, models, apiKey}
async function checkApiKey(provider) {
    checkProvider(provider);
    const key = await getApiKey(provider);
    const apiKey = await getApiKeyHint(provider);
    if (!key) {
        modelCache.delete(provider);
        return {provider, status: 'none', models: modelSuggestions(provider), apiKey};
    }
    try {
        modelCache.set(provider, await listModels(provider, key));
        return {provider, status: 'ok', models: modelSuggestions(provider), apiKey};
    } catch (error) {
        console.error(`API key check failed (${provider}):`, error?.message);
        const name = providerName(provider);
        return {
            provider,
            status: error.status === 401 ? 'invalid' : 'error',
            message: error.status === 401 ? `Key rejected by ${name}` : `Couldn’t reach ${name}`,
            models: modelSuggestions(provider),
            apiKey
        };
    }
}

// ---------- IPC (registered once at module load) ----------

ipcMain.handle('settings:get', async () => {
    const general = getGeneral();
    return {
        general,
        openAtLogin: app.getLoginItemSettings().openAtLogin,
        providers: PROVIDER_IDS.map(id => ({id, ...PROVIDERS[id]})),
        ...await providerState(general.provider),
        accessibility: isAccessibilityAllowed(),
        actions: getActions(),
        translator: getTranslatorPrefs(),
        defaultTranslatorPrompt: DEFAULT_TRANSLATOR_PROMPT,
        failures: getShortcutFailures()
    };
});

ipcMain.handle('settings:check-key', (event, provider) => checkApiKey(provider));

ipcMain.handle('settings:set-api-key', async (event, {provider, key}) => {
    checkProvider(provider);
    await setApiKey(key, provider);
    const check = await checkApiKey(provider);
    bus.emit('settings-changed');
    return check;
});

// Switches the provider used by actions and the translation window
ipcMain.handle('settings:set-provider', async (event, provider) => {
    checkProvider(provider);
    setGeneral({provider});
    bus.emit('settings-changed');
    return {general: getGeneral(), ...await providerState(provider)};
});

// '' goes back to the provider's default model
ipcMain.handle('settings:set-model', (event, {provider, model}) => {
    checkProvider(provider);
    setModel(provider, model);
    bus.emit('settings-changed');
    return {general: getGeneral(), provider, model: modelFor(provider)};
});

ipcMain.handle('settings:set-general', (event, patch) => {
    // Provider and models have their own handlers above
    const allowed = {};
    for (const key of ['showIndicator', 'restoreClipboard', 'playSound']) {
        if (key in patch) allowed[key] = !!patch[key];
    }
    setGeneral(allowed);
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
        const result = await ask(filled);
        return {ok: true, text: result};
    } catch (error) {
        return {
            ok: false,
            error: error.code === 'NO_API_KEY' ? `Add your ${providerName(getActiveModel().provider)} API key in General first.` : error.message
        };
    }
});
