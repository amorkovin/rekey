import {clipboard, ClipboardItem} from "electron";
import {execFile} from 'child_process';
import {promisify} from 'util';

const execFileAsync = promisify(execFile);

export async function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Copies the current selection of the frontmost app via an emulated Cmd+X (or Cmd+C when `copy` is set).
// Returns the selected text ('' when nothing was selected) and a snapshot of the clipboard taken before.
// NB: since Electron 45 the clipboard API is async — always await it.
export async function getHighlightedText({copy = false} = {}) {
    const previous = await snapshotClipboard();
    // Clear the clipboard first so that "nothing selected" is detectable instead of
    // silently using whatever was on the clipboard before.
    clipboard.clear();

    try {
        // Let the user release the hotkey's modifiers first (see CLAUDE.md before changing)
        await delay(800);
        await pressMacShortcut(copy ? 'c' : 'x', ['command down']);
        await delay(200);
    } catch (error) {
        await restoreClipboard(previous);
        throw error;
    }

    const text = await clipboard.readText();

    if (!text) {
        await restoreClipboard(previous);
        return {text: '', previous};
    }

    return {text, previous};
}

// Reads every format on the clipboard (text, rich text, images…) so it can be put back later.
export async function snapshotClipboard() {
    try {
        const items = await clipboard.read();
        const copies = [];
        for (const item of items) {
            const data = {};
            for (const type of item.types) {
                try {
                    data[type] = await item.getType(type);
                } catch {
                    // Skip formats that can't be read
                }
            }
            if (Object.keys(data).length) {
                copies.push(new ClipboardItem(data));
            }
        }
        return {items: copies, text: await clipboard.readText()};
    } catch (error) {
        console.error('Could not read the clipboard:', error?.message);
        return {items: [], text: await clipboard.readText().catch(() => '')};
    }
}

export async function restoreClipboard(snapshot) {
    if (!snapshot) {
        return;
    }
    try {
        if (snapshot.items?.length) {
            await clipboard.write(snapshot.items);
            return;
        }
    } catch (error) {
        console.error('Could not restore the clipboard:', error?.message);
    }
    if (snapshot.text) {
        await clipboard.writeText(snapshot.text);
    } else {
        clipboard.clear();
    }
}

export async function pasteFromClipboard() {
    await pressMacShortcut('v', ['command down']);
}

async function pressMacShortcut(key, modifiers = []) {
    const modifiersClause = modifiers.length ? ` using {${modifiers.join(', ')}}` : '';
    // Use physical key codes for hotkeys so behavior does not depend on current keyboard layout.
    const keyCodeByLetter = {
        x: 7,
        c: 8,
        v: 9,
        a: 0,
        z: 6,
        y: 16
    };
    const normalizedKey = String(key).toLowerCase();
    const keyCode = keyCodeByLetter[normalizedKey];
    const script = Number.isInteger(keyCode)
        ? `tell application "System Events" to key code ${keyCode}${modifiersClause}`
        : `tell application "System Events" to keystroke "${key}"${modifiersClause}`;
    try {
        await execFileAsync('osascript', ['-e', script]);
    } catch (error) {
        // Surface osascript's own message, e.g. "osascript is not allowed to send keystrokes. (1002)"
        const message = (error.stderr || error.message || '').trim();
        throw new Error(message, {cause: error});
    }
}

export function replacePlaceholder(str, value) {
    // A function replacement keeps "$&", "$1"… in the selected text literal
    return str.replace(/%text%/g, () => value);
}

export function replacePlaceholderGood(text, placeholder, value) {
    const placeholderPattern = new RegExp(placeholder, 'g'); // Создаем регулярное выражение для поиска плейсхолдера
    return text.replace(placeholderPattern, () => value);
}

export function playDoneSound() {
    execFile('afplay', ['/System/Library/Sounds/Glass.aiff'], () => {});
}

// Reads text aloud with the built-in macOS `say`. The text goes through stdin, so no shell or option parsing touches it.
export function speakText(text, options = {}) {
    const args = [];
    if (options.voice) args.push('-v', options.voice);
    if (options.rate) args.push('-r', String(options.rate));

    return new Promise(resolve => {
        const child = execFile('say', args, error => {
            // `say` also exits with an error when stopped with killall — not a real failure
            resolve(error ? {success: false, error: error.message} : {success: true});
        });
        child.stdin.end(text);
    });
}

// Функция для остановки текущего озвучивания
export async function stopSpeaking() {
    try {
        await execFileAsync('killall', ['say']);
    } catch {
        // Нет активных процессов say
    }
    return {success: true};
}
