import { describe, expect, it } from 'vitest';
import { IMAGE_ACCEPT, ImageDownloader, isPrivateHost, type ImageShrinker } from './ImageDownloader';

const SHRUNK = 'data:image/jpeg;base64,SHRUNK';

function body(bytes: number, chunk = 64 * 1024): ReadableStream<Uint8Array> {
  let sent = 0;
  return new ReadableStream({
    pull(controller) {
      if (sent >= bytes) return controller.close();
      const size = Math.min(chunk, bytes - sent);
      sent += size;
      controller.enqueue(new Uint8Array(size));
    }
  });
}

/** Servidor falso: cada URL responde como configurado; registra o que foi pedido. */
function fakeFetch(routes: Record<string, () => Response | Promise<Response>>) {
  const asked: string[] = [];
  const accepts: (string | null)[] = [];
  const fetch = (async (input: URL | string, init?: RequestInit) => {
    const url = String(input);
    asked.push(url);
    accepts.push(new Headers(init?.headers).get('accept'));
    const route = routes[url];
    if (!route) throw new TypeError('fetch failed');
    // Como o fetch de verdade: o sinal de cancelamento interrompe a espera.
    return new Promise<Response>((resolve, reject) => {
      const abort = () => reject(new DOMException('aborted', 'AbortError'));
      if (init?.signal?.aborted) return abort();
      init?.signal?.addEventListener('abort', abort);
      Promise.resolve(route()).then(resolve, reject);
    });
  }) as typeof globalThis.fetch;
  return { fetch, asked, accepts };
}

const image = (bytes = 2000, type = 'image/jpeg') => () => new Response(body(bytes), { headers: { 'content-type': type } });

function downloader(
  routes: Record<string, () => Response | Promise<Response>>,
  over: { timeoutMs?: number; lookup?: (host: string) => Promise<string[]>; shrink?: ImageShrinker } = {}
) {
  const server = fakeFetch(routes);
  const shrunk: number[] = [];
  const logged: string[] = [];
  const d = new ImageDownloader({
    log: (message) => logged.push(message),
    fetch: server.fetch,
    shrink: async (bytes) => (shrunk.push(bytes.byteLength), over.shrink ? over.shrink(bytes) : SHRUNK),
    timeoutMs: over.timeoutMs ?? 200,
    maxBytes: 100_000,
    passThroughBytes: 1000,
    lookup: over.lookup
  });
  return { d, asked: server.asked, accepts: server.accepts, shrunk, logged };
}

