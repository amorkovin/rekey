import {clipboard} from "electron";
import axios from "axios";
import { exec, execFile } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);


export async function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

export async function getHighlightedText() {
    // Clear the clipboard first so that "nothing selected" is detectable instead of
    // silently translating whatever was on the clipboard before.
    // NB: since Electron 45 clipboard.readText()/writeText() return Promises — always await them.
    const previousClipboard = await clipboard.readText();
    clipboard.clear();

    try {
        await delay(800);
        await pressMacShortcut('x', ['command down']);
        await delay(200);
    } catch (error) {
        await clipboard.writeText(previousClipboard);
        throw error;
    }

    const selectedText = await clipboard.readText();

    if (!selectedText) {
        await clipboard.writeText(previousClipboard);
        return;
    }

    return selectedText;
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
    return str.replace(/%text%/g, value);
}

export function replacePlaceholderGood(text, placeholder, value) {
    const placeholderPattern = new RegExp(placeholder, 'g'); // Создаем регулярное выражение для поиска плейсхолдера
    return text.replace(placeholderPattern, value);
}

// Returns the model's answer, or an error string (used by the translation window, which shows it as text).
export async function workWithGPT(prompt, apiKey) {
    try {
        return await requestGPT(prompt, apiKey);
    } catch (error) {
        return 'Translation error: ' + error.message;
    }
}

// Returns the model's answer; throws on failure (used by the hotkey flow so errors are never pasted into the document).
export async function requestGPT(prompt, apiKey) {
    const apiUrl = 'https://api.openai.com/v1/chat/completions';
    let messages = [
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
            apiUrl,
            {
                model: 'gpt-4o-mini', // или используйте другую модель, если нужно
                messages: messages
            },
            {
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        // Extract response from ChatGPT
        return response.data.choices[0].message.content;
    } catch (error) {
        throw new Error(formatOpenAiError(error), {cause: error});
    }
}

// Adds OpenAI's own error code/message (e.g. insufficient_quota vs rate_limit_exceeded for HTTP 429)
function formatOpenAiError(error) {
    const apiError = error.response?.data?.error;
    if (!apiError) {
        return error.message;
    }

    const status = error.response.status;
    const code = apiError.code || apiError.type;
    return `${status}${code ? ` (${code})` : ''}: ${apiError.message || error.message}`;
}

// Функция для озвучивания текста с использованием встроенных возможностей macOS
export async function speakText(text, options = {}) {
    try {
        // Экранируем специальные символы для командной строки
        const escapedText = text.replace(/"/g, '\\"').replace(/'/g, "\\'");
        
        // Базовые параметры для команды say
        let sayCommand = `say "${escapedText}"`;
        
        // Добавляем дополнительные параметры если они переданы
        if (options.voice) {
            sayCommand += ` -v "${options.voice}"`;
        }
        
        if (options.rate) {
            sayCommand += ` -r ${options.rate}`;
        }
        
        if (options.pitch) {
            sayCommand += ` -p ${options.pitch}`;
        }
        
        // Выполняем команду say
        await execAsync(sayCommand);
        
        return { success: true };
    } catch (error) {
        console.error('Ошибка при озвучивании текста:', error);
        return { success: false, error: error.message };
    }
}

// Функция для получения доступных голосов
export async function getAvailableVoices() {
    try {
        const { stdout } = await execAsync('say -v ?');
        const voices = stdout.split('\n')
            .filter(line => line.trim() && line.includes('#'))
            .map(line => {
                const parts = line.split('#');
                if (parts.length >= 2) {
                    return {
                        name: parts[0].trim(),
                        language: parts[1].trim()
                    };
                }
                return null;
            })
            .filter(voice => voice !== null);
        
        return voices;
    } catch (error) {
        console.error('Ошибка при получении списка голосов:', error);
        return [];
    }
}

// Функция для остановки текущего озвучивания
export async function stopSpeaking() {
    try {
        await execAsync('killall say');
        return { success: true };
    } catch (error) {
        // Команда может завершиться с ошибкой если нет активных процессов say
        return { success: true };
    }
}
