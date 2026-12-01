// Settings window renderer. Every change is sent to the main process right away (no Save button).
const {ipcRenderer} = require('electron');
const {el, keyCaps, acceleratorFromEvent, acceleratorSymbols, acceleratorLabel, normalizeAccelerator, debounce} = Rekey;

const $ = id => document.getElementById(id);

const TAB_TITLES = {general: 'General', actions: 'Actions', translator: 'Translator'};

let data = null;          // snapshot from 'settings:get'
let actions = [];
let selectedAction = 0;
let languages = [];
let selectedLang = 0;
let failures = [];

const SVG_CHECK = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const SVG_WARN = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/></svg>';
const SVG_CROSS = '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const SVG_GRIP = '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><circle cx="8" cy="5" r="2"/><circle cx="16" cy="5" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="19" r="2"/><circle cx="16" cy="19" r="2"/></svg>';

function setStatus(node, kind, text, icon) {
    node.className = 'status ' + kind;
    node.innerHTML = icon || '';
    node.appendChild(document.createTextNode(text));
}

// ================= Tabs =================

function selectTab(tab) {
    if (!TAB_TITLES[tab]) tab = 'general';
    document.querySelectorAll('.tab').forEach(button => {
        const on = button.dataset.tab === tab;
        button.setAttribute('aria-selected', on ? 'true' : 'false');
        button.tabIndex = on ? 0 : -1;
    });
    Object.keys(TAB_TITLES).forEach(name => { $('panel-' + name).hidden = name !== tab; });
    $('windowTitle').textContent = TAB_TITLES[tab];
    document.title = TAB_TITLES[tab];
    if (tab === 'general') refreshAccessibility();
}

document.querySelectorAll('.tab').forEach(button => {
    button.addEventListener('click', () => selectTab(button.dataset.tab));
});
document.querySelector('.tabs').addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const tabs = [...document.querySelectorAll('.tab')];
    const index = tabs.findIndex(t => t.getAttribute('aria-selected') === 'true');
    const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    selectTab(next.dataset.tab);
    next.focus();
});
ipcRenderer.on('settings-tab', (event, tab) => selectTab(tab));

// ================= Shortcut recorder =================

// A field that records a key combination. While recording, the app's global shortcuts are suspended.
function createRecorder(container, {labelledBy, narrow, onChange}) {
    const root = el('div', {class: 'recorder' + (narrow ? ' narrow' : '')});
    const button = el('button', {class: 'rec-button', type: 'button', 'aria-labelledby': labelledBy});
    const clear = el('button', {class: 'rec-clear', type: 'button', 'aria-label': 'Clear shortcut', title: 'Clear shortcut'});
    clear.innerHTML = '<svg aria-hidden="true" width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    root.append(button, clear);
    container.textContent = '';
    container.appendChild(root);

    let value = '';
    let recording = false;

    function show(content) {
        button.textContent = '';
        if (typeof content === 'string') {
            button.appendChild(el('span', {text: content}));
        } else {
            button.appendChild(content);
        }
    }

    function render() {
        root.classList.toggle('recording', recording);
        clear.disabled = !value || recording;
        if (recording) {
            show('Type shortcut…');
        } else if (value) {
            show(keyCaps(value));
        } else {
            show('Click to record shortcut');
        }
        button.setAttribute('aria-description', recording ? 'Recording. Press a key combination, or Escape to cancel' : 'Shortcut: ' + acceleratorLabel(value));
    }

    function start() {
        if (recording) return;
        recording = true;
        ipcRenderer.send('settings:suspend-shortcuts');
        window.addEventListener('keydown', onKey, true);
        render();
    }

    async function stop(newValue) {
        if (!recording) return;
        recording = false;
        window.removeEventListener('keydown', onKey, true);
        await ipcRenderer.invoke('settings:resume-shortcuts');
        render();
        if (newValue !== undefined && newValue !== value) {
            const accepted = await onChange(newValue);
            if (accepted !== false) {
                value = newValue;
            }
            render();
        }
    }

    function onKey(event) {
        event.preventDefault();
        event.stopPropagation();
        const plain = !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey;
        if (plain && event.key === 'Escape') {
            stop();
            return;
        }
        if (plain && (event.key === 'Backspace' || event.key === 'Delete')) {
            stop('');
            return;
        }
        if (event.key === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) {
            stop();
            return;
        }
        const result = acceleratorFromEvent(event);
        if (result.accelerator) {
            stop(result.accelerator);
        } else if (result.error) {
            show(el('span', {class: 'warning-text', text: result.error}));
        } else if (result.partial && result.partial.length) {
            const caps = el('span', {class: 'keys'}, result.partial.map(s => el('span', {class: 'kbd', text: s})));
            caps.appendChild(el('span', {text: ' …'}));
            show(caps);
        }
    }

    button.addEventListener('click', () => (recording ? stop() : start()));
    button.addEventListener('blur', () => stop());
    clear.addEventListener('click', async () => {
        const accepted = await onChange('');
        if (accepted !== false) value = '';
        render();
    });

    render();

    return {
        set(newValue) {
            value = newValue || '';
            render();
        },
        setProblem(on) {
            root.classList.toggle('problem', !!on);
        }
    };
}

