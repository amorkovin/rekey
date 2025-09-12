export function getDefaultValues(type) {
    if (type === 'promptsSettings') {
        return [
            {
                shortcut: 'Control+Shift+Alt+U',
                prompt: 'Переведи следующий текст на украинский язык и верни только перевод. Текст для перевода: %text%'
            },
            {
                shortcut: 'Control+Shift+Alt+E',
                prompt: 'Переведи следующий текст на английский язык и верни только перевод. Текст для перевода: %text%'
            }
        ];
    }

    if (type === 'api-key-saved') {
        return 'Ключ успешно сохранен';

    }

    if (type === "preferencesTextareaTranslator") {
        const preferencesTextareaTranslator = {};

        if (!preferencesTextareaTranslator.shortcut) {
            preferencesTextareaTranslator.shortcut = 'Control+Shift+T';
        }
        if (preferencesTextareaTranslator.languages.length === 0) {
            preferencesTextareaTranslator.languages = ['Английский', 'Украинский', 'Русский'];
        }
        if (preferencesTextareaTranslator.prompt === '') {
            preferencesTextareaTranslator.prompt = 'Переведи следующий текст на %lang% язык и верни только перевод. Текст для перевода: %text%';
        }
        if (!preferencesTextareaTranslator.selectedLanguage) {
            preferencesTextareaTranslator.selectedLanguage = 'Английский';
        }

        return preferencesTextareaTranslator;
    }
}