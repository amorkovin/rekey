import {clipboard, globalShortcut, dialog, shell} from "electron";
import path from "path";
import {fileURLToPath} from "url";

import {getHighlightedText, pasteFromClipboard, replacePlaceholder, requestGPT} from "./utils.js";

import Store from 'electron-store';
import {getDefaultValues} from "./default-values.js";

const store = new Store();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ACCESSIBILITY_SETTINGS_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility';
const AUTOMATION_SETTINGS_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_Automation';

export function prepareForTranslateAndChange(tray) {
    let promptsSettings = store.get('promptsSettings', []);

    if (!promptsSettings.length) {
        promptsSettings = getDefaultValues('promptsSettings');
        store.set('promptsSettings', promptsSettings);
    }

    promptsSettings.forEach((item)=>{
        regShortcutAndPrompt(item.shortcut, item.prompt, tray, store).then(r => {});
    });
}

export async function regShortcutAndPrompt(shortcut, prompt, tray, store) {
    const regShortcut = globalShortcut.register(shortcut, async () => {
        tray.setImage(path.join(__dirname, 'trayBusyTemplate.png'));
        try {
            await processAfterShortcut(prompt);
        } catch (error) {
            // Log only the message: the axios error object carries request headers, including the API key
            console.error('Hotkey translation failed:', error?.message);
            await showHotkeyError(error);
        } finally {
            // Always restore the idle icon, even if keystroke emulation or the API call failed
            tray.setImage(path.join(__dirname, 'trayTemplate.png'));
        }
    });

    if (!regShortcut) {
        dialog.showErrorBox(
            'Hotkey Registration Error',
            `Failed to register hotkey combination ${shortcut}`
        );
    }
}

async function processAfterShortcut(prompt) {
    const text = await getHighlightedText();

    if (!text) {
        // Nothing was selected (or the app didn't put anything on the clipboard) — nothing to translate
        return;
    }

    const promptAfterPrepare = replacePlaceholder(prompt, text);
    const apiKey = store.get('openAiApiKey');

    let res;
    try {
        res = await requestGPT(promptAfterPrepare, apiKey);
    } catch (error) {
        // The selection was already cut (Cmd+X) and is still on the clipboard — paste it back so the document is unchanged
        await pasteFromClipboard();
        throw error;
    }

    await showResult(res);
}

async function showResult(res) {
    // Копируем переведённый текст в буфер обмена
    await clipboard.writeText(res); // async since Electron 45 — must finish before Cmd+V

    // Имитируем нажатие Cmd + V для вставки текста
    await pasteFromClipboard();
}

async function showHotkeyError(error) {
    const message = error?.message || String(error);
    let title = 'Translation failed';
    let detail = message;
    let settingsUrl = null;

    if (/1002|not allowed to send keystrokes/i.test(message)) {
        title = 'GPT Translator needs Accessibility access';
        detail = 'To cut the selected text and paste the translation, GPT Translator must be allowed in ' +
            'System Settings → Privacy & Security → Accessibility.\n\n' +
            'If it is already listed, turn it off and on again (or remove it with "−" and add it back) — ' +
            'macOS ties the permission to a specific build.\n\n' + message;
        settingsUrl = ACCESSIBILITY_SETTINGS_URL;
    } else if (/-1743|not authori[sz]ed to send apple events/i.test(message)) {
        title = 'GPT Translator needs permission to control System Events';
        detail = 'Allow GPT Translator → System Events in ' +
            'System Settings → Privacy & Security → Automation.\n\n' + message;
        settingsUrl = AUTOMATION_SETTINGS_URL;
    }

    const buttons = settingsUrl ? ['Open System Settings', 'OK'] : ['OK'];
    const {response} = await dialog.showMessageBox({type: 'error', message: title, detail, buttons, defaultId: 0});

    if (settingsUrl && response === 0) {
        await shell.openExternal(settingsUrl);
    }
}