// Who already uses this shortcut (inside Rekey)? `except` is the id of the one being changed:
// an action id, 'translator', 'switchPrev' or 'switchNext'.
function shortcutOwner(accelerator, except) {
    const wanted = normalizeAccelerator(accelerator);
    if (!wanted) return null;
    const action = actions.find(a => a.id !== except && normalizeAccelerator(a.shortcut) === wanted);
    if (action) return '“' + action.name + '”';
    const others = {
        translator: 'the translation window shortcut',
        switchPrev: 'Previous language',
        switchNext: 'Next language'
    };
    for (const [id, label] of Object.entries(others)) {
        if (id !== except && normalizeAccelerator(data.translator[id === 'translator' ? 'shortcut' : id]) === wanted) {
            return label;
        }
    }
    return null;
}

function failureFor(id) {
    return failures.find(f => f.id === id);
}

function symbolsText(accelerator) {
    return acceleratorSymbols(accelerator).join('');
}

// ================= General =================

function currentProvider() {
    return data.providers.find(p => p.id === data.provider);
}

function renderKeyStatus(check) {
    const node = $('keyStatus');
    if (check === 'checking') return setStatus(node, 'muted', 'Checking…');
    switch (check.status) {
        case 'ok': return setStatus(node, 'ok', 'Connected', SVG_CHECK);
        case 'invalid': return setStatus(node, 'bad', check.message || 'Key rejected', SVG_CROSS);
        case 'error': return setStatus(node, 'warn', check.message || 'Couldn’t reach the provider', SVG_WARN);
        default: return setStatus(node, 'muted', 'Not set');
    }
}

function renderKeyField() {
    const {apiKey} = data;
    const provider = currentProvider();
    const input = $('apiKey');
    input.value = '';
    input.placeholder = apiKey.hasKey ? '••••••••••••' + apiKey.last4 : provider.keyPlaceholder;
    input.setAttribute('aria-description', apiKey.hasKey ? 'A key ending in ' + apiKey.last4 + ' is saved. Type a new key to replace it.' : 'No key saved');
    $('keyLink').href = provider.keyUrl;
    $('keyLink').textContent = 'Get an API key from ' + (provider.shortName || provider.name);
}

function renderModel() {
    const provider = currentProvider();
    $('model').value = data.model;
    $('model').placeholder = provider.defaultModel;
    const list = $('modelList');
    list.textContent = '';
    data.models.forEach(id => list.appendChild(el('option', {value: id})));
    $('modelHint').textContent = data.model === provider.defaultModel
        ? 'Default model for ' + provider.name + '. Type another model id to use it.'
        : 'Default for ' + provider.name + ': ' + provider.defaultModel + '. Clear the field to go back to it.';
    $('modelNote').textContent = 'Uses the model from General (' + data.model + ')';
}

// Fills the General tab for data.provider and checks its key in the background
function renderProvider() {
    $('provider').value = data.provider;
    renderKeyField();
    renderModel();

    if (!data.apiKey.hasKey) {
        renderKeyStatus({status: 'none'});
        return;
    }
    renderKeyStatus('checking');
    const provider = data.provider;
    ipcRenderer.invoke('settings:check-key', provider).then(check => {
        if (data.provider !== provider) return; // switched meanwhile
        data.models = check.models;
        renderKeyStatus(check);
        renderModel();
    });
}

async function refreshAccessibility() {
    const allowed = await ipcRenderer.invoke('settings:accessibility');
    if (allowed) {
        setStatus($('axStatus'), 'ok', 'Allowed', SVG_CHECK);
    } else {
        setStatus($('axStatus'), 'warn', 'Not allowed', SVG_WARN);
    }
    $('axOpen').hidden = allowed;
}

