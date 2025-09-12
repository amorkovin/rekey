export function getDefaultValues(type) {
    if (type === 'promptsSettings') {
        return [
            {
                shortcut: 'Control+Shift+Alt+U',
                prompt: 'Translate the following text to Ukrainian language and return only the translation. Text to translate: %text%'
            },
            {
                shortcut: 'Control+Shift+Alt+E',
                prompt: 'Translate the following text to English language and return only the translation. Text to translate: %text%'
            }
        ];
    }

    if (type === 'api-key-saved') {
        return 'Key saved successfully';

    }

    if (type === "preferencesTextareaTranslator") {
        const preferencesTextareaTranslator = {};

        if (!preferencesTextareaTranslator.shortcut) {
            preferencesTextareaTranslator.shortcut = 'Control+Shift+T';
        }
        if (preferencesTextareaTranslator.languages.length === 0) {
            preferencesTextareaTranslator.languages = ['English', 'Ukrainian', 'Russian'];
        }
        if (preferencesTextareaTranslator.prompt === '') {
            preferencesTextareaTranslator.prompt = 'Translate the following text to %lang% language and return only the translation. Text to translate: %text%';
        }
        if (!preferencesTextareaTranslator.selectedLanguage) {
            preferencesTextareaTranslator.selectedLanguage = 'English';
        }

        return preferencesTextareaTranslator;
    }
}