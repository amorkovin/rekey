export const DEFAULT_MODEL = 'gpt-4o-mini';

// Shown in the model picker when the list can't be fetched from OpenAI (no key, offline).
export const FALLBACK_MODELS = ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-nano', 'gpt-4.1-mini', 'gpt-4.1'];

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
