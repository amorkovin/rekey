import {clipboard} from "electron";
import axios from "axios";
import robot from 'robotjs';


export async function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

export async function getHighlightedText() {
    robot.keyTap('x', ['command']);
    await delay(200);

    const selectedText = clipboard.readText()

    if (!selectedText) {
        return;
    }

    return selectedText;
}

export function replacePlaceholder(str, value) {
    return str.replace(/%text%/g, value);
}

export function replacePlaceholderGood(text, placeholder, value) {
    const placeholderPattern = new RegExp(placeholder, 'g'); // Создаем регулярное выражение для поиска плейсхолдера
    return text.replace(placeholderPattern, value);
}

export async function workWithGPT(prompt, apiKey) {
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

        // Извлекаем ответ, который прислал ChatGPT
        return response.data.choices[0].message.content;
    } catch (error) {
        return 'Ошибка при переводе: ' + error.message ;
    }
}