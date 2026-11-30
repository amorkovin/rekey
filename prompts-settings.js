import {BrowserWindow, ipcMain} from "electron";
import Store from 'electron-store';
import {resetShortcuts} from "./main.mjs";

const store = new Store();

export function propmtsSettingWindow() {
    let promptsSettingsWindow = new BrowserWindow({
        width: 1000,
        height: 500,
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });

    promptsSettingsWindow.loadFile('prompts-settings.html'); // Загрузка HTML-страницы для настроек

    promptsSettingsWindow.on('closed', () => {
        promptsSettingsWindow = null;
    });
}

// IPC handlers are registered once at module load, not on every window open.

// Запрос на получение сохраненных настроек
ipcMain.on('request-prompts-settings', (event) => {
    const savedSettings = store.get('promptsSettings', []);
    event.sender.send('load-prompts-settings', savedSettings);
});

// Сохранение настроек из prompts-settings.html
ipcMain.on('save-prompts-settings', (event, settings) => {
    store.set('promptsSettings', settings);
    resetShortcuts(); // Сбрасываем горячие клавиши
});
