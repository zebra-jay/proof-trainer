import { app, BrowserWindow, ipcMain, safeStorage, shell } from 'electron';
import path from 'node:path';
import { API_METHODS, type Api } from '../shared/api';
import { openDb, Store } from './db';
import { claudeClient } from './llm';
import { DEFAULTS, Trainer } from './trainer';

const KEY_SETTING = 'apiKeyEnc';

function readKey(store: Store): string | null {
  const raw = store.getSetting(KEY_SETTING);
  if (!raw) return null;
  if (raw.startsWith('plain:')) return raw.slice(6);
  try {
    return safeStorage.decryptString(Buffer.from(raw, 'base64'));
  } catch {
    return null;
  }
}

function writeKey(store: Store, key: string): void {
  if (safeStorage.isEncryptionAvailable()) store.setSetting(KEY_SETTING, safeStorage.encryptString(key).toString('base64'));
  // Some Linux setups have no keyring. The app still works; the key is then stored unencrypted in the local database.
  else store.setSetting(KEY_SETTING, `plain:${key}`);
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1100,
    height: 820,
    minWidth: 800,
    minHeight: 600,
    title: 'Proof Trainer',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.setMenuBarVisibility(false);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) void win.loadURL(devUrl);
  else void win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  const store = new Store(openDb(path.join(app.getPath('userData'), 'proof-trainer.db')));
  const llm = claudeClient(() => ({ apiKey: readKey(store), model: store.getSetting('model') ?? DEFAULTS.model }));
  const trainer = new Trainer({ store, llm, hasApiKey: () => !!readKey(store) });

  for (const name of API_METHODS) {
    ipcMain.handle(`api:${name}`, async (_e, ...args: unknown[]) => {
      if (name === 'saveSettings') {
        const patch = (args[0] ?? {}) as Parameters<Api['saveSettings']>[0];
        if (patch.apiKey !== undefined && patch.apiKey.trim()) writeKey(store, patch.apiKey.trim());
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (trainer as any)[name](...args);
    });
  }

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
