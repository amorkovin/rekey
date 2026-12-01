// Menu-bar icon and its menu.
import {app, Menu, Tray, nativeImage} from 'electron';
import path from 'path';
import {fileURLToPath} from 'url';
import {getActions, getActiveModel, getApiKeyHint, getTranslatorPrefs, isPaused, setPaused} from './store.js';
import {runAction} from './shortcut-prompt.js';
import {openTranslateWindow} from './translate-textarea.js';
import {showSettings} from './settings.js';
import {registerShortcuts} from './shortcuts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let tray = null;
let busy = false;
let headerIcon = null;

export function createTray() {
    // Template image: macOS recolors it for light/dark menu bar, @2x picked up automatically
    tray = new Tray(path.join(__dirname, 'trayTemplate.png'));
    tray.setToolTip('Rekey');
    headerIcon = menuIcon(path.join(__dirname, 'icon.png'), 26);
    refreshTrayMenu();
    return tray;
}

// The 1024 px app icon scaled to `size` points, sharp on Retina (1x and 2x representations)
function menuIcon(file, size) {
    const source = nativeImage.createFromPath(file);
    if (source.isEmpty()) return null;
    const image = nativeImage.createEmpty();
    for (const scaleFactor of [1, 2]) {
        const px = size * scaleFactor;
        image.addRepresentation({scaleFactor, buffer: source.resize({width: px, height: px, quality: 'best'}).toPNG()});
    }
    return image;
}

export function setTrayBusy(isBusy) {
    busy = isBusy;
    if (!tray) return;
    tray.setImage(path.join(__dirname, isBusy ? 'trayBusyTemplate.png' : 'trayTemplate.png'));
    tray.setToolTip(isBusy ? 'Rekey — working…' : 'Rekey');
}

export async function refreshTrayMenu() {
    if (!tray) return;

    const paused = isPaused();
    const {hasKey} = await getApiKeyHint();
    const status = paused ? 'Paused' : !hasKey ? 'No API key — click to add' : `Ready · ${getActiveModel().model}`;
    const actions = getActions().filter(action => action.enabled);
    const translatorShortcut = getTranslatorPrefs().shortcut;

    // Shortcuts are only displayed here (registerAccelerator: false); globalShortcut handles them
    const shortcutProps = accelerator => accelerator ? {accelerator, registerAccelerator: false} : {};

    const template = [
        {
            label: 'Rekey',
            sublabel: status,
            icon: headerIcon && !headerIcon.isEmpty() ? headerIcon : undefined,
            click: () => showSettings('general')
        },
        {type: 'separator'},
        {label: 'Actions', type: 'header'},
        ...actions.map(action => ({
            label: action.name,
            ...shortcutProps(action.shortcut),
            click: () => runAction(action.id)
        })),
        ...(actions.length ? [] : [{label: 'No actions enabled', enabled: false}]),
        {label: 'Edit Actions…', click: () => showSettings('actions')},
        {type: 'separator'},
        {
            label: 'Translation Window',
            ...shortcutProps(translatorShortcut),
            click: () => openTranslateWindow()
        },
        {label: 'Settings…', ...shortcutProps('Command+,'), click: () => showSettings('general')},
        {type: 'separator'},
        {
            label: paused ? 'Resume Rekey' : 'Pause Rekey',
            toolTip: paused ? 'Turn the shortcuts back on' : 'Turn all Rekey shortcuts off until you resume',
            click: () => {
                setPaused(!paused);
                registerShortcuts();
                refreshTrayMenu();
            }
        },
        {label: 'Quit Rekey', ...shortcutProps('Command+Q'), click: () => app.quit()}
    ];

    tray.setContextMenu(Menu.buildFromTemplate(template));
    tray.setToolTip(busy ? 'Rekey — working…' : paused ? 'Rekey (paused)' : 'Rekey');
}