function initGeneral() {
    const {general} = data;
    data.providers.forEach(p => $('provider').appendChild(el('option', {value: p.id, text: p.name})));
    renderProvider();

    $('provider').addEventListener('change', async () => {
        const reply = await ipcRenderer.invoke('settings:set-provider', $('provider').value);
        Object.assign(data, reply);
        renderProvider();
    });

    $('apiKey').addEventListener('change', async () => {
        const key = $('apiKey').value.trim();
        if (!key) return;
        const provider = data.provider;
        renderKeyStatus('checking');
        const result = await ipcRenderer.invoke('settings:set-api-key', {provider, key});
        if (data.provider !== provider) return;
        data.apiKey = result.apiKey;
        data.models = result.models;
        renderKeyField();
        renderKeyStatus(result);
        renderModel();
    });
    $('apiKey').addEventListener('keydown', event => {
        if (event.key === 'Enter') $('apiKey').blur();
    });

    // Saved on change (blur, Enter or a suggestion picked); an empty field goes back to the default model
    $('model').addEventListener('change', async () => {
        const reply = await ipcRenderer.invoke('settings:set-model', {provider: data.provider, model: $('model').value});
        if (reply.provider !== data.provider) return;
        data.general = reply.general;
        data.model = reply.model;
        renderModel();
    });
    $('model').addEventListener('keydown', event => {
        if (event.key === 'Enter') $('model').blur();
    });

    for (const id of ['showIndicator', 'restoreClipboard', 'playSound']) {
        $(id).checked = !!general[id];
        $(id).addEventListener('change', async () => {
            data.general = await ipcRenderer.invoke('settings:set-general', {[id]: $(id).checked});
        });
    }

    $('openAtLogin').checked = !!data.openAtLogin;
    $('openAtLogin').addEventListener('change', async () => {
        $('openAtLogin').checked = await ipcRenderer.invoke('settings:set-open-at-login', $('openAtLogin').checked);
    });

    $('axOpen').addEventListener('click', () => ipcRenderer.send('settings:open-accessibility'));
    refreshAccessibility();
}

// ================= Actions =================

let actionRecorder = null;

const saveActions = async () => {
    const reply = await ipcRenderer.invoke('settings:save-actions', actions);
    failures = reply.failures;
    renderActionList();
    renderActionWarning();
};
const saveActionsSoon = debounce(saveActions, 400);

function currentAction() {
    return actions[selectedAction];
}

function renderActionList() {
    const list = $('actionList');
    list.textContent = '';
    actions.forEach((action, index) => {
        const selected = index === selectedAction;
        const failed = !!failureFor(action.id);
        const option = el('div', {
            class: 'option' + (action.enabled ? '' : ' off'),
            role: 'option',
            id: 'action-' + index,
            'aria-selected': selected ? 'true' : 'false',
            title: failed ? 'This shortcut couldn’t be registered' : (action.enabled ? '' : 'Disabled'),
            onclick: () => selectAction(index)
        }, [
            el('span', {class: 'name', text: action.name || 'Untitled'}),
            action.shortcut ? keyCaps(action.shortcut, selected ? 'on' : '') : null
        ]);
        list.appendChild(option);
    });
    list.setAttribute('aria-activedescendant', actions.length ? 'action-' + selectedAction : '');
    $('removeAction').disabled = actions.length === 0;
}

function renderActionWarning() {
    const action = currentAction();
    const failure = action && failureFor(action.id);
    const node = $('actWarning');
    if (action && failure && action.enabled) {
        node.textContent = symbolsText(failure.shortcut) + ' couldn’t be registered — another app may be using it. Pick a different shortcut.';
        node.hidden = false;
    } else {
        node.hidden = true;
    }
    if (actionRecorder) actionRecorder.setProblem(action && failure && action.enabled);
}

function renderPromptHint(textarea, hint, defaultText) {
    const missing = !/%text%/.test(textarea.value);
    hint.classList.toggle('warning-text', missing);
    hint.classList.toggle('muted', !missing);
    hint.innerHTML = '';
    if (missing) {
        hint.append('Add ', el('code', {text: '%text%'}), ' — that’s where the selected text goes');
    } else {
        hint.append(defaultText, el('code', {text: '%text%'}));
    }
}

