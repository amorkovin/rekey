// Requests to the AI providers (OpenAI, Anthropic, Google Gemini, DeepSeek).
// Provider names, default models and key links live in default-values.js; the chosen provider,
// models and keys live in store.js.
// Errors are plain `Error`s with `code` (NO_API_KEY / CANCELED), `status` (HTTP), `apiCode`, `provider`.
// Never keep an axios error around: it carries the API key in its request headers.
import axios from 'axios';
import {PROVIDERS, providerName} from './default-values.js';
import {getActiveModel, getApiKey} from './store.js';

const SYSTEM_PROMPT = 'You are a helpful assistant.';
const LIST_TIMEOUT_MS = 15000;
// Anthropic requires a max_tokens value; enough for a few pages of translated text
const ANTHROPIC_MAX_TOKENS = 8192;

const OPENAI_URL = 'https://api.openai.com/v1';
const ANTHROPIC_URL = 'https://api.anthropic.com/v1';
const ANTHROPIC_VERSION = '2023-06-01';
const GOOGLE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const DEEPSEEK_URL = 'https://api.deepseek.com';

// Sends the prompt with the provider and model chosen in Settings → General. Throws on failure.
export async function ask(prompt, {signal} = {}) {
    const {provider, model} = getActiveModel();
    return requestAI({provider, model, prompt, signal, apiKey: await getApiKey(provider)});
}

// Returns the model's answer; throws on failure (so errors are never pasted into the user's document).
export async function requestAI({provider, apiKey, model, prompt, signal}) {
    if (!PROVIDERS[provider]) {
        throw new Error(`Unknown AI provider: ${provider}`);
    }
    if (!apiKey) {
        const error = new Error(`No ${providerName(provider)} API key — add one in Settings → General`);
        error.code = 'NO_API_KEY';
        error.provider = provider;
        throw error;
    }
    model = String(model || PROVIDERS[provider].defaultModel).trim();

    let text;
    try {
        text = await REQUESTS[provider]({apiKey, model, prompt, signal});
    } catch (error) {
        throw toApiError(error, provider);
    }

    if (!text) {
        const error = new Error(`${providerName(provider)} returned an empty answer`);
        error.provider = provider;
        throw error;
    }
    return text;
}

// OpenAI-compatible chat completions (OpenAI, DeepSeek)
async function chatCompletions(url, {apiKey, model, prompt, signal}, extra = {}) {
    const response = await axios.post(
        `${url}/chat/completions`,
        {
            model,
            messages: [
                {role: 'system', content: SYSTEM_PROMPT},
                {role: 'user', content: prompt}
            ],
            ...extra
        },
        {headers: {'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json'}, signal}
    );
    return response.data.choices?.[0]?.message?.content || '';
}

