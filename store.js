// Single place for persisted settings (electron-store) and their migrations.
// The settings file is shared by `npm start` and the installed app — see CLAUDE.md.
import {app, safeStorage} from 'electron';
import Store from 'electron-store';
import {randomUUID} from 'crypto';
import {DEFAULT_PROVIDER, DEFAULT_SWITCH_LANGUAGE, getDefaultValues, PROVIDER_IDS, PROVIDERS} from './default-values.js';

export const store = new Store();

export const RESULT_MODES = ['replace', 'copy', 'window'];

const GENERAL_DEFAULTS = {
    provider: DEFAULT_PROVIDER,
    models: {}, // provider id → model id typed by the user; missing or '' = the provider's default model
    showIndicator: true,
    restoreClipboard: true,
    playSound: false
};

// Keys missing in older settings files get these values ('' stored by the user means "no shortcut")
const EMPTY_TRANSLATOR = {shortcut: '', languages: [], prompt: '', selectedLanguage: '', ...DEFAULT_SWITCH_LANGUAGE};

// ---------- General ----------

export function getGeneral() {
    const saved = store.get('general', {});
    const general = {...GENERAL_DEFAULTS, ...saved};
    if (!PROVIDER_IDS.includes(general.provider)) {
        general.provider = DEFAULT_PROVIDER;
    }
    // Builds before providers kept the OpenAI model in `model` (still written for them, see setModel)
    if (!saved.models && saved.model) {
        general.models = {openai: saved.model};
    }
    return general;
}

export function setGeneral(patch) {
    store.set('general', {...getGeneral(), ...patch});
}

// The model for a provider: what the user typed in Settings, or the provider's default
export function modelFor(provider, general = getGeneral()) {
    const saved = String(general.models?.[provider] ?? '').trim();
    return saved || PROVIDERS[provider].defaultModel;
}

export function getActiveModel() {
    const general = getGeneral();
    return {provider: general.provider, model: modelFor(general.provider, general)};
}

// '' resets the provider to its default model
export function setModel(provider, model) {
    const general = getGeneral();
    const models = {...general.models, [provider]: String(model ?? '').trim()};
    const patch = {models};
    if (provider === 'openai') {
        // Older builds share this settings file and read the OpenAI model from `model`
        patch.model = modelFor('openai', {models});
    }
    setGeneral(patch);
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
        const hasKey = !!store.get('openAiApiKey') || PROVIDER_IDS.some(id => Object.keys(store.get(keysPath(id), {})).length > 0);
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

// ---------- API keys (encrypted with the macOS Keychain via safeStorage) ----------

// The installed app and `npm start` share the settings file but are different executables, and
// their safeStorage Keychain secrets may differ. Each writes its own slot (`app` / `dev`);
// when its own slot is missing it tries the other one (works if the Keychain secret is shared).
// The OpenAI key stays in `apiKeys` (where builds before providers keep it); the others go to `providerKeys.<id>`.
function keySlot() {
    return app.isPackaged ? 'app' : 'dev';
}

function keysPath(provider) {
    return provider === 'openai' ? 'apiKeys' : `providerKeys.${provider}`;
}

function checkProvider(provider) {
    if (!PROVIDER_IDS.includes(provider)) {
        throw new Error(`Unknown AI provider: ${provider}`);
    }
}

const cachedKeys = new Map(); // provider → key ('' = none); missing = not loaded yet

// The provider's key, or '' when none is saved. Defaults to the provider chosen in Settings.
export async function getApiKey(provider = getGeneral().provider) {
    checkProvider(provider);
    if (cachedKeys.has(provider)) {
        return cachedKeys.get(provider);
    }

    const apiKeys = store.get(keysPath(provider), {});
    const own = keySlot();
    const slots = [own, ...Object.keys(apiKeys).filter(slot => slot !== own)];

    if (slots.some(slot => apiKeys[slot]) && await safeStorage.isAsyncEncryptionAvailable()) {
        for (const slot of slots) {
            if (!apiKeys[slot]) continue;
            try {
                const {result} = await safeStorage.decryptStringAsync(Buffer.from(apiKeys[slot], 'base64'));
                if (slot !== own) {
                    // Readable here too — keep a copy in our own slot
                    await writeOwnSlot(provider, result, false);
                }
                cachedKeys.set(provider, result);
                return result;
            } catch (error) {
                // Denied Keychain access, or encrypted by the other app with a secret we can't read.
                // Don't cache: the user may allow access next time.
                console.error(`Could not decrypt the ${provider} API key (${slot}):`, error?.message);
            }
        }
        return '';
    }

    // Migrate a plain-text OpenAI key left by older builds
    const legacy = provider === 'openai' && store.get('openAiApiKey');
    if (legacy) {
        await setApiKey(legacy, 'openai');
        return cachedKeys.get(provider);
    }

    cachedKeys.set(provider, '');
    return '';
}

async function writeOwnSlot(provider, value, dropOthers) {
    const apiKeys = dropOthers ? {} : {...store.get(keysPath(provider), {})};
    if (value) {
        apiKeys[keySlot()] = (await safeStorage.encryptStringAsync(value)).toString('base64');
    } else {
        delete apiKeys[keySlot()];
    }
    store.set(keysPath(provider), apiKeys);
}

export async function setApiKey(key, provider = getGeneral().provider) {
    checkProvider(provider);
    const value = String(key || '').trim();

    if (await safeStorage.isAsyncEncryptionAvailable()) {
        // A new key replaces the other app's copy too (it would be stale)
        await writeOwnSlot(provider, value, true);
        if (provider === 'openai') {
            store.delete('openAiApiKey');
        }
    } else if (provider === 'openai') {
        // No Keychain available (shouldn't happen on macOS) — keep the old plain-text behavior
        store.set('openAiApiKey', value);
    } else {
        throw new Error('The Keychain is not available, so the API key can’t be saved');
    }

    cachedKeys.set(provider, value);
}

// For the UI: never send the key itself to a renderer.
export async function getApiKeyHint(provider = getGeneral().provider) {
    const key = await getApiKey(provider);
    return {hasKey: !!key, last4: key ? key.slice(-4) : ''};
}
