// Hotkey flow: take the selected text, send it to OpenAI with the action's prompt,
// then replace the selection / copy the answer / show it in a window (the action's result mode).
import {clipboard, dialog, globalShortcut, shell} from "electron";

import {
    delay, getHighlightedText, pasteFromClipboard, playDoneSound, replacePlaceholder,
    requestGPT, restoreClipboard, shortErrorText
} from "./utils.js";
import {getActions, getApiKey, getGeneral} from "./store.js";
import {hideIndicator, showIndicator} from "./indicator.js";
import {showResultWindow} from "./result-window.js";
import {bus} from "./bus.js";

export const ACCESSIBILITY_SETTINGS_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility';
const AUTOMATION_SETTINGS_URL = 'x-apple.systempreferences:com.apple.preference.security?Privacy_Automation';

// The target app reads the clipboard some time after the emulated Cmd+V; restoring it earlier
// would paste the old content instead of the result.
const RESTORE_CLIPBOARD_DELAY_MS = 600;

let running = null;

export function isActionRunning() {
    return running !== null;
}

export async function runAction(actionId) {
    if (running) {
        // One request at a time: a second hotkey press while working is ignored
        return;
    }

    const action = getActions().find(item => item.id === actionId);
    if (!action) {
        return;
    }

    const general = getGeneral();
    const replace = action.mode === 'replace';
    const controller = new AbortController();
    running = {controller};
    bus.emit('busy', true);

    const onEscape = () => controller.abort();
    let escapeRegistered = false;
    const releaseEscape = () => {
        if (escapeRegistered) {
            globalShortcut.unregister('Escape');
            escapeRegistered = false;
        }
    };

    // In replace mode the selection is cut out of the document until the result is pasted
    let cut = false;
    let previousClipboard = null;

    await showIndicator({kind: 'working', label: action.name, hint: 'esc to cancel'});
    try {
        escapeRegistered = globalShortcut.register('Escape', onEscape);
    } catch {
        escapeRegistered = false;
    }

    try {
        // Replace mode cuts the selection (the paste then replaces it); other modes only copy it
        const grabbed = await getHighlightedText({copy: !replace});
        previousClipboard = grabbed.previous;

        if (!grabbed.text) {
            releaseEscape();
            if (!controller.signal.aborted) {
                await showIndicator({kind: 'empty', label: 'Select some text first'});
            } else {
                hideIndicator();
            }
            return;
        }

        cut = replace;
        if (!replace) {
            // The copied selection isn't needed on the clipboard any more
            await restoreClipboard(previousClipboard);
        }

        if (controller.signal.aborted) {
            const canceled = new Error('Canceled');
            canceled.code = 'CANCELED';
            throw canceled;
        }

        const apiKey = await getApiKey();
        const prompt = replacePlaceholder(action.prompt, grabbed.text);
        const result = await requestGPT(prompt, apiKey, {model: general.model, signal: controller.signal});
        releaseEscape();

        if (replace) {
            await clipboard.writeText(result); // must finish before Cmd+V
            await pasteFromClipboard();
            cut = false;
            await showIndicator({kind: 'done', label: 'Replaced', hint: '⌘Z to undo'});
            if (general.restoreClipboard) {
                await delay(RESTORE_CLIPBOARD_DELAY_MS);
                await restoreClipboard(previousClipboard);
            }
        } else if (action.mode === 'copy') {
            await clipboard.writeText(result);
            await showIndicator({kind: 'copied', label: 'Copied to clipboard'});
        } else {
            hideIndicator();
            showResultWindow({title: action.name, text: result});
        }

        if (general.playSound) {
            playDoneSound();
        }
    } catch (error) {
        releaseEscape();

        if (cut) {
            // The selection was cut and is still on the clipboard — paste it back so the document is unchanged
            try {
                await pasteFromClipboard();
                if (general.restoreClipboard) {
                    await delay(RESTORE_CLIPBOARD_DELAY_MS);
                    await restoreClipboard(previousClipboard);
                }
            } catch (pasteError) {
                console.error('Could not paste the original text back:', pasteError?.message);
            }
        }

        if (error?.code === 'CANCELED') {
            hideIndicator();
            return;
        }

        // Log only the message: never the raw axios error (it carries the API key)
        console.error('Hotkey request failed:', error?.message);
        await reportError(error);
    } finally {
        releaseEscape();
        running = null;
        bus.emit('busy', false);
    }
}

async function reportError(error) {
    const isPermission = /1002|not allowed to send keystrokes|-1743|not authori[sz]ed to send apple events/i.test(error?.message || '');
    const isKeyProblem = error?.code === 'NO_API_KEY' || error?.status === 401;
    const isModelProblem = error?.status === 404 || error?.apiCode === 'model_not_found';

    let button = 'Details';
    let onClick = () => showHotkeyError(error);
    if (isKeyProblem || isModelProblem) {
        button = 'Settings';
        onClick = () => bus.emit('open-settings', 'general');
    } else if (isPermission) {
        button = 'Fix';
    }

    const shown = await showIndicator({kind: 'error', label: shortErrorText(error), button, onClick});
    if (!shown) {
        // Indicator turned off in Settings — fall back to a dialog
        await showHotkeyError(error);
    }
}

export async function showHotkeyError(error) {
    const message = error?.message || String(error);
    let title = 'Rekey request failed';
    let detail = message;
    let settingsUrl = null;
    let openRekeySettings = false;

    if (/1002|not allowed to send keystrokes/i.test(message)) {
        title = 'Rekey needs Accessibility access';
        detail = 'To read the selected text and paste the result, Rekey must be allowed in ' +
            'System Settings → Privacy & Security → Accessibility.\n\n' +
            'If it is already listed, turn it off and on again (or remove it with "−" and add it back) — ' +
            'macOS ties the permission to a specific build.\n\n' + message;
        settingsUrl = ACCESSIBILITY_SETTINGS_URL;
    } else if (/-1743|not authori[sz]ed to send apple events/i.test(message)) {
        title = 'Rekey needs permission to control System Events';
        detail = 'Allow Rekey → System Events in ' +
            'System Settings → Privacy & Security → Automation.\n\n' + message;
        settingsUrl = AUTOMATION_SETTINGS_URL;
    } else if (error?.code === 'NO_API_KEY' || error?.status === 401) {
        title = error?.code === 'NO_API_KEY' ? 'Add your OpenAI API key' : 'OpenAI rejected the API key';
        openRekeySettings = true;
    }

    const buttons = settingsUrl ? ['Open System Settings', 'OK'] : openRekeySettings ? ['Open Settings', 'OK'] : ['OK'];
    const {response} = await dialog.showMessageBox({type: 'error', message: title, detail, buttons, defaultId: 0});

    if (response === 0 && settingsUrl) {
        await shell.openExternal(settingsUrl);
    } else if (response === 0 && openRekeySettings) {
        bus.emit('open-settings', 'general');
    }
}