function renderActionEditor() {
    const action = currentAction();
    $('actionEditor').style.visibility = action ? 'visible' : 'hidden';
    if (!action) return;
    $('actName').value = action.name;
    $('actPrompt').value = action.prompt;
    $('actEnabled').checked = action.enabled;
    document.querySelectorAll('#actMode button').forEach(button => {
        const on = button.dataset.mode === action.mode;
        button.setAttribute('aria-checked', on ? 'true' : 'false');
        button.tabIndex = on ? 0 : -1;
    });
    actionRecorder.set(action.shortcut);
    renderPromptHint($('actPrompt'), document.querySelector('#panel-actions .prompt-head .small'), 'Selected text goes into ');
    renderActionWarning();
}

function selectAction(index) {
    saveActionsSoon.flush();
    selectedAction = Math.max(0, Math.min(index, actions.length - 1));
    renderActionList();
    renderActionEditor();
    const option = $('action-' + selectedAction);
    if (option) option.scrollIntoView({block: 'nearest'});
}

function initActions() {
    actions = data.actions;
    selectedAction = 0;

    actionRecorder = createRecorder($('actShortcut'), {
        labelledBy: 'lbl-shortcut',
        onChange: async accelerator => {
            const action = currentAction();
            const owner = shortcutOwner(accelerator, action.id);
            if (owner) {
                $('actWarning').textContent = symbolsText(accelerator) + ' is already used by ' + owner + '.';
                $('actWarning').hidden = false;
                return false;
            }
            action.shortcut = accelerator;
            await saveActions();
            return true;
        }
    });

    $('actName').addEventListener('input', () => {
        currentAction().name = $('actName').value;
        const name = document.querySelector('#action-' + selectedAction + ' .name');
        if (name) name.textContent = $('actName').value || 'Untitled';
        saveActionsSoon();
    });
    $('actName').addEventListener('blur', () => saveActionsSoon.flush());

    $('actPrompt').addEventListener('input', () => {
        currentAction().prompt = $('actPrompt').value;
        renderPromptHint($('actPrompt'), document.querySelector('#panel-actions .prompt-head .small'), 'Selected text goes into ');
        saveActionsSoon();
    });
    $('actPrompt').addEventListener('blur', () => saveActionsSoon.flush());

    $('actEnabled').addEventListener('change', () => {
        currentAction().enabled = $('actEnabled').checked;
        saveActions();
    });

    const modeButtons = [...document.querySelectorAll('#actMode button')];
    const pickMode = button => {
        currentAction().mode = button.dataset.mode;
        renderActionEditor();
        saveActions();
    };
    modeButtons.forEach(button => button.addEventListener('click', () => pickMode(button)));
    $('actMode').addEventListener('keydown', event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const index = modeButtons.findIndex(b => b.dataset.mode === currentAction().mode);
        const next = modeButtons[(index + (event.key === 'ArrowRight' ? 1 : modeButtons.length - 1)) % modeButtons.length];
        pickMode(next);
        next.focus();
    });

    $('actionList').addEventListener('keydown', event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            selectAction(selectedAction + (event.key === 'ArrowDown' ? 1 : -1));
        }
    });

    $('addAction').addEventListener('click', async () => {
        saveActionsSoon.flush();
        actions.push(await ipcRenderer.invoke('settings:new-action'));
        selectAction(actions.length - 1);
        await saveActions();
        $('actName').focus();
        $('actName').select();
    });

    $('removeAction').addEventListener('click', async () => {
        const action = currentAction();
        if (!action) return;
        if (!window.confirm('Remove the action “' + action.name + '”?')) return;
        saveActionsSoon.flush();
        actions.splice(selectedAction, 1);
        selectedAction = Math.max(0, selectedAction - 1);
        renderActionList();
        renderActionEditor();
        await saveActions();
    });

    // ---- Try on sample text ----
    const dialog = $('tryDialog');
    const result = $('tryResult');
    const run = async () => {
        const action = currentAction();
        result.className = 'try-result placeholder';
        result.textContent = 'Running…';
        $('tryRun').disabled = true;
        const reply = await ipcRenderer.invoke('settings:try-action', {prompt: action.prompt, text: $('trySample').value});
        $('tryRun').disabled = false;
        result.className = 'try-result' + (reply.ok ? '' : ' error');
        result.textContent = reply.ok ? reply.text : reply.error;
    };
    $('tryAction').addEventListener('click', () => {
        $('tryTitle').textContent = 'Try “' + (currentAction().name || 'Untitled') + '”';
        result.className = 'try-result placeholder';
        result.textContent = 'The result appears here';
        dialog.showModal();
        $('trySample').focus();
    });
    $('tryRun').addEventListener('click', run);
    dialog.addEventListener('keydown', event => {
        if (event.metaKey && event.key === 'Enter') {
            event.preventDefault();
            run();
        }
    });

    renderActionList();
    renderActionEditor();
}

