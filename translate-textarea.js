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

export function prepareForTextAreaTranslation() {
    const shortcut = store.get('preferencesTextareaTranslator', { shortcut: '', languages: [], prompt: '', selectedLanguage: '' }).shortcut;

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

    // Обрабатываем событие сохранения настроек
    ipcMain.on('save-preferencesTextareaTranslator', (event, preferencesTextareaTranslator) => {
        // Сохраняем данные в store
        store.set('preferencesTextareaTranslator', preferencesTextareaTranslator);

        resetShortcuts(); // Сбрасываем горячие клавиши

        // Отправляем сообщение об успешном сохранении настроек
        event.sender.send('preferencesTextareaTranslator-saved');
    });

    // Обрабатываем запрос на загрузку настроек
    ipcMain.on('load-preferencesTextareaTranslator', (event) => {
        let preferencesTextareaTranslator = store.get('preferencesTextareaTranslator', { shortcut: '', languages: [], prompt: '', selectedLanguage: '' });

        if(preferencesTextareaTranslator.shortcut === '' && preferencesTextareaTranslator.languages.length === 0 && preferencesTextareaTranslator.prompt === '') {
            const defaultValues = getDefaultValues('preferencesTextareaTranslator');
            store.set('preferencesTextareaTranslator', defaultValues);
            preferencesTextareaTranslator = store.get('preferencesTextareaTranslator', { shortcut: '', languages: [], prompt: '', selectedLanguage: '' });
        }

        event.reply('load-preferencesTextareaTranslator-reply', preferencesTextareaTranslator);
    });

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

    ipcMain.on('load-preferencesTextareaTranslator', (event) => {
        const preferencesTextareaTranslator = store.get('preferencesTextareaTranslator', { shortcut: '', languages: [], prompt: '', selectedLanguage: '' });
        event.reply('load-preferencesTextareaTranslator-reply', preferencesTextareaTranslator);
    });

    // Обрабатываем запрос на перевод текста
    ipcMain.on('translate-textArea', async (event, data) => {
        const apiKey = store.get('openAiApiKey');
        let prompt = store.get('preferencesTextareaTranslator').prompt;

        prompt = replacePlaceholderGood(prompt, '%text%', data.text);
        prompt = replacePlaceholderGood(prompt, '%lang%', data.language);

        const res = await workWithGPT(prompt, apiKey);
        event.reply('translate-textarea-reply', res);
    });

    // Обрабатываем сохранение выбранного языка
    ipcMain.on('save-selected-language', (event, selectedLanguage) => {
        const currentPreferences = store.get('preferencesTextareaTranslator', { shortcut: '', languages: [], prompt: '', selectedLanguage: '' });
        currentPreferences.selectedLanguage = selectedLanguage;
        store.set('preferencesTextareaTranslator', currentPreferences);
    });

    // Обрабатываем запрос на озвучивание текста
    ipcMain.on('speak-text', async (event, data) => {
        const { text, type } = data;
        
        // Останавливаем предыдущее озвучивание если оно есть
        await stopSpeaking();
        
        // Уведомляем о начале озвучивания
        event.sender.send('speech-started', type);
        
        try {
            // Озвучиваем текст
            const result = await speakText(text);
            
            if (result.success) {
                // Уведомляем о завершении озвучивания
                event.sender.send('speech-finished', type);
            } else {
                console.error('Ошибка при озвучивании:', result.error);
                event.sender.send('speech-finished', type);
            }
        } catch (error) {
            console.error('Ошибка при озвучивании текста:', error);
            event.sender.send('speech-finished', type);
        }
    });

    // Обрабатываем запрос на остановку озвучивания
    ipcMain.on('stop-speaking', async (event) => {
        await stopSpeaking();
        event.sender.send('speech-stopped');
    });


    translateWindow.on('closed', () => {
        translateWindow = null;
    });
}
