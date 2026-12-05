import { app } from 'electron';
import { autoUpdater, type Logger as UpdaterLogger } from 'electron-updater';
import type { UpdaterEvent } from '../domain/UpdateStatus';
import type { UpdaterPort } from '../application/UpdatesService';

/**
 * Adaptador do electron-updater, lendo as releases públicas do GitHub
 * (configuradas em `build.publish` no package.json → `app-update.yml`).
 *
 *  - baixa sozinho em segundo plano (`autoDownload`), com download diferencial (blockmap);
 *  - confere o SHA-512 do instalador baixado antes de usar;
 *  - instala em silêncio ao fechar o app (`autoInstallOnAppQuit`) ou, a pedido,
 *    na hora (`quitAndInstall(silencioso, reabrir)`);
 *  - nunca instala versão pré-lançamento nem versão mais antiga.
 */
export class ElectronAutoUpdater implements UpdaterPort {
  readonly enabled: boolean;

  constructor(logger: UpdaterLogger) {
    this.enabled = app.isPackaged && process.platform === 'win32' && !process.env.MAKER_CATALOG_DISABLE_UPDATES;
    if (!this.enabled) return;

    autoUpdater.logger = logger;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.autoRunAppAfterInstall = true;
    autoUpdater.allowPrerelease = false;
    autoUpdater.allowDowngrade = false;
    autoUpdater.disableWebInstaller = true;
  }

  async check(): Promise<void> {
    await autoUpdater.checkForUpdates();
  }

  installAndRestart(): void {
    // Responde ao IPC antes de fechar as janelas.
    setImmediate(() => autoUpdater.quitAndInstall(true, true));
  }

  onEvent(listener: (event: UpdaterEvent) => void): void {
    autoUpdater.on('checking-for-update', () => listener({ type: 'checking' }));
    autoUpdater.on('update-available', (info) => listener({ type: 'available', version: info.version }));
    autoUpdater.on('update-not-available', () => listener({ type: 'not-available' }));
    autoUpdater.on('download-progress', (progress) => listener({ type: 'progress', percent: progress.percent }));
    autoUpdater.on('update-downloaded', (info) => listener({ type: 'downloaded', version: info.version }));
    autoUpdater.on('error', (error) => listener({ type: 'error', message: error.message }));
  }
}
