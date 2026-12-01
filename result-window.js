// "Show in window" result mode: a small window with the model's answer.
import {app, BrowserWindow, ipcMain, nativeTheme} from 'electron';
import path from 'path';
import {fileURLToPath} from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let win = null;
let current = {title: '', text: ''};

export function showResultWindow({title, text}) {
    current = {title, text};

    if (win && !win.isDestroyed()) {
        win.webContents.send('result-data', current);
        win.show();
        win.focus();
        app.focus({steal: true});
        return;
    }

    win = new BrowserWindow({
        width: 560,
        height: 400,
        minWidth: 380,
        minHeight: 240,
        show: false,
        titleBarStyle: 'hidden',
        trafficLightPosition: {x: 12, y: 13},
        fullscreenable: false,
        backgroundColor: nativeTheme.shouldUseDarkColors ? '#1F1F21' : '#F2F2F4',
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false
        }
    });
    win.loadFile(path.join(__dirname, 'ui', 'result.html'));
    win.once('ready-to-show', () => {
        win.show();
        app.focus({steal: true});
    });
    win.on('closed', () => {
        win = null;
    });
}

ipcMain.handle('result:get', () => current);
