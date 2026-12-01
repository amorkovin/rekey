import {clipboard, ClipboardItem} from "electron";
import axios from "axios";
import {execFile} from 'child_process';
import {promisify} from 'util';
import {DEFAULT_MODEL} from "./default-values.js";

const execFileAsync = promisify(execFile);

const OPENAI_URL = 'https://api.openai.com/v1';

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

// Returns the model's answer, or an error string (used by the translation window, which shows it as text).
export async function workWithGPT(prompt, apiKey, options) {
    try {
        return await requestGPT(prompt, apiKey, options);
    } catch (error) {
        return 'Translation error: ' + error.message;
    }
}

// Returns the model's answer; throws on failure (used by the hotkey flow so errors are never pasted into the document).
export async function requestGPT(prompt, apiKey, {model = DEFAULT_MODEL, signal} = {}) {
    if (!apiKey) {
        const error = new Error('No OpenAI API key — add one in Settings → General');
        error.code = 'NO_API_KEY';
        throw error;
    }

    const messages = [
        {
            role: 'system',
            content: 'You are a helpful assistant.'
        },
        {
            role: 'user',
            content: prompt,
        }
    ];

    try {
        const response = await axios.post(
            `${OPENAI_URL}/chat/completions`,
            {model, messages},
            {
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json'
                },
                signal
            }
        );

        // Extract response from ChatGPT
        return response.data.choices[0].message.content;
    } catch (error) {
        throw toOpenAiError(error);
    }
}

// Lists model ids available to the key. Also used to check that a key works.
export async function listModels(apiKey) {
    try {
        const response = await axios.get(`${OPENAI_URL}/models`, {
            headers: {'Authorization': `Bearer ${apiKey}`},
            timeout: 15000
        });
        return response.data.data.map(model => model.id);
    } catch (error) {
        throw toOpenAiError(error);
    }
}

// Keeps chat models only: drops embeddings, audio, image, moderation, search and dated snapshots.
export function chatModelsOnly(ids) {
    return ids
        .filter(id => /^(gpt-|o\d|chatgpt-)/.test(id))
        .filter(id => !/(audio|realtime|tts|transcribe|image|search|embedding|moderation|instruct|codex|-\d{4}-\d{2}-\d{2}$)/.test(id))
        .sort();
}

// Adds OpenAI's own error code/message (e.g. insufficient_quota vs rate_limit_exceeded for HTTP 429).
// Never keep the axios error itself around: it carries the Authorization header.
function toOpenAiError(error) {
    if (axios.isCancel(error) || error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED') {
        const canceled = new Error('Canceled');
        canceled.code = 'CANCELED';
        return canceled;
    }

    const apiError = error.response?.data?.error;
    const status = error.response?.status;
    const message = apiError
        ? `${status}${(apiError.code || apiError.type) ? ` (${apiError.code || apiError.type})` : ''}: ${apiError.message || error.message}`
        : error.message;

    const result = new Error(message);
    result.status = status;
    result.apiCode = apiError?.code || apiError?.type;
    return result;
}

// Short human text for an OpenAI/keystroke error, for the progress indicator.
export function shortErrorText(error) {
    if (error?.code === 'NO_API_KEY') return 'Add an OpenAI API key';
    if (error?.status === 401) return 'API key rejected';
    if (error?.apiCode === 'insufficient_quota') return 'OpenAI quota exceeded';
    if (error?.status === 429) return 'Too many requests — try again';
    if (error?.status === 404 || error?.apiCode === 'model_not_found') return 'Model not available';
    if (/1002|not allowed to send keystrokes/i.test(error?.message)) return 'Needs Accessibility access';
    if (/-1743|not authori[sz]ed to send apple events/i.test(error?.message)) return 'Needs Automation access';
    if (!error?.status && /network|ENOTFOUND|ECONN|timeout/i.test(error?.message)) return 'No connection to OpenAI';
    return 'Request failed';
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
