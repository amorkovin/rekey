import {app, Tray, Menu, globalShortcut, ipcMain, systemPreferences} from 'electron';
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

        // Hotkey translation emulates Cmd+X / Cmd+V, which needs Accessibility access.
        // Passing `true` makes macOS show its own prompt and adds the app to the Accessibility list.
        if (!systemPreferences.isTrustedAccessibilityClient(false)) {
            systemPreferences.isTrustedAccessibilityClient(true);
        }
    }

    // Создаем иконку в системном трее
    tray = new Tray(path.join(__dirname, 'trayTemplate.png')); // Template image: macOS recolors it for light/dark menu bar, @2x picked up automatically

    const contextMenu = Menu.buildFromTemplate([
        {label: 'General Settings', click: () => createSettingsWindow()},
        {label: 'Translation settings', click: () => propmtsSettingWindow()},
        {label: 'Translation Window', click: () => showPreferenceTextareaWindow()},
        {
            label: 'Exit', click: () => {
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