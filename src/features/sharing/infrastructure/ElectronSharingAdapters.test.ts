import { beforeEach, describe, expect, it, vi } from 'vitest';

const openExternal = vi.fn(async () => undefined);
vi.mock('electron', () => ({
  shell: { openExternal },
  app: {},
  BrowserWindow: {},
  clipboard: {},
  ClipboardItem: class {},
  dialog: {}
}));

const { ElectronExternalLinks } = await import('./ElectronSharingAdapters');

describe('ElectronExternalLinks', () => {
  beforeEach(() => openExternal.mockClear());

  it('só abre links https://api.whatsapp.com/ (a lista de links permitidos não muda com as seleções em PDF)', async () => {
    const links = new ElectronExternalLinks();
    await links.open('https://api.whatsapp.com/send?phone=5511912345678&text=Oi');
    expect(openExternal).toHaveBeenCalledTimes(1);

    for (const url of ['https://wa.me/5511912345678', 'http://api.whatsapp.com/send', 'https://api.whatsapp.com.evil.com/', 'file:///C:/Seleções/L1.pdf']) {
      await expect(links.open(url), url).rejects.toThrow('Link externo não permitido');
    }
    expect(openExternal).toHaveBeenCalledTimes(1);
  });
});
