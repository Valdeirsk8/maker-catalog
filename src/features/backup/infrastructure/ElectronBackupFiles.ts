import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { app, BrowserWindow, dialog } from 'electron';
import type { BackupFilePort } from '../application/BackupService';

const FILTERS = [{ name: 'Backup Maker Catalog (JSON)', extensions: ['json'] }];

export class ElectronBackupFiles implements BackupFilePort {
  async save(defaultFileName: string, content: string): Promise<string | null> {
    const options = { title: 'Exportar Backup', defaultPath: join(app.getPath('documents'), defaultFileName), filters: FILTERS };
    const window = BrowserWindow.getFocusedWindow();
    const result = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options);
    if (result.canceled || !result.filePath) return null;
    await writeFile(result.filePath, content, 'utf-8');
    return result.filePath;
  }

  async open(): Promise<string | null> {
    const options = { title: 'Importar Backup', defaultPath: app.getPath('documents'), filters: FILTERS, properties: ['openFile' as const] };
    const window = BrowserWindow.getFocusedWindow();
    const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options);
    const [filePath] = result.filePaths;
    if (result.canceled || !filePath) return null;
    return readFile(filePath, 'utf-8');
  }
}
