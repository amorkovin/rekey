// Stand-in for Electron's ipcRenderer so the windows in ui/ render in a browser with sample data.
(function () {
    const params = new URLSearchParams(location.search);
    const listeners = {};
    // Mirrors PROVIDERS in default-values.js
    const PROVIDERS = [
        {id: 'openai', name: 'OpenAI', defaultModel: 'gpt-4o-mini', models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-nano', 'gpt-4.1-mini', 'gpt-4.1'], keyPlaceholder: 'sk-proj-…', keyUrl: 'https://platform.openai.com/api-keys'},
        {id: 'anthropic', name: 'Anthropic (Claude)', shortName: 'Anthropic', defaultModel: 'claude-haiku-5-5', models: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'], keyPlaceholder: 'sk-ant-…', keyUrl: 'https://console.anthropic.com/settings/keys'},
        {id: 'google', name: 'Google (Gemini)', shortName: 'Google', defaultModel: 'gemini-3.5-flash-lite', models: ['gemini-3.5-flash-lite', 'gemini-3.8-flash'], keyPlaceholder: 'AIza…', keyUrl: 'https://aistudio.google.com/apikey'},
        {id: 'deepseek', name: 'DeepSeek', defaultModel: 'deepseek-flash', models: ['deepseek-flash', 'deepseek-v4-pro'], keyPlaceholder: 'sk-…', keyUrl: 'https://platform.deepseek.com/api_keys'}
    ];
    // ?provider=<id> picks the provider shown in General; only that provider has a saved key in the samples
    let provider = params.get('provider') || 'openai';
    const keyed = provider;
    const providerState = id => {
        const p = PROVIDERS.find(item => item.id === id);
        return {provider: id, model: p.defaultModel, models: p.models, apiKey: id === keyed ? {hasKey: true, last4: 'k3Qa'} : {hasKey: false, last4: ''}};
    };
    const actions = [
        {id: 'a1', name: 'Fix grammar', shortcut: 'Control+Alt+Shift+G', mode: 'replace', enabled: true,
            prompt: 'Fix spelling, grammar and punctuation in the following text. Do not change the style or language. Return only the corrected text. Text: %text%'},
        {id: 'a2', name: 'Simplify', shortcut: 'Control+Alt+Shift+S', mode: 'replace', enabled: true,
            prompt: 'Rewrite the following text in plain, simple language. Keep the meaning and the original language. Return only the rewritten text. Text: %text%'},
        {id: 'a3', name: 'Translate to English', shortcut: 'Control+Alt+Shift+E', mode: 'replace', enabled: true,
            prompt: 'Translate the following text to English language and return only the translation. Text to translate: %text%'},
        {id: 'a4', name: 'Translate to Ukrainian', shortcut: 'Control+Alt+Shift+U', mode: 'replace', enabled: true,
            prompt: 'Translate the following text to Ukrainian language and return only the translation. Text to translate: %text%'},
        {id: 'a5', name: 'Explain', shortcut: 'Control+Alt+Shift+X', mode: 'window', enabled: true,
            prompt: 'Explain the following text in two or three short sentences. Text: %text%'},
        {id: 'a6', name: 'Make it polite', shortcut: 'Control+Alt+Shift+P', mode: 'copy', enabled: false,
            prompt: 'Rewrite the following message so it sounds polite and friendly. Return only the message. Text: %text%'}
    ];
    // ?set=custom: the owner's own setup, used for the "fully flexible" example in the README
    const CHECK_PROMPT = 'Проверь текст, который я тебе передал. Посмотри, есть ли ошибки и напиши, какие ошибки ты обнаружил или напиши, если ошибок нет. А также напиши, если принято данную фразу на английском писать как-то по другому, предложи более правильный вариант.\n\nТекст для проверки:\n%text%';
    if (params.get('set') === 'custom') {
        actions.splice(0, actions.length,
            {id: 'c1', name: 'Translate to Ukrainian', shortcut: 'Control+Alt+Shift+U', mode: 'replace', enabled: true, prompt: actions[3].prompt},
            {id: 'c2', name: 'Translate to English', shortcut: 'Control+Alt+Shift+E', mode: 'replace', enabled: true, prompt: actions[2].prompt},
            {id: 'c3', name: 'Translate to Russian', shortcut: 'Control+Alt+Shift+R', mode: 'replace', enabled: true,
                prompt: 'Translate the following text to Russian language and return only the translation. Text to translate: %text%'},
            {id: 'c4', name: 'Проверка правописания EN', shortcut: 'Control+Alt+Shift+Command+E', mode: 'window', enabled: true, prompt: CHECK_PROMPT});
    }
    const CUSTOM_RESULT = {title: 'Проверка правописания EN',
        text: 'Нашёл две ошибки:\n\n1. «I am agree» → «I agree». Agree — глагол, am перед ним не нужен.\n2. «lets» → «let\'s» (сокращение от let us), нужен апостроф.\n\nИсправленный вариант:\nI agree with you, let\'s discuss it tomorrow.\n\nТак звучит естественнее:\nAgreed — let\'s talk it over tomorrow.'};
    const translator = {
        shortcut: 'Control+Shift+T', languages: ['English', 'Ukrainian', 'Russian', 'German'],
        prompt: 'Translate the following text to %lang% language and return only the translation. Text to translate: %text%',
        selectedLanguage: 'English', switchPrev: 'Command+Left', switchNext: 'Command+Right'
    };
    const replies = {
        'settings:get': () => ({
            general: {provider, showIndicator: true, restoreClipboard: true, playSound: false},
            openAtLogin: true, providers: PROVIDERS, ...providerState(provider), accessibility: true,
            actions, translator, defaultTranslatorPrompt: translator.prompt, failures: []
        }),
        'settings:check-key': id => ({provider: id, status: 'ok', models: providerState(id).models, apiKey: providerState(id).apiKey}),
        'settings:set-provider': id => { provider = id; return {general: {provider: id}, ...providerState(id)}; },
        'settings:set-model': ({provider: id, model}) => ({general: {provider: id}, provider: id, model: model.trim() || PROVIDERS.find(p => p.id === id).defaultModel}),
        'onboarding:set-provider': id => ({apiKey: providerState(id).apiKey}),
        'settings:accessibility': () => true,
        'translator:get': () => translator,
        'translator:detect': () => 'Russian',
        'translator:translate': () => ({ok: true, text: "Hi! Our release call is tomorrow at 10 a.m. — I'll send the link a bit later. Please take a look at the changelog before the meeting."}),
        'result:get': () => params.get('set') === 'custom' ? CUSTOM_RESULT : ({title: 'Explain',
            text: 'An idempotent request can be sent several times and the result is the same as sending it once. That is why clients can safely retry PUT and DELETE after a timeout, but should be careful with POST.'}),
        'onboarding:get': () => ({exampleShortcut: 'Control+Alt+Shift+G', exampleAction: 'Fix grammar', providers: PROVIDERS, provider: 'openai', apiKey: {hasKey: false, last4: ''}, accessibility: false})
    };
    const ipcRenderer = {
        invoke: (channel, arg) => Promise.resolve(replies[channel] ? replies[channel](arg) : {}),
        send: () => {},
        on: (channel, cb) => { (listeners[channel] = listeners[channel] || []).push(cb); }
    };
    window.require = () => ({ipcRenderer});
    window.__fire = (channel, payload) => (listeners[channel] || []).forEach(cb => cb({}, payload));

    // Scripted events: ?fill=1 (translation window), ?state=<json> (indicator)
    window.addEventListener('load', () => setTimeout(() => {
        if (params.get('fill')) {
            window.__fire('translator-fill', {text: 'Привет! Созвон по релизу завтра в 10 утра — ссылку пришлю чуть позже. Посмотрите, пожалуйста, changelog перед встречей.', translate: true});
        }
        if (params.get('state')) window.__fire('indicator-state', JSON.parse(params.get('state')));
        if (params.get('action')) {
            const btn = [...document.querySelectorAll('.option')].find(b => b.textContent.includes(params.get('action')));
            if (btn) btn.click();
        }
        if (params.get('blur')) document.activeElement && document.activeElement.blur();
    }, 50));
})();
