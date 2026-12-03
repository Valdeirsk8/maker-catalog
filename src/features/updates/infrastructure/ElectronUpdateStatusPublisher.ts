import { BrowserWindow } from 'electron';
import { ipcEventChannel } from '@shared/infrastructure/ipc/ipcContract';
import type { UpdateStatus } from '../domain/UpdateStatus';
import { UPDATES_FEATURE, UPDATES_STATUS_EVENT, type UpdateStatusPublisher } from '../application/UpdatesService';

/** Envia a nova situação da atualização para as janelas abertas. */
export class ElectronUpdateStatusPublisher implements UpdateStatusPublisher {
  publish(status: UpdateStatus): void {
    const channel = ipcEventChannel(UPDATES_FEATURE, UPDATES_STATUS_EVENT);
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) window.webContents.send(channel, status);
    }
  }
}
