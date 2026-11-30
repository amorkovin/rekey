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
        return {
            shortcut: 'Control+Shift+T',
            languages: ['English', 'Ukrainian', 'Russian'],
            prompt: 'Translate the following text to %lang% language and return only the translation. Text to translate: %text%',
            selectedLanguage: 'English'
        };
    }
}
