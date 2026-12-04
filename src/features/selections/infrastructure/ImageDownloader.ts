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
}

const MAX_REDIRECTS = 3;
const DATA_IMAGE = /^data:image\/[a-z0-9.+-]+;base64,([a-z0-9+/=\s]*)$/i;

/** Endereços locais e de rede privada: o app nunca baixa nada deles. */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  // IPv6: loopback, local única (fc00::/7), link-local (fe80::/10) e IPv4 mapeado.
  if (host.includes(':')) return host === '::' || host === '::1' || /^f[cd]/.test(host) || /^fe[89ab]/.test(host) || host.startsWith('::ffff:');
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(host);
  if (!ipv4) return false;
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  return a === 127 || a === 10 || a === 0 || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31);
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
        const base64 = data[1]!.replace(/\s/g, '');
        if ((base64.length * 3) / 4 <= this.passThroughBytes) return source;
        return this.o.shrink(Uint8Array.from(Buffer.from(base64, 'base64')));
      }
      const bytes = await this.download(new URL(source));
      return bytes ? this.o.shrink(bytes) : null;
    } catch {
      return null;
    }
  }

  /** Segue até 3 redirecionamentos, conferindo o endereço de cada um. */
  private async download(start: URL): Promise<Uint8Array | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      let url = start;
      let response: Response | null = null;
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        if ((url.protocol !== 'https:' && url.protocol !== 'http:') || isPrivateHost(url.hostname)) return null;
        response = await this.o.fetch(url, { signal: controller.signal, redirect: 'manual' });
        const location = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null;
        if (!location) break;
        await response.body?.cancel();
        response = null;
        url = new URL(location, url);
      }
      if (!response || !response.ok || !(response.headers.get('content-type') ?? '').toLowerCase().startsWith('image/') || !response.body) return null;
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
