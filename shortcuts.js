// Registers the global shortcuts: one per enabled action, plus the translation window.
import {globalShortcut} from 'electron';
import {getActions, getTranslatorPrefs, isPaused} from './store.js';
import {runAction} from './shortcut-prompt.js';
import {openTranslateWindow} from './translate-textarea.js';

let failures = [];

// Returns the shortcuts that could not be registered (taken by another app, duplicated, invalid).
export function registerShortcuts() {
    globalShortcut.unregisterAll();
    failures = [];

    if (isPaused()) {
        return failures;
    }

    for (const action of getActions()) {
        if (!action.enabled || !action.shortcut) {
            continue;
        }
        if (!tryRegister(action.shortcut, () => runAction(action.id))) {
            failures.push({id: action.id, name: action.name, shortcut: action.shortcut});
        }
    }

    const {shortcut} = getTranslatorPrefs();
    if (shortcut && !tryRegister(shortcut, () => openTranslateWindow({grabSelection: true}))) {
        failures.push({id: 'translator', name: 'Translation window', shortcut});
    }

    return failures;
}

export function getShortcutFailures() {
    return failures;
}

// While the settings window records a new shortcut, existing ones must not fire (or swallow the keys).
export function suspendShortcuts() {
    globalShortcut.unregisterAll();
}

function tryRegister(accelerator, callback) {
    try {
        return globalShortcut.register(accelerator, callback);
    } catch {
        // Invalid accelerator string
        return false;
    }
}
