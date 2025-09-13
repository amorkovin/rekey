import {clipboard, globalShortcut, dialog} from "electron";
import path from "path";
import {fileURLToPath} from "url";
import robot from 'robotjs';

import {getHighlightedText, replacePlaceholder, workWithGPT} from "./utils.js";

import Store from 'electron-store';
import {getDefaultValues} from "./default-values.js";

const store = new Store();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function prepareForTranslateAndChange(tray) {
    const promptsSettings = store.get('promptsSettings', []);

    if (!promptsSettings.length) {
        const promptsSettings = getDefaultValues('promptsSettings');
        store.set('promptsSettings', promptsSettings);
    }

    promptsSettings.forEach((item)=>{
        regShortcutAndPrompt(item.shortcut, item.prompt, tray, store).then(r => {});
    });
}

export async function regShortcutAndPrompt(shortcut, prompt, tray, store) {
    const regShortcut = globalShortcut.register(shortcut, async () => {
        tray.setImage(path.join(__dirname, 'time-left-tray-16.png'));
        await processAfterShortcut(prompt, store);
        tray.setImage(path.join(__dirname, 'icon-tray-16.png'));
    });

    if (!regShortcut) {
        dialog.showErrorBox(
            'Ошибка регистрации горячих клавиш',
            `Не удалось зарегистрировать сочетание горячих клавиш ${shortcut}`
        );
    }
}

async function processAfterShortcut(prompt) {
    const text = await getHighlightedText();
    const promptAfterPrepare = replacePlaceholder(prompt, text);
    const apiKey = store.get('openAiApiKey');

    const res = await workWithGPT(promptAfterPrepare, apiKey);

    showResult(res);
}

function showResult(res) {
    // Копируем переведённый текст в буфер обмена
    clipboard.writeText(res);

    // Имитируем нажатие Cmd + V для вставки текста
    robot.keyTap('v', ['command']);

}