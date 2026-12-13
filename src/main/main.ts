import { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { API_METHODS, type Api } from '../shared/api';
import { openDb, Store } from './db';
import { claudeClient } from './llm';
import { PdfImporter } from './pdfimport';
import { DEFAULTS, Trainer } from './trainer';
import { recordCompletedAttemptEvidence } from './evidence-runtime';
import { SUBJECT_PRESETS } from '../shared/subjects';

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
  const hasApiKey = () => !!readKey(store);
  const importer = new PdfImporter({
    llm,
    hasApiKey,
    readFile,
    choosePdf: async () => {
      const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
      const r = await dialog.showOpenDialog(win, { title: 'Choose a textbook PDF', properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] });
      return r.canceled || r.filePaths.length === 0 ? null : r.filePaths[0];
    },
    existingNumbers: (book) => store.allProblems().filter((p) => p.book.trim().toLowerCase() === book.trim().toLowerCase()).map((p) => p.number),
    techniquesForSubject: (subjectId) => [...SUBJECT_PRESETS, ...store.listCustomSubjects()].find((subject) => subject.id === subjectId)?.techniques ?? [],
  });
  const trainer = new Trainer({ store, llm, hasApiKey, importer });

  for (const name of API_METHODS) {
    ipcMain.handle(`api:${name}`, async (_e, ...args: unknown[]) => {
      if (name === 'saveSettings') {
        const patch = (args[0] ?? {}) as Parameters<Api['saveSettings']>[0];
        if (patch.apiKey !== undefined && patch.apiKey.trim()) writeKey(store, patch.apiKey.trim());
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await (trainer as any)[name](...args);
      if (name === 'finishAttempt' && typeof args[0] === 'string') {
        try {
          const evidence = recordCompletedAttemptEvidence(store, args[0]);
          if (evidence.recorded) {
            console.info('Recorded learner evidence:', evidence.evidenceId, evidence.dimension, evidence.outcome);
          }
        } catch (error) {
          // Finishing an attempt must not fail because an optional evidence observation could not be persisted.
          console.warn('Could not record learner evidence for completed attempt:', error);
        }
      }
      return result;
    });
  }

  createWindow();
  if (app.isPackaged) {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.checkForUpdatesAndNotify().catch((error) => console.warn('Update check failed:', error));
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
