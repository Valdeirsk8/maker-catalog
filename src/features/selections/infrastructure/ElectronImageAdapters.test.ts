import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Pedido falso do `net.request`: o teste decide quando chega a resposta, o redirecionamento ou o erro. */
class FakeRequest extends EventEmitter {
  headers: Record<string, string> = {};
  aborted = false;
  ended = false;
  constructor(readonly options: Record<string, unknown>) {
    super();
  }
  setHeader(name: string, value: string) {
    this.headers[name.toLowerCase()] = value;
  }
  end() {
    this.ended = true;
  }
  abort() {
    this.aborted = true;
  }
}

class FakeIncoming extends EventEmitter {
  constructor(
    readonly statusCode: number,
    readonly headers: Record<string, string | string[]>
  ) {
    super();
  }
}

const requests: FakeRequest[] = [];

/** Janela falsa: `script` decide o que cada executeJavaScript devolve. */
type Script = () => Promise<unknown>;
const scripts: Script[] = [];
const windows: FakeWindow[] = [];
let failLoad = false;
let running = 0;
let maxRunning = 0;

class FakeWindow {
  destroyed = false;
  handlers: Record<string, () => void> = {};
  /** Simula o renderer caindo (imagem gigante): o Electron avisa e a janela é destruída. */
  crash() {
    this.handlers['render-process-gone']?.();
  }
  webContents = {
    setWindowOpenHandler: vi.fn(),
    on: (event: string, handler: () => void) => void (this.handlers[event] = handler),
    executeJavaScript: async () => {
      running++;
      maxRunning = Math.max(maxRunning, running);
      try {
        return await (scripts.shift() ?? (async () => 'data:image/jpeg;base64,OK'))();
      } finally {
        running--;
      }
    }
  };
  constructor() {
    windows.push(this);
  }
  async loadURL() {
    if (failLoad) throw new Error('não carregou');
  }
  isDestroyed() {
    return this.destroyed;
  }
  destroy() {
    this.destroyed = true;
  }
}

vi.mock('electron', () => ({
  app: { getPath: () => '' },
  shell: {},
  BrowserWindow: FakeWindow,
  net: {
    request: (options: Record<string, unknown>) => {
      const request = new FakeRequest(options);
      requests.push(request);
      return request;
    }
  }
}));

const { ChromiumImageShrinker, chromiumFetch } = await import('./ElectronSelectionAdapters');

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  requests.length = 0;
  scripts.length = 0;
  windows.length = 0;
  failLoad = false;
  running = 0;
  maxRunning = 0;
});

afterEach(() => vi.useRealTimers());

describe('chromiumFetch', () => {
  it('pede pela rede do Chromium, sem cookies nem credenciais, com os cabeçalhos dados, e lê o corpo', async () => {
    const pending = chromiumFetch('https://loja.com/a.webp', { headers: { Accept: 'image/webp' } });
    const request = requests[0]!;
    expect(request.options).toMatchObject({ url: 'https://loja.com/a.webp', redirect: 'manual', credentials: 'omit', useSessionCookies: false });
    expect(request.headers).toEqual({ accept: 'image/webp' });
    expect(request.ended).toBe(true);

    const incoming = new FakeIncoming(200, { 'content-type': 'image/webp', 'x-varios': ['a', 'b'] });
    request.emit('response', incoming);
    const response = await pending;
    incoming.emit('data', Buffer.from([1, 2]));
    incoming.emit('data', Buffer.from([3]));
    incoming.emit('end');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/webp');
    expect(response.headers.get('x-varios')).toBe('a, b');
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1, 2, 3]);
  });

  it('redirecionamento: devolve o 3xx com o Location e para o pedido', async () => {
    const pending = chromiumFetch('https://encurta.com/x');
    requests[0]!.emit('redirect', 302, 'GET', 'https://loja.com/a.jpg');
    const response = await pending;
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('https://loja.com/a.jpg');
    expect(requests[0]!.aborted).toBe(true);
  });

  it('Location inválido ou status sem corpo (204, 205, 304) não derrubam o app', async () => {
    const invalid = chromiumFetch('https://encurta.com/x');
    requests[0]!.emit('redirect', 302, 'GET', 'https://a\u0000b');
    await expect(invalid).rejects.toThrow();
    expect(requests[0]!.aborted).toBe(true);

    for (const status of [204, 205, 304]) {
      const pending = chromiumFetch('https://loja.com/a.jpg');
      requests.at(-1)!.emit('response', new FakeIncoming(status, {}));
      const response = await pending;
      expect(response.status).toBe(status);
      expect(response.body).toBeNull();
      expect(requests.at(-1)!.aborted).toBe(true);
    }
  });

  it('o sinal interrompe antes da resposta (rejeita) e no meio do corpo (a leitura falha)', async () => {
    const before = new AbortController();
    const pending = chromiumFetch('https://loja.com/a.jpg', { signal: before.signal });
    before.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(requests[0]!.aborted).toBe(true);

    const during = new AbortController();
    const second = chromiumFetch('https://loja.com/b.jpg', { signal: during.signal });
    const incoming = new FakeIncoming(200, { 'content-type': 'image/jpeg' });
    requests[1]!.emit('response', incoming);
    const reader = (await second).body!.getReader();
    incoming.emit('data', Buffer.from([1]));
    expect((await reader.read()).value).toEqual(new Uint8Array([1]));
    during.abort();
    await expect(reader.read()).rejects.toMatchObject({ name: 'AbortError' });
    expect(requests[1]!.aborted).toBe(true);

    await expect(chromiumFetch('https://loja.com/c.jpg', { signal: AbortSignal.abort() })).rejects.toMatchObject({ name: 'AbortError' });
    expect(requests).toHaveLength(2);
  });

  it('cancelar o corpo (foto grande demais, não é imagem) para o download no Chromium', async () => {
    const pending = chromiumFetch('https://loja.com/enorme.jpg');
    const incoming = new FakeIncoming(200, { 'content-type': 'image/jpeg' });
    requests[0]!.emit('response', incoming);
    await (await pending).body!.cancel();
    expect(requests[0]!.aborted).toBe(true);
    // O que ainda estava a caminho quando o download foi parado é ignorado, sem erro no processo principal.
    expect(() => {
      incoming.emit('data', Buffer.from([1]));
      incoming.emit('end');
      incoming.emit('error', new Error('net::ERR_ABORTED'));
    }).not.toThrow();

    const notFound = chromiumFetch('https://loja.com/sumiu.jpg');
    const empty = new FakeIncoming(204, {});
    requests[1]!.emit('response', empty);
    await notFound;
    expect(() => empty.emit('error', new Error('net::ERR_ABORTED'))).not.toThrow();
  });

  it('conexão que cai no meio do corpo ou dá erro não fica esperando; "close" logo após o envio não é falha', async () => {
    const pending = chromiumFetch('https://loja.com/a.jpg');
    const incoming = new FakeIncoming(200, { 'content-type': 'image/jpeg' });
    requests[0]!.emit('response', incoming);
    const reader = (await pending).body!.getReader();
    incoming.emit('aborted');
    // Não é o tempo limite: o log diz que a conexão caiu.
    await expect(reader.read()).rejects.toThrow('a conexão caiu no meio do download');

    // O Electron emite "close" assim que o pedido é enviado, antes da resposta.
    const closed = chromiumFetch('https://loja.com/b.jpg');
    requests[1]!.emit('close');
    requests[1]!.emit('response', new FakeIncoming(200, { 'content-type': 'image/jpeg' }));
    expect((await closed).status).toBe(200);

    const failed = chromiumFetch('https://loja.com/c.jpg');
    requests[2]!.emit('error', new Error('net::ERR_CERT_AUTHORITY_INVALID'));
    await expect(failed).rejects.toThrow('net::ERR_CERT_AUTHORITY_INVALID');
  });
});