const REQUESTS = {
    openai: options => chatCompletions(OPENAI_URL, options),

    // DeepSeek models think by default, which is slow for short text edits — turn it off
    deepseek: options => chatCompletions(DEEPSEEK_URL, options, {thinking: {type: 'disabled'}}),

    async anthropic({apiKey, model, prompt, signal}) {
        const response = await axios.post(
            `${ANTHROPIC_URL}/messages`,
            {
                model,
                max_tokens: ANTHROPIC_MAX_TOKENS,
                system: SYSTEM_PROMPT,
                messages: [{role: 'user', content: prompt}]
            },
            {headers: anthropicHeaders(apiKey), signal}
        );
        return (response.data.content || [])
            .filter(block => block.type === 'text')
            .map(block => block.text)
            .join('');
    },

    async google({apiKey, model, prompt, signal}) {
        const id = model.replace(/^models\//, '');
        const response = await axios.post(
            `${GOOGLE_URL}/models/${encodeURIComponent(id)}:generateContent`,
            {
                systemInstruction: {parts: [{text: SYSTEM_PROMPT}]},
                contents: [{role: 'user', parts: [{text: prompt}]}]
            },
            {headers: {'x-goog-api-key': apiKey, 'Content-Type': 'application/json'}, signal}
        );
        const data = response.data;
        const candidate = data.candidates?.[0];
        const text = (candidate?.content?.parts || [])
            .filter(part => !part.thought && typeof part.text === 'string')
            .map(part => part.text)
            .join('');
        if (!text) {
            const reason = data.promptFeedback?.blockReason || candidate?.finishReason;
            if (reason && reason !== 'STOP') {
                const error = new Error(`Google returned no answer (${reason})`);
                error.apiCode = reason;
                throw error;
            }
        }
        return text;
    }
};

function anthropicHeaders(apiKey) {
    return {'x-api-key': apiKey, 'anthropic-version': ANTHROPIC_VERSION, 'Content-Type': 'application/json'};
}

// ---------- Model lists (also used to check that a key works) ----------

const MODEL_LISTS = {
    async openai(apiKey) {
        const response = await axios.get(`${OPENAI_URL}/models`, {
            headers: {'Authorization': `Bearer ${apiKey}`},
            timeout: LIST_TIMEOUT_MS
        });
        // Chat models only: drop embeddings, audio, image, moderation, search and dated snapshots
        return response.data.data.map(model => model.id)
            .filter(id => /^(gpt-|o\d|chatgpt-)/.test(id))
            .filter(id => !/(audio|realtime|tts|transcribe|image|search|embedding|moderation|instruct|codex|-\d{4}-\d{2}-\d{2}$)/.test(id))
            .sort();
    },

    async anthropic(apiKey) {
        const response = await axios.get(`${ANTHROPIC_URL}/models?limit=100`, {
            headers: anthropicHeaders(apiKey),
            timeout: LIST_TIMEOUT_MS
        });
        return response.data.data.map(model => model.id); // newest first
    },

    async google(apiKey) {
        const response = await axios.get(`${GOOGLE_URL}/models?pageSize=1000`, {
            headers: {'x-goog-api-key': apiKey},
            timeout: LIST_TIMEOUT_MS
        });
        return (response.data.models || [])
            .filter(model => (model.supportedGenerationMethods || []).includes('generateContent'))
            .map(model => model.name.replace(/^models\//, ''))
            .filter(id => /^gemini-/.test(id))
            .filter(id => !/(embedding|image|tts|audio|live|computer-use|robotics)/.test(id))
            .sort();
    },

    async deepseek(apiKey) {
        const response = await axios.get(`${DEEPSEEK_URL}/models`, {
            headers: {'Authorization': `Bearer ${apiKey}`},
            timeout: LIST_TIMEOUT_MS
        });
        return response.data.data.map(model => model.id).sort();
    }
};

// Lists text model ids available to the key. Throws (e.g. status 401) when the key doesn't work.
export async function listModels(provider, apiKey) {
    try {
        return await MODEL_LISTS[provider](apiKey);
    } catch (error) {
        throw toApiError(error, provider);
    }
}

// ---------- Errors ----------

// Keeps the provider's own error code/message (e.g. insufficient_quota vs rate_limit_exceeded for HTTP 429).
function toApiError(error, provider) {
    if (axios.isCancel(error) || error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED') {
        const canceled = new Error('Canceled');
        canceled.code = 'CANCELED';
        return canceled;
    }

    // OpenAI / DeepSeek: {error: {message, type, code}}; Anthropic: {error: {type, message}};
    // Google: {error: {code: 400, message, status: 'INVALID_ARGUMENT', details: [{reason}]}}
    const data = error.response?.data;
    const apiError = data?.error && typeof data.error === 'object' ? data.error : null;
    let status = error.response?.status;
    const apiCode = (typeof apiError?.code === 'string' && apiError.code) || apiError?.type || apiError?.status || error.apiCode;

    // Google answers an invalid key with 400 API_KEY_INVALID — treat it like everyone else's 401
    if ((apiError?.details || []).some(detail => detail?.reason === 'API_KEY_INVALID')) {
        status = 401;
    }

    const message = apiError
        ? `${status}${apiCode ? ` (${apiCode})` : ''}: ${apiError.message || error.message}`
        : error.message;

    const result = new Error(message);
    result.status = status;
    result.apiCode = apiCode;
    result.provider = provider;
    return result;
}

export function isKeyError(error) {
    return error?.code === 'NO_API_KEY' || error?.status === 401;
}

export function isModelError(error) {
    return error?.status === 404 || /model_not_found|not_found_error|model not exist|model .*not (found|supported)/i.test(`${error?.apiCode} ${error?.message}`);
}

// Short human text for an AI/keystroke error, for the progress indicator.
export function shortErrorText(error) {
    const name = providerName(error?.provider);
    if (error?.code === 'NO_API_KEY') return `Add your ${name} API key`;
    if (error?.status === 401) return 'API key rejected';
    if (error?.status === 402 || /insufficient_quota|insufficient balance|credit balance/i.test(`${error?.apiCode} ${error?.message}`)) {
        return `${name}: out of credit`;
    }
    if (error?.status === 429) return 'Too many requests — try again';
    if (isModelError(error)) return 'Model not available';
    if (error?.status === 529 || error?.status === 503) return `${name} is overloaded — try again`;
    if (/1002|not allowed to send keystrokes/i.test(error?.message)) return 'Needs Accessibility access';
    if (/-1743|not authori[sz]ed to send apple events/i.test(error?.message)) return 'Needs Automation access';
    if (!error?.status && /network|ENOTFOUND|ECONN|timeout/i.test(error?.message)) return `No connection to ${name}`;
    return 'Request failed';
}
