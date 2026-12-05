import { randomUUID } from 'node:crypto';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join, resolve, sep } from 'node:path';
import { app, BrowserWindow, net, shell, type ClientRequest } from 'electron';
import { DomainError } from '@shared/domain/DomainError';
import { resolveDocumentsFolder } from '@shared/infrastructure/LegacyFolders';
import type { PdfRenderer, SelectionFiles } from '../application/SelectionsService';
import type { ImageShrinker } from './ImageDownloader';

const PHOTO_WIDTH = 600;
/** Teto da altura (fotos muito compridas): o canvas do Chromium não passa de 32.767 px. */
const PHOTO_MAX_HEIGHT = 2400;
const JPEG_QUALITY = 80;
const IMAGES_TIMEOUT_MS = 15_000;
const SHRINK_TIMEOUT_MS = 10_000;
const SHRINK_IDLE_MS = 1500;

/** Espera `work` por até `ms`; depois disso devolve `fallback` (e o trabalho é abandonado). */
async function within<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<T>((resolve) => (timer = setTimeout(() => resolve(fallback), ms)))]);
  } finally {
    clearTimeout(timer);
  }
}

const TIMED_OUT = Symbol('timed out');

export interface ChromiumImageShrinkerOptions {
  /** Tempo de cada foto, contado quando ela começa a ser convertida (padrão 10 s). */
  timeoutMs?: number;
  /** Quanto a janela fica aberta depois da última foto (padrão 1,5 s). */
  idleMs?: number;
}

/**
 * Reduz a foto para 600 px de largura, em JPEG (o PDF de 8 fotos fica bem abaixo
 * de 1,5 MB), decodificando com o próprio Chromium: lê os mesmos formatos que o
 * catálogo mostra (WebP e AVIF das lojas, GIF, BMP...), e não só PNG e JPEG como
 * o `nativeImage`. Transparência vira fundo branco (no JPEG ficaria preta) e a
 * orientação EXIF da foto do celular é respeitada.
 *
 * Roda numa janela oculta e isolada (sandbox, sem Node, CSP sem rede), aberta na
 * primeira foto e fechada pouco depois da última. As fotos vão uma de cada vez
 * (fila): cada uma tem seu próprio tempo limite, e uma foto que trava ou derruba a
 * janela vira marcador sozinha; a seguinte abre uma janela nova.
 */
export class ChromiumImageShrinker {
  private window: Promise<BrowserWindow> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private pending = 0;
  private idle: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;

  constructor(private readonly o: ChromiumImageShrinkerOptions = {}) {}

  readonly shrink: ImageShrinker = (bytes) => {
    if (this.disposed) return Promise.resolve(null);
    this.pending++;
    clearTimeout(this.idle);
    const job = this.queue.then(() => this.convert(bytes));
    this.queue = job.catch(() => undefined);
    return job.finally(() => {
      if (--this.pending === 0 && !this.disposed) this.idle = setTimeout(() => this.close(), this.o.idleMs ?? SHRINK_IDLE_MS);
    });
  };

  /** Fecha a janela e recusa fotos novas (o app está fechando). */
  dispose(): void {
    this.disposed = true;
    clearTimeout(this.idle);
    this.close();
  }

  private async convert(bytes: Uint8Array): Promise<string | null> {
    const script = shrinkScript(Buffer.from(bytes).toString('base64'));
    // Se a janela caiu antes desta foto (por causa da anterior), tenta uma vez numa janela nova.
    for (let attempt = 0; attempt < 2; attempt++) {
      if (this.disposed) return null;
      const opened = (this.window ??= this.open());
      let window: BrowserWindow;
      try {
        window = await opened;
      } catch {
        // Não abriu: a próxima tentativa (ou foto) abre outra.
        this.close(opened);
        continue;
      }
      if (this.disposed) return null;
      if (window.isDestroyed()) {
        this.close(opened);
        continue;
      }
      try {
        const result: unknown = await within(window.webContents.executeJavaScript(script), this.o.timeoutMs ?? SHRINK_TIMEOUT_MS, TIMED_OUT);
        // Travou: a janela é descartada e a próxima foto abre outra.
        if (result === TIMED_OUT) this.close(opened);
        return typeof result === 'string' && result.startsWith('data:image/jpeg;base64,') ? result : null;
      } catch {
        // Esta foto derrubou a janela (ou não decodificou): vira marcador; a próxima foto abre outra janela se preciso.
        if (window.isDestroyed()) this.close(opened);
        return null;
      }
    }
    return null;
  }

  private async open(): Promise<BrowserWindow> {
    const window = new BrowserWindow({
      show: false,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false }
    });
    try {
      window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      window.webContents.on('will-navigate', (event) => event.preventDefault());
      window.webContents.on('render-process-gone', () => window.isDestroyed() || window.destroy());
      // Página vazia sem nada de fora: só decodifica os bytes que recebe.
      await window.loadURL(`data:text/html,<meta http-equiv="Content-Security-Policy" content="default-src 'none'">`);
      return window;
    } catch (error) {
      if (!window.isDestroyed()) window.destroy();
      throw error;
    }
  }

  /** Fecha a janela atual (ou só `which`, se ainda for ela). */
  private close(which?: Promise<BrowserWindow>): void {
    const window = this.window;
    if (which && which !== window) return;
    this.window = null;
    window?.then((w) => w.isDestroyed() || w.destroy()).catch(() => undefined);
  }
}

