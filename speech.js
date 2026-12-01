// Text-to-speech for the translation and result windows (macOS `say`).
import {ipcMain} from 'electron';
import {speakText, stopSpeaking} from './utils.js';

ipcMain.on('speak-text', async (event, {text, type}) => {
    // Only one voice at a time
    await stopSpeaking();

    if (!event.sender.isDestroyed()) event.sender.send('speech-started', type);

    const result = await speakText(String(text || ''));
    if (!result.success) {
        // Also happens when stopped — not worth more than a log line
        console.log('Speech ended:', result.error);
    }

    if (!event.sender.isDestroyed()) event.sender.send('speech-finished', type);
});

ipcMain.on('stop-speaking', async event => {
    await stopSpeaking();
    if (!event.sender.isDestroyed()) event.sender.send('speech-stopped');
});
