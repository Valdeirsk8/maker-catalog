import { randomUUID } from 'node:crypto';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join, resolve, sep } from 'node:path';
import { app, BrowserWindow, nativeImage, shell } from 'electron';
import { DomainError } from '@shared/domain/DomainError';
import { resolveDocumentsFolder } from '@shared/infrastructure/LegacyFolders';
import type { PdfRenderer, SelectionFiles } from '../application/SelectionsService';
import type { ImageShrinker } from './ImageDownloader';

const PHOTO_WIDTH = 600;
const JPEG_QUALITY = 80;
const IMAGES_TIMEOUT_MS = 5000;

/** Reduz a foto para 600 px de largura, em JPEG (o PDF de 8 fotos fica bem abaixo de 1,5 MB). */
export const shrinkWithNativeImage: ImageShrinker = (bytes) => {
  const image = nativeImage.createFromBuffer(Buffer.from(bytes));
  if (image.isEmpty()) return null;
  const { width } = image.getSize();
  const resized = width > PHOTO_WIDTH ? image.resize({ width: PHOTO_WIDTH, quality: 'good' }) : image;
  return `data:image/jpeg;base64,${resized.toJPEG(JPEG_QUALITY).toString('base64')}`;
};

/**
 * PDF a partir do HTML do domínio: o HTML vai para um arquivo temporário (um
 * `data:` trava com fotos grandes), carregado numa janela oculta e isolada
 * (sandbox, sem Node, CSP que só deixa imagens `data:`), que espera as fotos e
 * imprime em 108 × 192 mm sem margens.
 */
export class ElectronPdfRenderer implements PdfRenderer {
  async render(html: string): Promise<Uint8Array> {
    const file = join(app.getPath('temp'), `maker-catalog-selecao-${randomUUID()}.html`);
    const window = new BrowserWindow({
      show: false,
      width: 408,
      height: 726,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false }
    });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    try {
      await writeFile(file, html, 'utf8');
      await window.loadFile(file);
      await window.webContents.executeJavaScript(
        `Promise.race([Promise.all([...document.images].map((i) => i.decode().catch(() => null))), new Promise((r) => setTimeout(r, ${IMAGES_TIMEOUT_MS}))])`
      );
      const pdf = await window.webContents.printToPDF({
        preferCSSPageSize: true,
        printBackground: true,
        margins: { top: 0, bottom: 0, left: 0, right: 0 }
      });
      return new Uint8Array(pdf);
    } finally {
      window.destroy();
      await rm(file, { force: true });
    }
  }
}

const BUSY = new Set(['EBUSY', 'EPERM', 'EACCES']);

/**
 * Pasta fixa das seleções: Documentos\Maker Catalog\Seleções (ou
 * MAKER_CATALOG_SELECTIONS_DIR nos testes). Só abre ou mostra arquivos de dentro dela.
 * A pasta do app em Documentos é resolvida uma vez: quem atualiza tem a pasta do nome
 * antigo movida para ela (ver LegacyFolders).
 * O `shell` é usado pelo módulo (sem desestruturar), para o E2E poder trocá-lo.
 */
export class ElectronSelectionFiles implements SelectionFiles {
  private appFolder: string | undefined;

  /** `log` registra se a pasta antiga foi movida (ou por que não). */
  constructor(private readonly log: (message: string) => void = () => undefined) {}

  folder(): string {
    const custom = process.env.MAKER_CATALOG_SELECTIONS_DIR;
    if (custom) return custom;
    if (this.appFolder === undefined) {
      const resolved = resolveDocumentsFolder(app.getPath('documents'));
      resolved.notes.forEach((note) => this.log(note));
      this.appFolder = resolved.path;
    }
    return join(this.appFolder, 'Seleções');
  }

  pathOf(fileName: string): string {
    const folder = resolve(this.folder());
    const path = resolve(folder, fileName);
    if (basename(fileName) !== fileName || !path.startsWith(folder + sep)) throw new DomainError('Nome de arquivo inválido.');
    return path;
  }

  async write(fileName: string, content: Uint8Array): Promise<void> {
    await mkdir(this.folder(), { recursive: true });
    try {
      await writeFile(this.pathOf(fileName), content);
    } catch (error) {
      if (BUSY.has((error as NodeJS.ErrnoException).code ?? '')) {
        throw new DomainError(`O arquivo "${fileName}" está aberto em outro programa. Feche o PDF e tente de novo.`);
      }
      throw error;
    }
  }

  async remove(fileName: string): Promise<void> {
    try {
      await rm(this.pathOf(fileName), { force: true });
    } catch {
      // Arquivo antigo aberto ou já apagado: o novo já foi gravado, fica assim.
    }
  }

  async size(fileName: string): Promise<number | null> {
    try {
      return (await stat(this.pathOf(fileName))).size;
    } catch {
      return null;
    }
  }

  async showInFolder(fileName: string): Promise<void> {
    await this.requireFile(fileName);
    shell.showItemInFolder(this.pathOf(fileName));
  }

  async open(fileName: string): Promise<void> {
    await this.requireFile(fileName);
    const error = await shell.openPath(this.pathOf(fileName));
    if (error) throw new DomainError(`Não foi possível abrir o PDF: ${error}`);
  }

  private async requireFile(fileName: string): Promise<void> {
    if ((await this.size(fileName)) === null) {
      throw new DomainError(`O arquivo "${fileName}" não está mais na pasta de seleções. Gere o PDF de novo (Ajustar seleção ou Reusar).`);
    }
  }
}
