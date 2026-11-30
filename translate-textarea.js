import {BrowserWindow, dialog, globalShortcut, ipcMain} from 'electron';
import path from 'path';
import {fileURLToPath} from "url";
import Store from "electron-store";
import {replacePlaceholderGood, workWithGPT, speakText, stopSpeaking} from "./utils.js";
import {getDefaultValues} from "./default-values.js";
import {resetShortcuts} from "./main.mjs";

let translateWindow = null;
const store = new Store();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EMPTY_PREFERENCES = { shortcut: '', languages: [], prompt: '', selectedLanguage: '' };

// Returns translation-window preferences, seeding the store with defaults when nothing is configured yet.
function getTextareaPreferences() {
    const preferences = store.get('preferencesTextareaTranslator', EMPTY_PREFERENCES);

    if (!preferences.shortcut && !(preferences.languages || []).length && !preferences.prompt) {
        const defaultValues = getDefaultValues('preferencesTextareaTranslator');
        store.set('preferencesTextareaTranslator', defaultValues);
        return defaultValues;
    }

    return preferences;
}

export function prepareForTextAreaTranslation() {
    const shortcut = getTextareaPreferences().shortcut;

    if (!shortcut) {
        return;
    }

    const resultRegShorcut = globalShortcut.register(shortcut, () => {
        openTranslateWindow();
    });

    if (!resultRegShorcut) {
        dialog.showErrorBox(
            'Hotkey Registration Error',
            `Failed to register hotkey combination ${shortcut}`
        );
    }
}

export function showPreferenceTextareaWindow() {
    let preferenceTextareaWindow = new BrowserWindow({
        width: 650,
        height: 650,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });

    preferenceTextareaWindow.loadFile(path.join(__dirname, 'textarea-preference.html'));

    preferenceTextareaWindow.on('close', (event) => {
        event.preventDefault();
        preferenceTextareaWindow.hide();
    });
}

export function openTranslateWindow() {
    if (translateWindow !== null) {
        translateWindow.focus(); // Если окно уже открыто, просто фокусируемся на нем
        return;
    }

    // Создаем новое окно
    translateWindow = new BrowserWindow({
        width: 660,
        height: 650,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });

    // Загружаем HTML файл
    translateWindow.loadFile(path.join(__dirname, 'translate-textarea.html'));

    translateWindow.on('closed', () => {
        translateWindow = null;
    });
}

// IPC handlers are registered once at module load. Registering them inside the
// window-creation functions added a new listener on every window open.

// Загрузка настроек (используется и окном настроек, и окном перевода)
ipcMain.on('load-preferencesTextareaTranslator', (event) => {
    event.reply('load-preferencesTextareaTranslator-reply', getTextareaPreferences());
});

// Сохранение настроек из textarea-preference.html
ipcMain.on('save-preferencesTextareaTranslator', (event, preferencesTextareaTranslator) => {
    const currentPreferences = store.get('preferencesTextareaTranslator', EMPTY_PREFERENCES);

    // The settings form does not send selectedLanguage, so keep the current one
    store.set('preferencesTextareaTranslator', {
        selectedLanguage: currentPreferences.selectedLanguage,
        ...preferencesTextareaTranslator
    });

    resetShortcuts(); // Сбрасываем горячие клавиши

    event.sender.send('preferencesTextareaTranslator-saved');
});

// Запрос на перевод текста
ipcMain.on('translate-textArea', async (event, data) => {
    const apiKey = store.get('openAiApiKey');
    let prompt = getTextareaPreferences().prompt;

    prompt = replacePlaceholderGood(prompt, '%text%', data.text);
    prompt = replacePlaceholderGood(prompt, '%lang%', data.language);

    const res = await workWithGPT(prompt, apiKey);
    event.reply('translate-textarea-reply', res);
});

// Сохранение выбранного языка
ipcMain.on('save-selected-language', (event, selectedLanguage) => {
    const currentPreferences = getTextareaPreferences();
    store.set('preferencesTextareaTranslator', {...currentPreferences, selectedLanguage});
});

// Озвучивание текста
ipcMain.on('speak-text', async (event, data) => {
    const { text, type } = data;

    // Останавливаем предыдущее озвучивание если оно есть
    await stopSpeaking();

    event.sender.send('speech-started', type);

    try {
        const result = await speakText(text);

        if (!result.success) {
            console.error('Ошибка при озвучивании:', result.error);
        }
    } catch (error) {
        console.error('Ошибка при озвучивании текста:', error);
    }

    event.sender.send('speech-finished', type);
});

// Остановка озвучивания
ipcMain.on('stop-speaking', async (event) => {
    await stopSpeaking();
    event.sender.send('speech-stopped');
});
