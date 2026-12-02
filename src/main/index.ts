import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, Menu, shell } from 'electron';
import { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { SystemClock } from '@shared/infrastructure/SystemClock';
import { UuidGenerator } from '@shared/infrastructure/UuidGenerator';
import { ElectronBackupFiles } from '@features/backup/infrastructure/ElectronBackupFiles';
import {
  ElectronClipboard,
  ElectronExternalLinks,
  ElectronImageFiles
} from '@features/sharing/infrastructure/ElectronSharingAdapters';
import { createApplication } from './composition';
import { registerIpc } from './registerIpc';

const isDev = !app.isPackaged && !!process.env.ELECTRON_RENDERER_URL;

/** Pasta dos dados: AppData\Roaming\nessadaia Maker 3D (ou NESSADAIA_DATA_DIR em testes). */
function resolveDataDir(): string {
  const custom = process.env.NESSADAIA_DATA_DIR;
  if (custom) {
    mkdirSync(custom, { recursive: true });
    app.setPath('userData', custom);
  }
  return app.getPath('userData');
}

function createWindow(): BrowserWindow {
  const window = new BrowserWindow({
    // O notebook da usuária é 1366x768 (área útil 1366x738); abre maximizado.
    width: 1366,
    height: 738,
    minWidth: 1024,
    minHeight: 600,
    show: false,
    title: 'nessadaia Maker 3D — Gestão & Catálogo',
    backgroundColor: '#F8FAFC',
    autoHideMenuBar: true,
    icon: app.isPackaged ? undefined : join(__dirname, '../../build/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true
    }
  });

  window.once('ready-to-show', () => {
    if (!process.env.NESSADAIA_NO_MAXIMIZE) window.maximize();
    window.show();
  });

  // Nada de novas janelas ou navegação para fora do app.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (url !== window.webContents.getURL()) event.preventDefault();
  });

  if (isDev) {
    void window.loadURL(process.env.ELECTRON_RENDERER_URL!);
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'));
  }
  return window;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows();
    if (window) {
      if (window.isMinimized()) window.restore();
      window.focus();
    }
  });

  app.whenReady().then(() => {
    const dataDir = resolveDataDir();
    const db = SqliteDatabase.open(join(dataDir, 'nessadaia.db'));
    const application = createApplication(db, {
      clock: new SystemClock(),
      ids: new UuidGenerator(),
      clipboard: new ElectronClipboard(),
      externalLinks: new ElectronExternalLinks(),
      imageFiles: new ElectronImageFiles(),
      backupFiles: new ElectronBackupFiles()
    });
    application.backup.seedDemoOnFirstRun();
    registerIpc(ipcMain, application);

    if (!isDev) Menu.setApplicationMenu(null);
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
    app.on('will-quit', () => db.close());
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
