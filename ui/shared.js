// Helpers shared by the Rekey windows (classic script: defines window.Rekey).
(function () {
    const MODIFIER_SYMBOLS = [
        ['Control', '⌃'],
        ['Alt', '⌥'],
        ['Shift', '⇧'],
        ['Command', '⌘']
    ];
    const MODIFIER_ALIASES = {
        control: 'Control', ctrl: 'Control',
        alt: 'Alt', option: 'Alt', altgr: 'Alt',
        shift: 'Shift',
        command: 'Command', cmd: 'Command', super: 'Command', meta: 'Command',
        commandorcontrol: 'Command', cmdorctrl: 'Command'
    };
    const KEY_SYMBOLS = {
        Up: '↑', Down: '↓', Left: '←', Right: '→',
        Return: '↩', Enter: '↩', Escape: 'esc', Esc: 'esc', Backspace: '⌫', Delete: '⌦', Tab: '⇥',
        Space: 'Space', Plus: '+', PageUp: '⇞', PageDown: '⇟', Home: '↖', End: '↘'
    };

    // "Control+Alt+Shift+S" → {mods: ['Control','Alt','Shift'], key: 'S'}
    function parseAccelerator(accelerator) {
        const mods = new Set();
        let key = '';
        String(accelerator || '').split('+').filter(Boolean).forEach(part => {
            const mod = MODIFIER_ALIASES[part.toLowerCase()];
            if (mod) mods.add(mod); else key = part;
        });
        // "Control+Shift++" (plus key) splits into empty parts
        if (!key && /\+\+$/.test(accelerator || '')) key = 'Plus';
        return {mods: MODIFIER_SYMBOLS.map(([m]) => m).filter(m => mods.has(m)), key};
    }

    // Canonical form, so "Control+Shift+Alt+U" and "Control+Alt+Shift+U" compare equal
    function normalizeAccelerator(accelerator) {
        const {mods, key} = parseAccelerator(accelerator);
        return key ? [...mods, key].join('+') : '';
    }

    // ["⌃", "⌥", "⇧", "S"]
    function acceleratorSymbols(accelerator) {
        const {mods, key} = parseAccelerator(accelerator);
        if (!key) return [];
        const symbols = mods.map(m => MODIFIER_SYMBOLS.find(([name]) => name === m)[1]);
        symbols.push(KEY_SYMBOLS[key] || (key.length === 1 ? key.toUpperCase() : key));
        return symbols;
    }

    // Spoken/readable form for screen readers: "Control Option Shift S"
    function acceleratorLabel(accelerator) {
        const {mods, key} = parseAccelerator(accelerator);
        const names = {Control: 'Control', Alt: 'Option', Shift: 'Shift', Command: 'Command'};
        return key ? [...mods.map(m => names[m]), key].join(' ') : 'None';
    }

    // KeyboardEvent.code → Electron accelerator key (layout-independent)
    const CODE_KEYS = {
        Space: 'Space', Enter: 'Return', NumpadEnter: 'Return', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete',
        ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
        Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
        Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\',
        Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`'
    };

    function keyFromCode(code) {
        if (/^Key[A-Z]$/.test(code)) return code.slice(3);
        if (/^Digit\d$/.test(code)) return code.slice(5);
        if (/^Numpad\d$/.test(code)) return 'num' + code.slice(6);
        if (/^F\d{1,2}$/.test(code)) return code;
        return CODE_KEYS[code] || '';
    }

    // Builds an accelerator from a keydown event.
    // Returns {accelerator} when complete, {partial: symbols} while only modifiers are held,
    // or {error} when the combination can't be a global shortcut.
    function acceleratorFromEvent(event) {
        const mods = [];
        if (event.ctrlKey) mods.push('Control');
        if (event.altKey) mods.push('Alt');
        if (event.shiftKey) mods.push('Shift');
        if (event.metaKey) mods.push('Command');

        const key = keyFromCode(event.code);
        if (!key) {
            return {partial: mods.map(m => MODIFIER_SYMBOLS.find(([name]) => name === m)[1])};
        }

        const isFunctionKey = /^F\d{1,2}$/.test(key);
        const hasRealModifier = event.ctrlKey || event.altKey || event.metaKey;
        if (!hasRealModifier && !isFunctionKey) {
            return {error: 'Add ⌃, ⌥ or ⌘ — a shortcut without them would block typing'};
        }

        return {accelerator: [...mods, key].join('+')};
    }

    // Does a keydown event match an accelerator exactly (same modifiers, same physical key)?
    // Used for keys handled inside a window, e.g. switching languages in the translation window.
    function matchesAccelerator(event, accelerator) {
        const {mods, key} = parseAccelerator(accelerator);
        if (!key) return false;
        return event.ctrlKey === mods.includes('Control') &&
            event.altKey === mods.includes('Alt') &&
            event.shiftKey === mods.includes('Shift') &&
            event.metaKey === mods.includes('Command') &&
            keyFromCode(event.code).toLowerCase() === key.toLowerCase();
    }

    // <span class="keys"><span class="kbd">⌃</span>…</span>
    function keyCaps(accelerator, className = '') {
        const wrap = document.createElement('span');
        wrap.className = 'keys';
        wrap.setAttribute('aria-label', acceleratorLabel(accelerator));
        acceleratorSymbols(accelerator).forEach(symbol => {
            const cap = document.createElement('span');
            cap.className = ('kbd ' + className).trim();
            cap.setAttribute('aria-hidden', 'true');
            cap.textContent = symbol;
            wrap.appendChild(cap);
        });
        return wrap;
    }

    // Tiny DOM builder: el('div', {class: 'row', onclick: fn}, [children])
    function el(tag, attrs = {}, children = []) {
        const node = document.createElement(tag);
        for (const [name, value] of Object.entries(attrs)) {
            if (value === undefined || value === null || value === false) continue;
            if (name.startsWith('on') && typeof value === 'function') node.addEventListener(name.slice(2), value);
            else if (name === 'class') node.className = value;
            else if (name === 'text') node.textContent = value;
            else if (name === 'dataset') Object.assign(node.dataset, value);
            else node.setAttribute(name, value === true ? '' : value);
        }
        [].concat(children).forEach(child => {
            if (child === null || child === undefined || child === false) return;
            node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
        });
        return node;
    }

    function debounce(fn, ms) {
        let timer = null;
        let lastArgs = null;
        const debounced = (...args) => {
            lastArgs = args;
            clearTimeout(timer);
            timer = setTimeout(() => { timer = null; fn(...lastArgs); }, ms);
        };
        debounced.flush = () => {
            if (timer) { clearTimeout(timer); timer = null; fn(...lastArgs); }
        };
        return debounced;
    }

    // Links open in the default browser
    document.addEventListener('click', event => {
        const link = event.target.closest && event.target.closest('a[href^="https:"]');
        if (link) {
            event.preventDefault();
            require('electron').ipcRenderer.send('open-external', link.href);
        }
    });

    window.Rekey = {
        parseAccelerator, normalizeAccelerator, acceleratorSymbols, acceleratorLabel,
        acceleratorFromEvent, matchesAccelerator, keyCaps, el, debounce
    };
})();
