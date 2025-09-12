import axios from 'axios';

// Функция для перевода текста с использованием ChatGPT API
export async function translateText(text, apiKey, lang) {
    const apiUrl = 'https://api.openai.com/v1/chat/completions';
    const countWords  = text.trim().split(/\s+/).length;
    let messages = [
        {
            role: 'system',
            content: 'You are a helpful assistant that translates text.'
        },
        {
            role: 'user',
            content: `Переведи следующий текст на ${lang} язык и верни только перевод. Текс для перевода: ${text}`,
        }
    ];

    if (!countWords) {
        return 'Буфер обмена пуст';
    }
    if (countWords == 1) {
        messages = [
            {
                role: 'system',
                content: 'You are a helpful assistant that translates text.'
            },
            {
                role: 'user',
                content: `Дай несколько возможных вариантов перевода слова ${text} на ${lang} язык, как это было бы показано в двуязычном словаре. Укажи значения слова в зависимости от контекста, и если есть синонимы, тоже их укажи.`,
            }
        ];
    }

    try {
        const response = await axios.post(
            apiUrl,
            {
                model: 'gpt-3.5-turbo', // или используйте другую модель, если нужно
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

export async function spellCheck(text, apiKey, lang) {
    const apiUrl = 'https://api.openai.com/v1/chat/completions';
    const countWords  = text.trim().split(/\s+/).length;

    let messages = [
        {
            role: 'system',
            content: 'Вы — полезный ассистент, который проверяет текст на орфографические, пунктуационные и грамматические ошибки.'
        },
        {
            role: 'user',
            content: `В случае обнаружения ошибок в орфографии, пунктуации или грамматике – опиши, в чем заключаются найденные ошибки и отдельно ниже напиши исправленный вариант. Текс для проверки: ${text}`,
        }
    ];

    if (countWords == 1) {
        messages = [
            {
                role: 'system',
                content: 'Вы — полезный ассистент, который проверяет текст на орфографические, пунктуационные и грамматические ошибки на русском языке.'
            },
            {
                role: 'user',
                content: `Проверь правописание слова ${text}. Если есть ошибка в его написании – сообщи об этом и напиши, как данное слово необходимо писать правильно.`,
            }
        ];
    }

    if (!countWords) {
        return 'Буфер обмена пуст';
    }

    try {
        const response = await axios.post(
            apiUrl,
            {
                model: 'gpt-3.5-turbo', // или используйте другую модель, если нужно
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
        return 'Ошибка при переводе: ' + error.message;
    }
}
