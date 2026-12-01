// Stand-in for Electron's ipcRenderer so the windows in ui/ render in a browser with sample data.
(function () {
    const params = new URLSearchParams(location.search);
    const listeners = {};
    const MODELS = ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-nano', 'gpt-4.1-mini', 'gpt-4.1'];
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
    const translator = {
        shortcut: 'Control+Shift+T', languages: ['English', 'Ukrainian', 'Russian', 'German'],
        prompt: 'Translate the following text to %lang% language and return only the translation. Text to translate: %text%',
        selectedLanguage: 'English', switchPrev: 'Command+Left', switchNext: 'Command+Right'
    };
    const replies = {
        'settings:get': () => ({
            general: {model: 'gpt-4o-mini', showIndicator: true, restoreClipboard: true, playSound: false},
            openAtLogin: true, apiKey: {hasKey: true, last4: 'k3Qa'}, models: MODELS, accessibility: true,
            actions, translator, defaultTranslatorPrompt: translator.prompt, failures: []
        }),
        'settings:check-key': () => ({status: 'ok', models: MODELS}),
        'settings:accessibility': () => true,
        'translator:get': () => translator,
        'translator:detect': () => 'Russian',
        'translator:translate': () => ({ok: true, text: "Hi! Our release call is tomorrow at 10 a.m. — I'll send the link a bit later. Please take a look at the changelog before the meeting."}),
        'result:get': () => ({title: 'Explain',
            text: 'An idempotent request can be sent several times and the result is the same as sending it once. That is why clients can safely retry PUT and DELETE after a timeout, but should be careful with POST.'}),
        'onboarding:get': () => ({exampleShortcut: 'Control+Alt+Shift+G', exampleAction: 'Fix grammar', apiKey: {hasKey: false, last4: ''}, accessibility: false})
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
