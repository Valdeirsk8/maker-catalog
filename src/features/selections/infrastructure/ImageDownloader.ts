import type { ImageResolver } from '../application/SelectionsService';

/** Reduz uma imagem (bytes) para o PDF e devolve `data:image/jpeg;base64,...`, ou null se não for uma imagem válida. */
export type ImageShrinker = (bytes: Uint8Array) => Promise<string | null>;

export interface ImageDownloaderOptions {
  fetch: typeof fetch;
  shrink: ImageShrinker;
  /** Tempo limite do download (padrão 8 s: até 30 fotos baixam juntas, numa conexão de casa). */
  timeoutMs?: number;
  /** Teto do download, contado na leitura (padrão 5 MB). */
  maxBytes?: number;
  /** Fotos `data:` até este tamanho passam direto (padrão ~150 KB). */
  passThroughBytes?: number;
  /** Endereços IP de um nome (DNS): um nome que aponta para a rede local também é recusado. */
  lookup?: (hostname: string) => Promise<string[]>;
  /** Registra por que uma foto ficou de fora do PDF (só a origem: nunca a foto nem o caminho do link). */
  log?: (message: string) => void;
}

/** Por que a foto não entra: vira o marcador neutro e uma linha no log. */
class SkippedPhoto extends Error {}
const skip = (reason: string): never => {
  throw new SkippedPhoto(reason);
};

const MAX_REDIRECTS = 5;
/** Foto em base64 de qualquer formato (o tipo é conferido à parte). */
const DATA_IMAGE = /^data:image\/([a-z0-9.+-]+);base64,([a-z0-9+/=\s]*)$/i;
/** Formatos que o PDF aceita como estão, quando a foto é pequena. */
const PASS_THROUGH = new Set(['png', 'jpeg', 'jpg', 'webp', 'gif']);
/** SVG pode conter script: nunca vai para o PDF, nem convertido. */
const VECTOR = /svg/i;
/**
 * Respostas que podem ser uma foto: `image/*` (menos SVG) ou bytes sem tipo
 * definido (S3, Firebase, servidores simples), que o catálogo mostra porque o
 * navegador olha os bytes. Quem decide se é foto é a redução, que decodifica.
 */
function mayBePhoto(contentType: string): boolean {
  const type = contentType.split(';')[0]!.trim().toLowerCase();
  if (type.startsWith('image/')) return !VECTOR.test(type.slice('image/'.length));
  return type === '' || type === 'application/octet-stream' || type === 'binary/octet-stream';
}
/** O que um navegador pede para uma <img>: o servidor manda o mesmo formato que o catálogo mostra. */
export const IMAGE_ACCEPT = 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8';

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
 *  - `data:` pequena em PNG, JPEG, WebP ou GIF passa direto; grande, ou em outro
 *    formato (AVIF, BMP...), é reduzida e convertida para JPEG; SVG nunca entra;
 *  - `http(s)` é baixada com tempo limite, só `image/*` (ou bytes sem tipo), até 5 MB, nunca de
 *    endereço local ou privado, e reduzida (WebP e AVIF das lojas também).
 */
export class ImageDownloader implements ImageResolver {
  private readonly timeoutMs: number;
  private readonly maxBytes: number;
  private readonly passThroughBytes: number;

  constructor(private readonly o: ImageDownloaderOptions) {
    this.timeoutMs = o.timeoutMs ?? 8000;
    this.maxBytes = o.maxBytes ?? 5 * 1024 * 1024;
    this.passThroughBytes = o.passThroughBytes ?? 150 * 1024;
  }

  async resolve(source: string): Promise<string | null> {
    const data = DATA_IMAGE.exec(source);
    const origin = data || source.startsWith('data:') ? 'foto do computador' : hostOf(source);
    try {
      if (data) {
        const type = data[1]!.toLowerCase();
        const base64 = data[2]!.replace(/\s/g, '');
        if (!base64) skip('vazia');
        if (VECTOR.test(type)) skip('SVG não vai para o PDF');
        if (PASS_THROUGH.has(type) && (base64.length * 3) / 4 <= this.passThroughBytes) return `data:image/${type};base64,${base64}`;
        return (await this.o.shrink(Uint8Array.from(Buffer.from(base64, 'base64')))) ?? skip(`não foi possível ler a imagem (${type})`);
      }
      if (source.startsWith('data:')) skip('não é uma imagem em base64');
      const bytes = await this.download(new URL(source));
      return (await this.o.shrink(bytes)) ?? skip('o link não trouxe uma imagem que dê para ler');
    } catch (error) {
      const reason =
        error instanceof SkippedPhoto
          ? error.message
          : (error as Error)?.name === 'AbortError'
            ? `não respondeu em ${this.timeoutMs / 1000} s`
            : `falhou (${(error as Error)?.message ?? error})`;
      this.o.log?.(`Foto do PDF trocada pelo marcador: ${origin}: ${reason}.`);
      return null;
    }
  }

  /** Só http(s) para endereço público: nem pelo nome, nem pelo IP para onde o nome aponta. */
  private async allowed(url: URL, signal: AbortSignal): Promise<boolean> {
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    if (isPrivateHost(url.hostname)) return false;
    if (!this.o.lookup || /^[\d.]+$|:/.test(url.hostname)) return true;
    if (signal.aborted) return false;
    // Um DNS que não responde não passa do tempo limite da foto.
    let onAbort = () => undefined as void;
    const timedOut = new Promise<string[]>((resolve) => {
      onAbort = () => resolve([]);
      signal.addEventListener('abort', onAbort, { once: true });
    });
    try {
      const addresses = await Promise.race([this.o.lookup(url.hostname.replace(/^\[|\]$/g, '')), timedOut]);
      return addresses.length > 0 && !addresses.some(isPrivateHost);
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  }

  /** Segue até 5 redirecionamentos, conferindo o endereço de cada um. */
  private async download(start: URL): Promise<Uint8Array> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      let url = start;
      let response: Response | null = null;
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const allowed = await this.allowed(url, controller.signal);
        // O DNS que não respondeu a tempo também chega aqui como "não permitido".
        if (controller.signal.aborted) skip(`não respondeu em ${this.timeoutMs / 1000} s`);
        if (!allowed) skip(hop === 0 ? 'não é um endereço público da internet' : `redirecionou para ${hostOf(url.href)}, que não é público`);
        response = await this.o.fetch(url, { signal: controller.signal, redirect: 'manual', headers: { Accept: IMAGE_ACCEPT } });
        const location = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null;
        if (!location) break;
        await response.body?.cancel();
        response = null;
        url = new URL(location, url);
      }
      if (!response) return skip(`mais de ${MAX_REDIRECTS} redirecionamentos`);
      if (!response.ok) {
        await response.body?.cancel();
        skip(`respondeu ${response.status}`);
      }
      const contentType = response.headers.get('content-type') ?? '';
      if (!mayBePhoto(contentType)) {
        await response.body?.cancel();
        skip(`não é uma imagem (${contentType.split(';')[0]})`);
      }
      if (!response.body) return skip('resposta vazia');
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > this.maxBytes) {
          await reader.cancel();
          skip(`passa de ${Math.round(this.maxBytes / 1024 / 1024)} MB`);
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

/** Só o domínio do link: o caminho pode ter tokens de acesso. */
function hostOf(source: string): string {
  try {
    return new URL(source).host || 'link';
  } catch {
    return 'link inválido';
  }
}
