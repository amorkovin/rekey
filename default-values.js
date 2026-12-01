// AI providers. `defaultModel` is what a fresh install uses (and what an emptied Model field falls back to);
// `models` are suggestions in the Model field when the provider's own list can't be fetched (no key, offline).
// Model ids change often — the user can type any id in Settings.
export const PROVIDERS = {
    openai: {
        name: 'OpenAI',
        defaultModel: 'gpt-4o-mini',
        models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-nano', 'gpt-4.1-mini', 'gpt-4.1'],
        keyPlaceholder: 'sk-proj-…',
        keyUrl: 'https://platform.openai.com/api-keys'
    },
    anthropic: {
        name: 'Anthropic (Claude)',
        shortName: 'Anthropic',
        defaultModel: 'claude-haiku-5-5',
        models: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'],
        keyPlaceholder: 'sk-ant-…',
        keyUrl: 'https://console.anthropic.com/settings/keys'
    },
    google: {
        name: 'Google (Gemini)',
        shortName: 'Google',
        defaultModel: 'gemini-3.5-flash-lite',
        models: ['gemini-3.5-flash-lite', 'gemini-3.8-flash'],
        keyPlaceholder: 'AIza…',
        keyUrl: 'https://aistudio.google.com/apikey'
    },
    deepseek: {
        name: 'DeepSeek',
        defaultModel: 'deepseek-flash',
        models: ['deepseek-flash', 'deepseek-v4-pro'],
        keyPlaceholder: 'sk-…',
        keyUrl: 'https://platform.deepseek.com/api_keys'
    }
};

export const PROVIDER_IDS = Object.keys(PROVIDERS);
export const DEFAULT_PROVIDER = 'openai';

// Short provider name for messages ("Add your Anthropic API key")
export function providerName(id) {
    const provider = PROVIDERS[id] || PROVIDERS[DEFAULT_PROVIDER];
    return provider.shortName || provider.name;
}

// Translation window: previous / next language (window-local keys, not global shortcuts)
export const DEFAULT_SWITCH_LANGUAGE = {switchPrev: 'Command+Left', switchNext: 'Command+Right'};

export const DEFAULT_TRANSLATOR_PROMPT =
    'Translate the following text to %lang% language and return only the translation. Text to translate: %text%';

export function getDefaultValues(type) {
    // Actions for a fresh install. Existing installs are migrated from `promptsSettings` instead (see store.js).
    if (type === 'actions') {
        return [
            {
                name: 'Fix grammar',
                shortcut: 'Control+Alt+Shift+G',
                mode: 'replace',
                enabled: true,
                prompt: 'Fix spelling, grammar and punctuation in the following text. Do not change the style or language. Return only the corrected text. Text: %text%'
            },
            {
                name: 'Simplify',
                shortcut: 'Control+Alt+Shift+S',
                mode: 'replace',
                enabled: true,
                prompt: 'Rewrite the following text in plain, simple language. Keep the meaning and the original language. Return only the rewritten text. Text: %text%'
            },
            {
                name: 'Translate to English',
                shortcut: 'Control+Alt+Shift+E',
                mode: 'replace',
                enabled: true,
                prompt: 'Translate the following text to English language and return only the translation. Text to translate: %text%'
            },
            {
                name: 'Translate to Ukrainian',
                shortcut: 'Control+Alt+Shift+U',
                mode: 'replace',
                enabled: true,
                prompt: 'Translate the following text to Ukrainian language and return only the translation. Text to translate: %text%'
            }
        ];
    }

    if (type === 'newAction') {
        return {
            name: 'New action',
            shortcut: '',
            mode: 'replace',
            enabled: true,
            prompt: 'Describe what to do with the selected text. Text: %text%'
        };
    }

    if (type === 'preferencesTextareaTranslator') {
        return {
            shortcut: 'Control+Shift+T',
            languages: ['English', 'Ukrainian', 'Russian'],
            prompt: DEFAULT_TRANSLATOR_PROMPT,
            selectedLanguage: 'English',
            ...DEFAULT_SWITCH_LANGUAGE
        };
    }
}
