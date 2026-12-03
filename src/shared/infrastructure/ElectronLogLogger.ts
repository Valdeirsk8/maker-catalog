import log from 'electron-log/main';
import type { Logger } from '@shared/application/Logger';

/**
 * Log em arquivo (%APPDATA%\nessadaia Maker 3D\logs\main.log), com rotação automática.
 * Útil para entender, depois, uma atualização ou migração que deu errado no notebook.
 */
export class ElectronLogLogger implements Logger {
  /** O mesmo objeto é aceito como logger pelo electron-updater. */
  readonly target = log;

  constructor() {
    log.transports.file.level = 'info';
    log.transports.file.maxSize = 1024 * 1024;
    log.transports.console.level = 'warn';
  }

  info(message: string): void {
    log.info(message);
  }

  warn(message: string): void {
    log.warn(message);
  }

  error(message: string): void {
    log.error(message);
  }
}