describe('ImageDownloader', () => {
  it('foto data: pequena passa direto; grande é reduzida', async () => {
    const { d, shrunk } = downloader({});
    const small = `data:image/png;base64,${'A'.repeat(100)}`;
    expect(await d.resolve(small)).toBe(small);
    expect(await d.resolve(`data:image/png;base64,${'A'.repeat(4000)}`)).toBe(SHRUNK);
    expect(shrunk).toEqual([3000]);
    expect(await d.resolve('data:text/html;base64,PGI+')).toBeNull();
    // SVG não vai para o PDF; espaços no base64 são tirados.
    expect(await d.resolve('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull();
    expect(await d.resolve('data:image/png;base64,AAAA\n BBBB')).toBe('data:image/png;base64,AAAABBBB');
    expect(shrunk).toEqual([3000]);
  });

  it('baixa http(s) e reduz', async () => {
    const { d, shrunk } = downloader({ 'https://fotos.com/a.jpg': image(2000) });
    expect(await d.resolve('https://fotos.com/a.jpg')).toBe(SHRUNK);
    expect(shrunk).toEqual([2000]);
  });

  it('foto data: em outro formato (AVIF, BMP) é convertida mesmo pequena; WebP e GIF pequenos passam direto', async () => {
    const { d, shrunk } = downloader({});
    expect(await d.resolve(`data:image/avif;base64,${'A'.repeat(100)}`)).toBe(SHRUNK);
    expect(await d.resolve(`data:image/bmp;base64,${'A'.repeat(100)}`)).toBe(SHRUNK);
    expect(shrunk).toEqual([75, 75]);
    const webp = `data:image/webp;base64,${'A'.repeat(100)}`;
    expect(await d.resolve(webp)).toBe(webp);
    expect(await d.resolve(`data:image/GIF;base64,${'A'.repeat(100)}`)).toBe(`data:image/gif;base64,${'A'.repeat(100)}`);
    expect(await d.resolve(`data:image/svg+xml;base64,${'A'.repeat(4000)}`)).toBeNull();
    expect(shrunk).toHaveLength(2);
  });

  it('pede a foto como um navegador (aceita WebP e AVIF) e reduz qualquer formato raster, mas nunca SVG', async () => {
    const { d, shrunk, accepts } = downloader({
      'https://loja.com/a.webp': image(2000, 'image/webp'),
      'https://loja.com/b.avif': image(3000, 'image/avif'),
      'https://loja.com/c.svg': image(1000, 'image/svg+xml')
    });
    expect(await d.resolve('https://loja.com/a.webp')).toBe(SHRUNK);
    expect(await d.resolve('https://loja.com/b.avif')).toBe(SHRUNK);
    expect(await d.resolve('https://loja.com/c.svg')).toBeNull();
    expect(shrunk).toEqual([2000, 3000]);
    expect(accepts).toEqual([IMAGE_ACCEPT, IMAGE_ACCEPT, IMAGE_ACCEPT]);
  });

  it('bytes sem tipo de imagem (S3, Firebase) vão para a redução, que decide se é foto; página HTML não', async () => {
    const { d, shrunk } = downloader({
      'https://bucket.com/foto': image(1200, 'application/octet-stream'),
      'https://bucket.com/semtipo': () => new Response(body(1300)),
      'https://bucket.com/svg': image(100, 'Image/SVG+XML; charset=utf-8'),
      'https://bucket.com/pagina': image(100, 'text/html; charset=utf-8')
    });
    expect(await d.resolve('https://bucket.com/foto')).toBe(SHRUNK);
    expect(await d.resolve('https://bucket.com/semtipo')).toBe(SHRUNK);
    expect(await d.resolve('https://bucket.com/svg')).toBeNull();
    expect(await d.resolve('https://bucket.com/pagina')).toBeNull();
    expect(shrunk).toEqual([1200, 1300]);
    expect(IMAGE_ACCEPT).toMatch(/image\/webp/);
  });

  it('registra por que cada foto ficou de fora, só com o domínio do link (nunca a foto nem o caminho)', async () => {
    const { d, logged } = downloader(
      {
        'https://loja.com/sumiu.jpg?token=SEGREDO': () => new Response('não', { status: 404 }),
        'https://loja.com/pagina': image(100, 'text/html; charset=utf-8'),
        'https://loja.com/lenta.jpg': () => new Promise<Response>(() => undefined)
      },
      { timeoutMs: 50 }
    );
    await d.resolve('https://loja.com/sumiu.jpg?token=SEGREDO');
    await d.resolve('https://loja.com/pagina');
    await d.resolve('https://loja.com/lenta.jpg');
    await d.resolve('http://192.168.0.10/foto.jpg');
    await d.resolve(`data:image/svg+xml;base64,${'A'.repeat(100)}`);
    expect(logged).toEqual([
      'Foto do PDF trocada pelo marcador: loja.com: respondeu 404.',
      'Foto do PDF trocada pelo marcador: loja.com: não é uma imagem (text/html).',
      'Foto do PDF trocada pelo marcador: loja.com: não respondeu em 0.05 s.',
      'Foto do PDF trocada pelo marcador: 192.168.0.10: não é um endereço público da internet.',
      'Foto do PDF trocada pelo marcador: foto do computador: SVG não vai para o PDF.'
    ]);
    expect(logged.join()).not.toContain('SEGREDO');
  });

  it('foto que não decodifica (ou erro ao reduzir) vira marcador, sem travar', async () => {
    const empty = downloader({ 'https://fotos.com/x.jpg': image(500) }, { shrink: async () => null });
    expect(await empty.d.resolve('https://fotos.com/x.jpg')).toBeNull();
    const broken = downloader({}, { shrink: async () => Promise.reject(new Error('decode')) });
    expect(await broken.d.resolve(`data:image/png;base64,${'A'.repeat(4000)}`)).toBeNull();
  });

  it('exige content-type de imagem e resposta OK', async () => {
    const { d } = downloader({
      'https://site.com/pagina': image(2000, 'text/html'),
      'https://site.com/sumiu.jpg': () => new Response('não', { status: 404, headers: { 'content-type': 'image/jpeg' } })
    });
    expect(await d.resolve('https://site.com/pagina')).toBeNull();
    expect(await d.resolve('https://site.com/sumiu.jpg')).toBeNull();
  });

  it('para no teto de tamanho, contado na leitura (sem confiar no content-length)', async () => {
    const { d, shrunk } = downloader({ 'https://fotos.com/enorme.jpg': image(150_000) });
    expect(await d.resolve('https://fotos.com/enorme.jpg')).toBeNull();
    expect(shrunk).toEqual([]);
  });

  it('tempo limite: um servidor que não responde vira marcador', async () => {
    const { d } = downloader(
      {
        'https://lento.com/a.jpg': () => new Promise<Response>(() => undefined)
      },
      { timeoutMs: 50 }
    );
    const started = Date.now();
    expect(await d.resolve('https://lento.com/a.jpg')).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('nunca baixa de endereço local ou privado, nem depois de um redirecionamento', async () => {
    const { d, asked } = downloader({
      'https://fotos.com/r': () => new Response(null, { status: 302, headers: { location: 'http://192.168.0.10/x.jpg' } }),
      'https://fotos.com/ok': () => new Response(null, { status: 301, headers: { location: '/final.jpg' } }),
      'https://fotos.com/final.jpg': image(500)
    });
    for (const url of ['http://localhost./a.jpg', 'http://100.64.0.1/a.jpg', 'http://localhost/a.jpg', 'http://127.0.0.1/a.jpg', 'http://10.0.0.2/a.jpg', 'http://192.168.1.5/a.jpg', 'http://169.254.169.254/latest', 'http://[::1]/a.jpg']) {
      expect(await d.resolve(url)).toBeNull();
    }
    expect(await d.resolve('https://fotos.com/r')).toBeNull();
    expect(await d.resolve('https://fotos.com/ok')).toBe(SHRUNK);
    expect(asked).toEqual(['https://fotos.com/r', 'https://fotos.com/ok', 'https://fotos.com/final.jpg']);
    expect(await d.resolve('file:///C:/Windows/win.ini')).toBeNull();
    expect(await d.resolve('não é um link')).toBeNull();
  });

  it('um nome que aponta (DNS) para a rede local também é recusado', async () => {
    const { d, asked } = downloader(
      { 'https://interno.exemplo.com/a.jpg': image(500), 'https://fotos.com/a.jpg': image(500) },
      { lookup: async (host) => (host === 'interno.exemplo.com' ? ['192.168.0.7'] : ['8.8.8.8']) }
    );
    expect(await d.resolve('https://interno.exemplo.com/a.jpg')).toBeNull();
    expect(await d.resolve('https://fotos.com/a.jpg')).toBe(SHRUNK);
    expect(asked).toEqual(['https://fotos.com/a.jpg']);
  });

  it('um DNS que não responde não passa do tempo limite da foto', async () => {
    const { d, asked } = downloader({ 'https://lento.com/a.jpg': image(500) }, { timeoutMs: 50, lookup: () => new Promise<string[]>(() => undefined) });
    const started = Date.now();
    expect(await d.resolve('https://lento.com/a.jpg')).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
    expect(asked).toEqual([]);
  });

  it('isPrivateHost', () => {
    for (const host of ['localhost', 'app.localhost', '127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.1', '192.168.0.1', '169.254.1.1', '0.0.0.0', '[::1]', 'fd00::1', 'fe80::1', 'localhost.', '100.64.0.1', '100.127.255.255']) {
      expect(isPrivateHost(host), host).toBe(true);
    }
    for (const host of ['fotos.com', 'fcbarcelona.com', 'fdx.com.br', '172.32.0.1', '8.8.8.8', 'i.imgur.com', '100.128.0.1', 'fotos.com.']) {
      expect(isPrivateHost(host), host).toBe(false);
    }
  });
});
