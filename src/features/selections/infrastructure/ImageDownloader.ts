import type { ImageResolver } from '../application/SelectionsService';

/** Reduz uma imagem (bytes) para o PDF e devolve `data:image/jpeg;base64,...`, ou null se não for uma imagem válida. */
export type ImageShrinker = (bytes: Uint8Array) => string | null;

export interface ImageDownloaderOptions {
  fetch: typeof fetch;
  shrink: ImageShrinker;
  /** Tempo limite do download (padrão 3,5 s). */
  timeoutMs?: number;
  /** Teto do download, contado na leitura (padrão 5 MB). */
  maxBytes?: number;
  /** Fotos `data:` até este tamanho passam direto (padrão ~150 KB). */
  passThroughBytes?: number;
  /** Endereços IP de um nome (DNS): um nome que aponta para a rede local também é recusado. */
  lookup?: (hostname: string) => Promise<string[]>;
}

const MAX_REDIRECTS = 3;
/** Só fotos raster (SVG pode conter script e não vai para o PDF). */
const DATA_IMAGE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([a-z0-9+/=\s]*)$/i;

/** Endereços locais e de rede privada: o app nunca baixa nada deles. */
export function isPrivateHost(hostname: string): boolean {
  // "localhost." (com ponto final) é o mesmo que "localhost".
  const host = hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  // IPv6: loopback, local única (fc00::/7), link-local (fe80::/10) e IPv4 mapeado.
  if (host.includes(':')) return host === '::' || host === '::1' || /^f[cd]/.test(host) || /^fe[89ab]/.test(host) || host.startsWith('::ffff:');
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(host);
  if (!ipv4) return false;
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  return (
    a === 127 ||
    a === 10 ||
    a === 0 ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 100 && b >= 64 && b <= 127) // CGNAT
  );
}

/**
 * Prepara a foto de um produto para o PDF. Qualquer falha devolve null (o PDF
 * usa o marcador neutro), nunca um erro:
 *  - `data:` pequena passa direto; grande é reduzida;
 *  - `http(s)` é baixada com tempo limite, só `image/*`, até 5 MB, nunca de
 *    endereço local ou privado, e reduzida.
 */
export class ImageDownloader implements ImageResolver {
  private readonly timeoutMs: number;
  private readonly maxBytes: number;
  private readonly passThroughBytes: number;

  constructor(private readonly o: ImageDownloaderOptions) {
    this.timeoutMs = o.timeoutMs ?? 3500;
    this.maxBytes = o.maxBytes ?? 5 * 1024 * 1024;
    this.passThroughBytes = o.passThroughBytes ?? 150 * 1024;
  }

  async resolve(source: string): Promise<string | null> {
    try {
      const data = DATA_IMAGE.exec(source);
      if (data) {
        const base64 = data[2]!.replace(/\s/g, '');
        if (!base64) return null;
        if ((base64.length * 3) / 4 <= this.passThroughBytes) return `data:image/${data[1]!.toLowerCase()};base64,${base64}`;
        return this.o.shrink(Uint8Array.from(Buffer.from(base64, 'base64')));
      }
      if (source.startsWith('data:')) return null;
      const bytes = await this.download(new URL(source));
      return bytes ? this.o.shrink(bytes) : null;
    } catch {
      return null;
    }
  }

  /** Só http(s) para endereço público: nem pelo nome, nem pelo IP para onde o nome aponta. */
  private async allowed(url: URL, signal: AbortSignal): Promise<boolean> {
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || isPrivateHost(url.hostname)) return false;
    if (!this.o.lookup || /^[\d.]+$|:/.test(url.hostname)) return true;
    // Um DNS que não responde não passa do tempo limite da foto.
    const timedOut = new Promise<string[]>((resolve) => {
      if (signal.aborted) resolve([]);
      signal.addEventListener('abort', () => resolve([]));
    });
    const addresses = await Promise.race([this.o.lookup(url.hostname.replace(/^\[|\]$/g, '')), timedOut]);
    return addresses.length > 0 && !addresses.some(isPrivateHost);
  }

  /** Segue até 3 redirecionamentos, conferindo o endereço de cada um. */
  private async download(start: URL): Promise<Uint8Array | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      let url = start;
      let response: Response | null = null;
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        if (!(await this.allowed(url, controller.signal))) return null;
        response = await this.o.fetch(url, { signal: controller.signal, redirect: 'manual' });
        const location = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null;
        if (!location) break;
        await response.body?.cancel();
        response = null;
        url = new URL(location, url);
      }
      if (!response || !response.body) return null;
      if (!response.ok || !(response.headers.get('content-type') ?? '').toLowerCase().startsWith('image/')) {
        await response.body.cancel();
        return null;
      }
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > this.maxBytes) {
          await reader.cancel();
          return null;
        }
        chunks.push(value);
      }
      const bytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return bytes;
    } finally {
      clearTimeout(timer);
    }
  }
}
