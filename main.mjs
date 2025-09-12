import {app, Tray, Menu, globalShortcut, ipcMain} from 'electron';
import path from 'path';
import {fileURLToPath} from 'url';

import {propmtsSettingWindow} from './prompts-settings.js'
import {prepareForTranslateAndChange} from './shortcut-prompt.js'
import {prepareForTextAreaTranslation, showPreferenceTextareaWindow} from './translate-textarea.js'
import {createSettingsWindow} from "./settings.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let tray = null;

app.on('ready', () => {
    // Скрываем иконку из Dock (только для macOS)
    if (process.platform === 'darwin') {
        app.dock.hide();
    }

    // Создаем иконку в системном трее
    tray = new Tray(path.join(__dirname, 'icon.png')); // Замените на путь к вашей иконке

    const contextMenu = Menu.buildFromTemplate([
        {label: 'Общие настройки', click: () => createSettingsWindow()},
        {label: 'Пропмты', click: () => propmtsSettingWindow()},
        {label: 'Окно переводчика', click: () => showPreferenceTextareaWindow()},
        {
            label: 'Выход', click: () => {
                app.exit();
            }
        }
    ]);

    tray.setToolTip('GPT Translator');
    tray.setContextMenu(contextMenu);

    prepareForTranslateAndChange(tray);
    prepareForTextAreaTranslation();
});

app.on('will-quit', () => {
    // Убираем регистрацию глобальных горячих клавиш
    globalShortcut.unregisterAll();
});

// Обработка события window-all-closed
app.on('window-all-closed', () => {
    // На macOS приложения обычно остаются открытыми даже после закрытия всех окон
    if (process.platform !== 'darwin') {
        app.quit();  // Завершаем приложение на других платформах
    }
});

ipcMain.on('update-tray-icon', (event, iconName) => {
    tray.setImage(path.join(__dirname, iconName));
});

export function resetShortcuts() {
    globalShortcut.unregisterAll();
    prepareForTranslateAndChange(tray);
    prepareForTextAreaTranslation();
}