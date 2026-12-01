// Speak / stop toggle buttons backed by macOS `say` in the main process (classic script: window.RekeySpeak).
(function () {
    const {ipcRenderer} = require('electron');
    const SPEAK_ICON = '<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>';
    const STOP_ICON = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';

    const buttons = new Map(); // type → {set}

    function button(node, getText, type) {
        const speakLabel = node.getAttribute('aria-label') || 'Speak';
        let speaking = false;

        function set(on) {
            speaking = on;
            node.innerHTML = on ? STOP_ICON : SPEAK_ICON;
            node.classList.toggle('active', on);
            node.setAttribute('aria-label', on ? 'Stop speaking' : speakLabel);
        }

        function refresh() {
            node.disabled = !speaking && !String(getText() || '').trim();
        }

        node.addEventListener('click', () => {
            if (speaking) {
                ipcRenderer.send('stop-speaking');
            } else {
                const text = String(getText() || '').trim();
                if (text) ipcRenderer.send('speak-text', {text, type});
            }
        });

        set(false);
        refresh();
        buttons.set(type, {set, refresh});
        return {refresh, stop: () => { if (speaking) ipcRenderer.send('stop-speaking'); }};
    }

    ipcRenderer.on('speech-started', (event, type) => {
        buttons.forEach((b, t) => { b.set(t === type); b.refresh(); });
    });
    ipcRenderer.on('speech-finished', (event, type) => {
        const b = buttons.get(type);
        if (b) { b.set(false); b.refresh(); }
    });
    ipcRenderer.on('speech-stopped', () => {
        buttons.forEach(b => { b.set(false); b.refresh(); });
    });

    window.RekeySpeak = {button};
})();
