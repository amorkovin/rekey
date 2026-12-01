// Translation window: type or paste text (or bring the selection along with the hotkey), pick a language, translate.
import {app, BrowserWindow, ipcMain, nativeTheme} from 'electron';
import path from 'path';
import {fileURLToPath} from "url";
import {getApiKey, getGeneral, getTranslatorPrefs, setTranslatorPrefs} from "./store.js";
import {getHighlightedText, replacePlaceholderGood, requestGPT, restoreClipboard} from "./utils.js";
import {bus} from "./bus.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let translateWindow = null;
let opening = false;

// grabSelection: copy the frontmost app's selection into the window (when opened with the hotkey)
export async function openTranslateWindow({grabSelection = false} = {}) {
    if (opening) {
        return;
    }

    if (translateWindow && translateWindow.isFocused()) {
        // Already in front: the hotkey just keeps it there
        return;
    }

    opening = true;
    try {
        let text = '';
        if (grabSelection) {
            try {
                const grabbed = await getHighlightedText({copy: true});
                text = grabbed.text;
                // Don't leave the copied selection on the user's clipboard
                if (text) {
                    await restoreClipboard(grabbed.previous);
                }
            } catch (error) {
                // No Accessibility access etc. — the window still opens, just empty
                console.error('Could not copy the selection for the translation window:', error?.message);
            }
        }

        if (translateWindow && !translateWindow.isDestroyed()) {
            if (text) {
                translateWindow.webContents.send('translator-fill', {text, translate: true});
            }
            translateWindow.show();
            translateWindow.focus();
            app.focus({steal: true});
            return;
        }

        translateWindow = new BrowserWindow({
            width: 640,
            height: 560,
            minWidth: 460,
            minHeight: 420,
            show: false,
            titleBarStyle: 'hidden',
            trafficLightPosition: {x: 12, y: 13},
            fullscreenable: false,
            backgroundColor: nativeTheme.shouldUseDarkColors ? '#1F1F21' : '#F2F2F4',
            webPreferences: {
                nodeIntegration: true,
                contextIsolation: false
            }
        });

        translateWindow.loadFile(path.join(__dirname, 'ui', 'translate.html'));
        translateWindow.once('ready-to-show', () => {
            if (text) {
                translateWindow.webContents.send('translator-fill', {text, translate: true});
            }
            translateWindow.show();
            app.focus({steal: true});
        });
        translateWindow.on('closed', () => {
            translateWindow = null;
        });
    } finally {
        opening = false;
    }
}

// IPC handlers are registered once at module load. Registering them inside the
// window-creation functions added a new listener on every window open.

ipcMain.handle('translator:get', () => {
    const prefs = getTranslatorPrefs();
    return {
        languages: prefs.languages,
        selectedLanguage: prefs.selectedLanguage,
        switchPrev: prefs.switchPrev,
        switchNext: prefs.switchNext
    };
});

ipcMain.on('translator:select-language', (event, selectedLanguage) => {
    setTranslatorPrefs({selectedLanguage});
});

// Returns {ok: true, text} or {ok: false, error}
ipcMain.handle('translator:translate', async (event, {text, language}) => {
    let prompt = getTranslatorPrefs().prompt;
    prompt = replacePlaceholderGood(prompt, '%text%', text);
    prompt = replacePlaceholderGood(prompt, '%lang%', language);

    try {
        const result = await requestGPT(prompt, await getApiKey(), {model: getGeneral().model});
        return {ok: true, text: result};
    } catch (error) {
        console.error('Translation failed:', error?.message);
        return {ok: false, error: error.message, code: error.code, status: error.status};
    }
});

// Names the language of the source text ("Detected: Russian"). Runs next to the translation; failures are silent.
ipcMain.handle('translator:detect', async (event, {text}) => {
    const sample = String(text).slice(0, 400);
    const prompt = 'Name the language of the text below in English, one or two words, nothing else.\n\nText: ' + sample;
    try {
        const answer = await requestGPT(prompt, await getApiKey(), {model: getGeneral().model});
        const language = answer.trim().replace(/[.!"'«»]/g, '').split('\n')[0];
        return language.length <= 30 ? language : '';
    } catch {
        return '';
    }
});

ipcMain.on('translator:open-settings', () => {
    bus.emit('open-settings', 'translator');
});