// ================= Translator =================

let translatorRecorder = null;

async function saveTranslator(patch) {
    if (patch.languages) patch = {...patch, languages: patch.languages.filter(Boolean)};
    const reply = await ipcRenderer.invoke('settings:save-translator', patch);
    data.translator = reply.translator;
    failures = reply.failures;
    renderTranslatorWarning();
    renderActionList();
    renderActionWarning();
}
const saveTranslatorPromptSoon = debounce(() => saveTranslator({prompt: $('trPrompt').value}), 400);

function renderTranslatorWarning() {
    const failure = failureFor('translator');
    $('trWarning').hidden = !failure;
    if (failure) $('trWarning').textContent = symbolsText(failure.shortcut) + ' couldn’t be registered — another app may be using it.';
    translatorRecorder.setProblem(!!failure);
}

function renderLanguages(editIndex = -1) {
    const list = $('langList');
    list.textContent = '';
    languages.forEach((language, index) => {
        const selected = index === selectedLang;
        const item = el('li', {
            class: 'lang',
            role: 'option',
            id: 'lang-' + index,
            'aria-selected': selected ? 'true' : 'false',
            draggable: index === editIndex ? 'false' : 'true',
            dataset: {index: String(index)},
            onclick: () => { selectedLang = index; renderLanguages(); },
            ondblclick: () => renderLanguages(index)
        });
        const grip = el('span', {class: 'grip', 'aria-hidden': 'true'});
        grip.innerHTML = SVG_GRIP;
        item.appendChild(grip);

        if (index === editIndex) {
            const input = el('input', {class: 'field', type: 'text', value: language, 'aria-label': 'Language name', spellcheck: 'false'});
            let done = false;
            const commit = cancel => {
                if (done) return;
                done = true;
                commitLanguage(index, cancel ? language : input.value);
            };
            input.addEventListener('keydown', event => {
                event.stopPropagation();
                if (event.key === 'Enter') commit(false);
                if (event.key === 'Escape') commit(true);
            });
            input.addEventListener('blur', () => commit(false));
            item.appendChild(input);
            setTimeout(() => { input.focus(); input.select(); });
        } else {
            item.appendChild(el('span', {class: 'lang-name', text: language}));
        }
        list.appendChild(item);
    });
    list.setAttribute('aria-activedescendant', languages.length ? 'lang-' + selectedLang : '');
    $('removeLang').disabled = languages.length === 0;
}

function commitLanguage(index, value) {
    const name = String(value || '').trim();
    const duplicate = languages.some((l, i) => i !== index && l.toLowerCase() === name.toLowerCase());
    if (!name || duplicate) {
        if (!languages[index]) {
            // A new row left empty or duplicating another language — drop it
            languages.splice(index, 1);
            selectedLang = Math.max(0, Math.min(selectedLang, languages.length - 1));
        }
        // An existing language keeps its old name
        renderLanguages();
        $('langList').focus();
        return;
    }
    languages[index] = name;
    selectedLang = index;
    renderLanguages();
    $('langList').focus();
    saveTranslator({languages});
}

function moveLanguage(from, to) {
    if (to < 0 || to >= languages.length || from === to) return;
    const [item] = languages.splice(from, 1);
    languages.splice(to, 0, item);
    selectedLang = to;
    renderLanguages();
    saveTranslator({languages});
}

