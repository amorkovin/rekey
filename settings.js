import {BrowserWindow, ipcMain} from "electron";
import Store from "electron-store";
import {getDefaultValues} from "./default-values.js";

const store = new Store();

export function createSettingsWindow() {
    let settingsWindow = new BrowserWindow({
        width: 400,
        height: 300,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });

    settingsWindow.loadFile('settings.html'); // Загрузка HTML-страницы для настроек

    settingsWindow.on('close', (event) => {
        event.preventDefault();
        settingsWindow.hide();
    });
}

// Сохранение API-ключа settings.html
ipcMain.on('save-api-key', (event, apiKey) => {
    store.set('openAiApiKey', apiKey); // Сохраняем API-ключ в локальное хранилище
    event.reply('api-key-saved', getDefaultValues('api-key-saved')); // Отправляем сообщение об успешном сохранении
});

// Обрабатываем запрос API-ключа с settings.html
ipcMain.on('request-api-key', (event) => {
    const openAiApiKey = store.get('openAiApiKey', ''); // Получаем API-ключ или пустое значение по умолчанию
    event.reply('send-api-key', openAiApiKey); // Отправляем сохранённый ключ
});