describe('ChromiumImageShrinker', () => {
  it('uma janela para as fotos de uma geração, uma foto por vez, fechada pouco depois da última', async () => {
    const shrinker = new ChromiumImageShrinker({ idleMs: 20 });
    const results = await Promise.all([1, 2, 3].map((n) => shrinker.shrink(new Uint8Array([n]))));
    expect(results).toEqual(Array(3).fill('data:image/jpeg;base64,OK'));
    expect(windows).toHaveLength(1);
    expect(maxRunning).toBe(1);
    expect(windows[0]!.destroyed).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(windows[0]!.destroyed).toBe(true);
  });

  it('uma foto que trava vira marcador sozinha: a janela é trocada e as outras saem', async () => {
    const shrinker = new ChromiumImageShrinker({ timeoutMs: 30, idleMs: 1000 });
    scripts.push(
      async () => 'data:image/jpeg;base64,A',
      () => new Promise(() => undefined),
      async () => 'data:image/jpeg;base64,C'
    );
    const results = await Promise.all([1, 2, 3].map((n) => shrinker.shrink(new Uint8Array([n]))));
    expect(results).toEqual(['data:image/jpeg;base64,A', null, 'data:image/jpeg;base64,C']);
    expect(windows).toHaveLength(2);
    expect(windows[0]!.destroyed).toBe(true);
    shrinker.dispose();
    await tick();
    expect(windows[1]!.destroyed).toBe(true);
  });

  it('o que não é JPEG (decodificação falhou) vira marcador; a janela que não carrega é destruída', async () => {
    const shrinker = new ChromiumImageShrinker({ idleMs: 1000 });
    scripts.push(
      async () => null,
      async () => Promise.reject(new Error('InvalidStateError'))
    );
    expect(await shrinker.shrink(new Uint8Array([1]))).toBeNull();
    expect(await shrinker.shrink(new Uint8Array([2]))).toBeNull();

    failLoad = true;
    const broken = new ChromiumImageShrinker({ idleMs: 1000 });
    expect(await broken.shrink(new Uint8Array([3]))).toBeNull();
    expect(windows.at(-1)!.destroyed).toBe(true);
    failLoad = false;
    expect(await broken.shrink(new Uint8Array([4]))).toBe('data:image/jpeg;base64,OK');
    shrinker.dispose();
    broken.dispose();
  });

  it('a foto que derruba a janela vira marcador; a seguinte converte numa janela nova', async () => {
    const shrinker = new ChromiumImageShrinker({ idleMs: 1000 });
    scripts.push(async () => {
      windows[0]!.crash();
      throw new Error('Render frame was disposed');
    });
    const results = await Promise.all([1, 2].map((n) => shrinker.shrink(new Uint8Array([n]))));
    expect(results).toEqual([null, 'data:image/jpeg;base64,OK']);
    expect(windows).toHaveLength(2);
    expect(windows[0]!.destroyed).toBe(true);

    // A janela também pode cair entre uma foto e outra.
    windows[1]!.crash();
    expect(await shrinker.shrink(new Uint8Array([3]))).toBe('data:image/jpeg;base64,OK');
    expect(windows).toHaveLength(3);
    shrinker.dispose();
  });

  it('depois de dispose (app fechando), fecha a janela e não abre outra', async () => {
    const shrinker = new ChromiumImageShrinker({ idleMs: 1000 });
    await shrinker.shrink(new Uint8Array([1]));
    shrinker.dispose();
    await tick();
    expect(windows[0]!.destroyed).toBe(true);
    expect(await shrinker.shrink(new Uint8Array([2]))).toBeNull();
    expect(windows).toHaveLength(1);
  });
});