/** Decodifica (qualquer formato raster; SVG e lixo falham), reduz, pinta sobre branco e devolve o JPEG. */
const shrinkScript = (base64: string) => `(async () => {
  const bitmap = await createImageBitmap(new Blob([Uint8Array.fromBase64(${JSON.stringify(base64)})]), { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, ${PHOTO_WIDTH} / bitmap.width, ${PHOTO_MAX_HEIGHT} / bitmap.height);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality: ${JPEG_QUALITY / 100} });
    return 'data:image/jpeg;base64,' + new Uint8Array(await jpeg.arrayBuffer()).toBase64();
  } finally {
    bitmap.close();
  }
})()`;

/** Status que não podem ter corpo numa Response. */
const NULL_BODY = new Set([204, 205, 304]);

/**
 * `fetch` pela rede do Chromium, a mesma das fotos do catálogo: usa o proxy e os
 * certificados do Windows (antivírus que inspeciona HTTPS) e se apresenta como
 * navegador. O `fetch` do Node falhava em fotos que o catálogo mostra.
 * Sem cookies nem credenciais da sessão. Redirecionamento manual: devolve o 3xx com
 * o Location, para o ImageDownloader conferir o endereço de cada salto. Cancelar o
 * corpo (ou o sinal) interrompe o download no Chromium.
 */
export const chromiumFetch: typeof fetch = (input, init) =>
  new Promise<Response>((resolveResponse, rejectResponse) => {
    const signal = init?.signal;
    const aborted = () => new DOMException('aborted', 'AbortError');
    if (signal?.aborted) return rejectResponse(aborted());
    let request: ClientRequest;
    try {
      const url = input instanceof Request ? input.url : String(input);
      request = net.request({ url, redirect: 'manual', credentials: 'omit', useSessionCookies: false });
      new Headers(init?.headers).forEach((value, name) => request.setHeader(name, value));
    } catch (error) {
      return rejectResponse(error);
    }

    let settled = false;
    /** O corpo em leitura: um erro ou cancelamento depois da resposta vai para ele. */
    let fail: ((error: unknown) => void) | null = null;
    const cleanup = () => signal?.removeEventListener('abort', onAbort);
    const stop = () => {
      cleanup();
      try {
        request.abort();
      } catch {
        // Já terminou.
      }
    };
    const settle = (action: () => void) => {
      if (settled) return;
      settled = true;
      try {
        action();
      } catch (error) {
        stop();
        rejectResponse(error);
      }
    };
    const onAbort = () => {
      if (fail) fail(aborted());
      else settle(() => rejectResponse(aborted()));
      stop();
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    request.on('redirect', (status, _method, location) => {
      settle(() => {
        stop();
        resolveResponse(new Response(null, { status, headers: { location } }));
      });
    });
    request.on('response', (response) => {
      settle(() => {
        const headers = new Headers();
        for (const [name, value] of Object.entries(response.headers)) headers.set(name, Array.isArray(value) ? value.join(', ') : String(value));
        const status = response.statusCode;
        if (NULL_BODY.has(status)) {
          response.on('error', () => undefined);
          stop();
          resolveResponse(new Response(null, { status, headers }));
          return;
        }
        // Aberto até terminar, falhar ou ser cancelado: o que chegar depois (o abort viaja até a rede) é ignorado.
        let open = true;
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            const end = (error?: unknown) => {
              if (!open) return;
              open = false;
              fail = null;
              cleanup();
              if (error === undefined) controller.close();
              else controller.error(error);
            };
            fail = end;
            response.on('data', (chunk: Buffer) => {
              if (open) controller.enqueue(new Uint8Array(chunk));
            });
            response.on('end', () => end());
            response.on('error', (error: Error) => end(error));
            // Conexão que caiu no meio: não é o tempo limite (AbortError fica para o sinal).
            response.on('aborted', () => end(new Error('a conexão caiu no meio do download')));
          },
          cancel: () => {
            open = false;
            fail = null;
            stop();
          }
        });
        resolveResponse(new Response(body, { status, headers }));
      });
    });
    request.on('error', (error) => {
      if (fail) fail(error);
      else settle(() => rejectResponse(error));
      cleanup();
    });
    // Não use 'close': no Electron ele dispara logo depois do envio, antes da resposta.
    // Uma conexão que nunca responde é cortada pelo sinal (tempo limite do ImageDownloader).
    request.end();
  });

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
      // Janela oculta sem freio de segundo plano: num notebook na bateria, as fotos decodificam a tempo.
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false }
    });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    try {
      await writeFile(file, html, 'utf8');
      await window.loadFile(file);
      // O tempo limite conta aqui, no processo principal: vale mesmo se a página travar.
      await within(
        window.webContents.executeJavaScript(`Promise.all([...document.images].map((i) => i.decode().catch(() => null)))`).catch(() => null),
        IMAGES_TIMEOUT_MS,
        null
      );
      const pdf = await window.webContents.printToPDF({
        preferCSSPageSize: true,
        printBackground: true,
        margins: { top: 0, bottom: 0, left: 0, right: 0 }
      });
      return new Uint8Array(pdf);
    } finally {
      if (!window.isDestroyed()) window.destroy();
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
