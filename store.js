// Single place for persisted settings (electron-store) and their migrations.
// The settings file is shared by `npm start` and the installed app — see CLAUDE.md.
import {app, safeStorage} from 'electron';
import Store from 'electron-store';
import {randomUUID} from 'crypto';
import {DEFAULT_MODEL, DEFAULT_SWITCH_LANGUAGE, getDefaultValues} from './default-values.js';

export const store = new Store();

export const RESULT_MODES = ['replace', 'copy', 'window'];

const GENERAL_DEFAULTS = {
    model: DEFAULT_MODEL,
    showIndicator: true,
    restoreClipboard: true,
    playSound: false
};

// Keys missing in older settings files get these values ('' stored by the user means "no shortcut")
const EMPTY_TRANSLATOR = {shortcut: '', languages: [], prompt: '', selectedLanguage: '', ...DEFAULT_SWITCH_LANGUAGE};

// ---------- General ----------

export function getGeneral() {
    return {...GENERAL_DEFAULTS, ...store.get('general', {})};
}

export function setGeneral(patch) {
    store.set('general', {...getGeneral(), ...patch});
}

export function isPaused() {
    return store.get('paused', false) === true;
}

export function setPaused(paused) {
    store.set('paused', !!paused);
}

// ---------- Actions (prompt hotkeys) ----------

// Old builds kept `{shortcut, prompt}` items in `promptsSettings`. They are copied into `actions`
// (with a name, result mode and enabled flag); `promptsSettings` itself is left untouched.
export function getActions() {
    let actions = store.get('actions');

    if (!Array.isArray(actions)) {
        const legacy = store.get('promptsSettings', []);
        actions = legacy.length
            ? legacy.map((item, i) => ({...item, name: nameFromPrompt(item.prompt, i)}))
            : getDefaultValues('actions');
        actions = actions.map(normalizeAction);
        store.set('actions', actions);
        return actions;
    }

    return actions.map(normalizeAction);
}

export function setActions(actions) {
    const normalized = actions.map(normalizeAction);
    store.set('actions', normalized);
    return normalized;
}

export function newAction() {
    return normalizeAction(getDefaultValues('newAction'));
}

function normalizeAction(action, index = 0) {
    return {
        id: action.id || randomUUID(),
        name: String(action.name ?? '').trim() || `Action ${index + 1}`,
        shortcut: action.shortcut || '',
        prompt: action.prompt || '',
        mode: RESULT_MODES.includes(action.mode) ? action.mode : 'replace',
        enabled: action.enabled !== false
    };
}

// "Translate the following text to Ukrainian language…" → "Translate to Ukrainian"
export function nameFromPrompt(prompt, index) {
    const match = /translate\b.*?\bto\s+([A-Za-z]+)/i.exec(prompt || '');
    if (match) {
        const lang = match[1];
        return `Translate to ${lang[0].toUpperCase()}${lang.slice(1)}`;
    }
    return `Action ${index + 1}`;
}

// ---------- Translation window ----------

// Returns translation-window preferences, seeding the store with defaults when nothing is configured yet.
export function getTranslatorPrefs() {
    const prefs = {...EMPTY_TRANSLATOR, ...store.get('preferencesTextareaTranslator', {})};

    if (!prefs.shortcut && !(prefs.languages || []).length && !prefs.prompt) {
        const defaults = getDefaultValues('preferencesTextareaTranslator');
        store.set('preferencesTextareaTranslator', defaults);
        return defaults;
    }

    return prefs;
}

export function setTranslatorPrefs(patch) {
    const next = {...getTranslatorPrefs(), ...patch};
    store.set('preferencesTextareaTranslator', next);
    return next;
}

// ---------- Onboarding ----------

export function needsOnboarding() {
    const done = store.get('onboardingDone');
    if (done === undefined) {
        // Installs from before onboarding existed: skip it if a key was already set up
        const hasKey = !!store.get('openAiApiKey') || Object.keys(store.get('apiKeys', {})).length > 0;
        if (hasKey) {
            store.set('onboardingDone', true);
            return false;
        }
        return true;
    }
    return done !== true;
}

export function setOnboardingDone() {
    store.set('onboardingDone', true);
}

// ---------- OpenAI API key (encrypted with the macOS Keychain via safeStorage) ----------

// The installed app and `npm start` share the settings file but are different executables, and
// their safeStorage Keychain secrets may differ. Each writes its own slot (`apiKeys.app` / `apiKeys.dev`);
// when its own slot is missing it tries the other one (works if the Keychain secret is shared).
function keySlot() {
    return app.isPackaged ? 'app' : 'dev';
}

let cachedKey; // undefined = not loaded yet

export async function getApiKey() {
    if (cachedKey !== undefined) {
        return cachedKey;
    }

    const apiKeys = store.get('apiKeys', {});
    const own = keySlot();
    const slots = [own, ...Object.keys(apiKeys).filter(slot => slot !== own)];

    if (slots.some(slot => apiKeys[slot]) && await safeStorage.isAsyncEncryptionAvailable()) {
        for (const slot of slots) {
            if (!apiKeys[slot]) continue;
            try {
                const {result} = await safeStorage.decryptStringAsync(Buffer.from(apiKeys[slot], 'base64'));
                if (slot !== own) {
                    // Readable here too — keep a copy in our own slot
                    await writeOwnSlot(result, false);
                }
                cachedKey = result;
                return cachedKey;
            } catch (error) {
                // Denied Keychain access, or encrypted by the other app with a secret we can't read.
                // Don't cache: the user may allow access next time.
                console.error(`Could not decrypt the API key (${slot}):`, error?.message);
            }
        }
        return '';
    }

    // Migrate a plain-text key left by older builds
    const legacy = store.get('openAiApiKey');
    if (legacy) {
        await setApiKey(legacy);
        return cachedKey;
    }

    cachedKey = '';
    return cachedKey;
}

async function writeOwnSlot(value, dropOthers) {
    const apiKeys = dropOthers ? {} : {...store.get('apiKeys', {})};
    if (value) {
        apiKeys[keySlot()] = (await safeStorage.encryptStringAsync(value)).toString('base64');
    } else {
        delete apiKeys[keySlot()];
    }
    store.set('apiKeys', apiKeys);
}

export async function setApiKey(key) {
    const value = String(key || '').trim();

    if (await safeStorage.isAsyncEncryptionAvailable()) {
        // A new key replaces the other app's copy too (it would be stale)
        await writeOwnSlot(value, true);
        store.delete('openAiApiKey');
    } else {
        // No Keychain available (shouldn't happen on macOS) — keep the old plain-text behavior
        store.set('openAiApiKey', value);
    }

    cachedKey = value;
}

// For the UI: never send the key itself to a renderer.
export async function getApiKeyHint() {
    const key = await getApiKey();
    return {hasKey: !!key, last4: key ? key.slice(-4) : ''};
}
