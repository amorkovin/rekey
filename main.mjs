import {app, dialog, globalShortcut, ipcMain, shell, systemPreferences} from 'electron';

import {createTray, refreshTrayMenu, setTrayBusy} from './tray.js';
import {registerShortcuts} from './shortcuts.js';
import {showSettings} from './settings.js';
import {showOnboarding} from './onboarding.js';
import {needsOnboarding} from './store.js';
import {bus} from './bus.js';
import './speech.js';

app.on('ready', () => {
    const onboarding = needsOnboarding();

    // Скрываем иконку из Dock (только для macOS)
    if (process.platform === 'darwin') {
        app.dock.hide();

        // Hotkey actions emulate Cmd+X / Cmd+V, which needs Accessibility access.
        // Passing `true` makes macOS show its own prompt and adds the app to the Accessibility list.
        // On the first run the onboarding window asks for it instead.
        if (!onboarding && !systemPreferences.isTrustedAccessibilityClient(false)) {
            systemPreferences.isTrustedAccessibilityClient(true);
        }
    }

    createTray();

    const failures = registerShortcuts();
    if (failures.length) {
        dialog.showErrorBox(
            'Some shortcuts couldn’t be registered',
            failures.map(f => `${f.name}: ${f.shortcut}`).join('\n') +
            '\n\nAnother app may be using them. Pick different ones in Rekey Settings.'
        );
    }

    if (onboarding) {
        showOnboarding();
    }
});

bus.on('settings-changed', () => refreshTrayMenu());
bus.on('busy', busy => setTrayBusy(busy));
bus.on('open-settings', tab => showSettings(tab));

// Links in the windows open in the default browser (https only)
ipcMain.on('open-external', (event, url) => {
    if (typeof url === 'string' && url.startsWith('https://')) {
        shell.openExternal(url);
    }
});

app.on('will-quit', () => {
    // Убираем регистрацию глобальных горячих клавиш
    globalShortcut.unregisterAll();
});

// A menu-bar app keeps running when its windows are closed
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