function initTranslator() {
    languages = [...(data.translator.languages || [])];
    $('trPrompt').value = data.translator.prompt || '';

    translatorRecorder = createRecorder($('trShortcut'), {
        labelledBy: 'lbl-openwith',
        narrow: true,
        onChange: async accelerator => {
            const owner = shortcutOwner(accelerator, 'translator');
            if (owner) {
                $('trWarning').textContent = symbolsText(accelerator) + ' is already used by ' + owner + '.';
                $('trWarning').hidden = false;
                return false;
            }
            await saveTranslator({shortcut: accelerator});
            return true;
        }
    });
    translatorRecorder.set(data.translator.shortcut);

    // Previous / next language inside the translation window (not global shortcuts)
    for (const [id, labelledBy] of [['switchPrev', 'lbl-prev'], ['switchNext', 'lbl-next']]) {
        const recorder = createRecorder($(id === 'switchPrev' ? 'trPrev' : 'trNext'), {
            labelledBy,
            narrow: true,
            onChange: async accelerator => {
                const owner = shortcutOwner(accelerator, id);
                if (owner) {
                    $('trWarning').textContent = symbolsText(accelerator) + ' is already used by ' + owner + '.';
                    $('trWarning').hidden = false;
                    return false;
                }
                $('trWarning').hidden = true;
                await saveTranslator({[id]: accelerator});
                return true;
            }
        });
        recorder.set(data.translator[id]);
    }

    $('trPrompt').addEventListener('input', saveTranslatorPromptSoon);
    $('trPrompt').addEventListener('blur', () => saveTranslatorPromptSoon.flush());
    $('trRestore').addEventListener('click', () => {
        $('trPrompt').value = data.defaultTranslatorPrompt;
        saveTranslator({prompt: data.defaultTranslatorPrompt});
    });

    $('addLang').addEventListener('click', () => {
        languages.push('');
        selectedLang = languages.length - 1;
        renderLanguages(selectedLang);
    });
    $('removeLang').addEventListener('click', () => {
        if (!languages.length) return;
        languages.splice(selectedLang, 1);
        selectedLang = Math.max(0, selectedLang - 1);
        renderLanguages();
        saveTranslator({languages});
    });

    const list = $('langList');
    // Clicking another row while renaming: finish the rename first
    list.addEventListener('mousedown', event => {
        const editing = list.querySelector('input');
        if (editing && event.target !== editing) editing.blur();
    });
    list.addEventListener('keydown', event => {
        if (!languages.length) return;
        if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && (event.metaKey || event.altKey)) {
            event.preventDefault();
            moveLanguage(selectedLang, selectedLang + (event.key === 'ArrowDown' ? 1 : -1));
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            selectedLang = Math.max(0, Math.min(languages.length - 1, selectedLang + (event.key === 'ArrowDown' ? 1 : -1)));
            renderLanguages();
        } else if (event.key === 'Enter') {
            event.preventDefault();
            renderLanguages(selectedLang);
        } else if (event.key === 'Backspace' || event.key === 'Delete') {
            event.preventDefault();
            $('removeLang').click();
        }
    });

    // Drag to reorder
    let dragFrom = -1;
    const clearMarks = () => list.querySelectorAll('.lang').forEach(li => li.classList.remove('drop-before', 'drop-after', 'dragging'));
    list.addEventListener('dragstart', event => {
        const li = event.target.closest('.lang');
        if (!li) return;
        dragFrom = Number(li.dataset.index);
        li.classList.add('dragging');
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', languages[dragFrom]);
    });
    list.addEventListener('dragover', event => {
        const li = event.target.closest('.lang');
        if (dragFrom < 0 || !li) return;
        event.preventDefault();
        const rect = li.getBoundingClientRect();
        const after = event.clientY > rect.top + rect.height / 2;
        list.querySelectorAll('.lang').forEach(x => x.classList.remove('drop-before', 'drop-after'));
        li.classList.add(after ? 'drop-after' : 'drop-before');
    });
    list.addEventListener('drop', event => {
        const li = event.target.closest('.lang');
        if (dragFrom < 0 || !li) return;
        event.preventDefault();
        const over = Number(li.dataset.index);
        const after = li.classList.contains('drop-after');
        let to = over + (after ? 1 : 0);
        if (to > dragFrom) to -= 1;
        const from = dragFrom;
        dragFrom = -1;
        clearMarks();
        moveLanguage(from, to);
    });
    list.addEventListener('dragend', () => {
        dragFrom = -1;
        clearMarks();
    });

    renderLanguages();
    renderTranslatorWarning();
}

// ================= Start =================

window.addEventListener('focus', () => {
    if (!$('panel-general').hidden) refreshAccessibility();
});

// Flush pending text edits before the window closes
window.addEventListener('beforeunload', () => {
    saveActionsSoon.flush();
    saveTranslatorPromptSoon.flush();
});

(async () => {
    data = await ipcRenderer.invoke('settings:get');
    failures = data.failures || [];
    initGeneral();
    initActions();
    initTranslator();
    selectTab(new URLSearchParams(location.search).get('tab') || 'general');
})();
