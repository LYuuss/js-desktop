import { app, BrowserWindow } from 'electron';

import {
    registerScheme,
    registerDesktopProtocol
} from './desktopProtocol.js';

const max = process.argv.includes('--max');
const debug = process.env.JS_DESKTOP_DEBUG === '1';

registerScheme();

async function createWindow() {
    const window = new BrowserWindow({
        width: 1400,
        height: 900,

        minWidth: 800,
        minHeight: 600,

        title: 'Les uniques LYuuss',

        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true
        }
    });

    window.webContents.setWindowOpenHandler(() => ({
        action: 'deny'
    }));

    window.webContents.on('will-navigate', event => {
        event.preventDefault();
    });

    if (max) {
        window.setFullScreen(true);
    }

    await window.loadURL('app://desktop/');

    if (debug) {
        window.webContents.openDevTools();
    }
}

app.whenReady().then(async () => {
    registerDesktopProtocol();

    await createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
