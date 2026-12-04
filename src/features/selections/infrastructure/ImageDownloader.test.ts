import { describe, expect, it } from 'vitest';
import { ImageDownloader, isPrivateHost } from './ImageDownloader';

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
  const fetch = (async (input: URL | string, init?: RequestInit) => {
    const url = String(input);
    asked.push(url);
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
  return { fetch, asked };
}

const image = (bytes = 2000, type = 'image/jpeg') => () => new Response(body(bytes), { headers: { 'content-type': type } });

function downloader(
  routes: Record<string, () => Response | Promise<Response>>,
  over: { timeoutMs?: number; lookup?: (host: string) => Promise<string[]> } = {}
) {
  const server = fakeFetch(routes);
  const shrunk: number[] = [];
  const d = new ImageDownloader({
    fetch: server.fetch,
    shrink: (bytes) => (shrunk.push(bytes.byteLength), SHRUNK),
    timeoutMs: over.timeoutMs ?? 200,
    maxBytes: 100_000,
    passThroughBytes: 1000,
    lookup: over.lookup
  });
  return { d, asked: server.asked, shrunk };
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
