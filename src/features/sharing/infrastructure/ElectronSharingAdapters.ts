import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { app, BrowserWindow, clipboard, ClipboardItem, dialog, shell } from 'electron';
import type { ClipboardPort, ExternalLinkPort, ImageFilePort } from '../application/SharingService';

export class ElectronClipboard implements ClipboardPort {
  writeText(text: string): Promise<void> {
    return clipboard.writeText(text);
  }

  /** Copia o card como imagem: no WhatsApp Web/Desktop é só dar Ctrl+V. */
  writePngImage(png: Uint8Array): Promise<void> {
    return clipboard.write([new ClipboardItem({ 'image/png': new Blob([png as Uint8Array<ArrayBuffer>], { type: 'image/png' }) })]);
  }
}

/** Abre apenas links do WhatsApp no navegador/app padrão do sistema. */
export class ElectronExternalLinks implements ExternalLinkPort {
  async open(url: string): Promise<void> {
    if (!url.startsWith('https://api.whatsapp.com/')) throw new Error(`Link externo não permitido: ${url}`);
    await shell.openExternal(url);
  }
}

export class ElectronImageFiles implements ImageFilePort {
  async savePng(defaultFileName: string, png: Uint8Array): Promise<string | null> {
    const window = BrowserWindow.getFocusedWindow();
    const options = {
      title: 'Salvar card promocional',
      defaultPath: join(app.getPath('pictures'), defaultFileName),
      filters: [{ name: 'Imagem PNG', extensions: ['png'] }]
    };
    const result = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options);
    if (result.canceled || !result.filePath) return null;
    await writeFile(result.filePath, png);
    return result.filePath;
  }
}
