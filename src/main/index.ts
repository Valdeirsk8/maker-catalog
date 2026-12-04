import { mkdirSync } from 'node:fs';
import { lookup as dnsLookup } from 'node:dns/promises';
import { join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron';
import { ElectronLogLogger } from '@shared/infrastructure/ElectronLogLogger';
import { TimerScheduler } from '@shared/infrastructure/TimerScheduler';
import { DatabaseNewerThanAppError, MigrationFailedError } from '@shared/infrastructure/sqlite/Migrator';
import { DatabaseCorruptedError, SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { SystemClock } from '@shared/infrastructure/SystemClock';
import { UuidGenerator } from '@shared/infrastructure/UuidGenerator';
import { ElectronBackupFiles } from '@features/backup/infrastructure/ElectronBackupFiles';
import {
  ElectronClipboard,
  ElectronExternalLinks,
  ElectronImageFiles
} from '@features/sharing/infrastructure/ElectronSharingAdapters';
import { ElectronAppInfo } from '@features/about/infrastructure/ElectronAppInfo';
import {
  ElectronPdfRenderer,
  ElectronSelectionFiles,
  shrinkWithNativeImage
} from '@features/selections/infrastructure/ElectronSelectionAdapters';
import { ImageDownloader } from '@features/selections/infrastructure/ImageDownloader';
import { ElectronAutoUpdater } from '@features/updates/infrastructure/ElectronAutoUpdater';
import { ElectronUpdateStatusPublisher } from '@features/updates/infrastructure/ElectronUpdateStatusPublisher';
import { createApplication } from './composition';
import { setupContextMenu } from './contextMenu';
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

/**
 * Abre o banco e aplica as migrações. Se não der, explica o motivo e fecha o app
 * sem tocar nos dados (a migração que falhou foi desfeita e há uma cópia de segurança).
 */
function openDatabase(dataDir: string, logger: ElectronLogLogger): SqliteDatabase | null {
  const file = join(dataDir, 'nessadaia.db');
  try {
    const db = SqliteDatabase.open(file, {
      backupDir: join(dataDir, 'backups'),
      log: (message) => logger.info(message)
    });
    const report = db.migrationReport;
    logger.info(
      report.applied.length > 0
        ? `Banco atualizado da versão ${report.from} para ${report.to}: ${report.applied.join(', ')}.`
        : `Banco aberto na versão ${report.to}.`
    );
    return db;
  } catch (error) {
    logger.error(`Falha ao abrir o banco ${file}: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
    dialog.showErrorBox('nessadaia Maker 3D', databaseErrorMessage(error, file));
    return null;
  }
}

function databaseErrorMessage(error: unknown, file: string): string {
  if (error instanceof DatabaseNewerThanAppError) {
    return [
      'Os dados foram salvos por uma versão mais nova do nessadaia Maker 3D.',
      'Instale a versão mais recente do app para continuar. Nenhum dado foi alterado.'
    ].join('\n\n');
  }
  if (error instanceof MigrationFailedError) {
    return [
      'Não foi possível atualizar o banco de dados para esta versão. Seus dados não foram alterados.',
      ...(error.backupPath ? [`Cópia de segurança feita antes da atualização:\n${error.backupPath}`] : []),
      `Detalhe: ${error.message}`
    ].join('\n\n');
  }
  if (error instanceof DatabaseCorruptedError) {
    return [
      `O arquivo de dados está danificado e não pode ser aberto:\n${file}`,
      'Na pasta "backups", ao lado dele, ficam as cópias de segurança automáticas. Você também pode usar "Importar Backup" com um arquivo .json exportado.'
    ].join('\n\n');
  }
  return [`Não foi possível abrir os dados do app:\n${file}`, `Detalhe: ${error instanceof Error ? error.message : String(error)}`].join('\n\n');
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

  setupContextMenu(window);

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

// A pasta de dados é definida antes da trava de instância única: assim a trava vale
// por pasta (uma cópia de teste com NESSADAIA_DATA_DIR não colide com o app aberto).
const dataDir = resolveDataDir();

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
    const logger = new ElectronLogLogger();
    logger.info(`nessadaia Maker 3D ${app.getVersion()} iniciando.`);

    const db = openDatabase(dataDir, logger);
    if (!db) {
      app.exit(1);
      return;
    }
    const application = createApplication(db, {
      clock: new SystemClock(),
      ids: new UuidGenerator(),
      clipboard: new ElectronClipboard(),
      externalLinks: new ElectronExternalLinks(),
      imageFiles: new ElectronImageFiles(),
      backupFiles: new ElectronBackupFiles(),
      updater: new ElectronAutoUpdater(logger.target),
      updateStatus: new ElectronUpdateStatusPublisher(),
      scheduler: new TimerScheduler(),
      logger,
      appInfo: new ElectronAppInfo(),
      pdfRenderer: new ElectronPdfRenderer(),
      imageResolver: new ImageDownloader({
        fetch: (input, init) => fetch(input, init),
        shrink: shrinkWithNativeImage,
        lookup: async (hostname) => (await dnsLookup(hostname, { all: true })).map((a) => a.address)
      }),
      selectionFiles: new ElectronSelectionFiles()
    });
    application.backup.seedDemoOnFirstRun();
    registerIpc(ipcMain, application);

    if (!isDev) Menu.setApplicationMenu(null);
    createWindow();
    application.updates.start();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
    app.on('will-quit', () => db.close());
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
