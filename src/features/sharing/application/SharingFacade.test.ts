import { describe, expect, it } from 'vitest';
import { buildWhatsAppUrl, toFileSlug } from '../domain/WhatsAppLink';
import { SharingFacade } from './SharingFacade';
import type { ClipboardPort, ExternalLinkPort, ImageFilePort } from './SharingService';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

function setup() {
  const calls: Record<string, unknown[]> = { text: [], image: [], open: [], save: [] };
  const clipboard: ClipboardPort = {
    writeText: async (t) => void calls.text!.push(t),
    writePngImage: async (b) => void calls.image!.push(b)
  };
  const links: ExternalLinkPort = { open: async (u) => void calls.open!.push(u) };
  const files: ImageFilePort = { savePng: async (n) => (calls.save!.push(n), `C:/${n}`) };
  return { sharing: new SharingFacade(clipboard, links, files), calls };
}

describe('WhatsAppLink', () => {
  it('adiciona DDI 55 e remove formatação do telefone', () => {
    expect(buildWhatsAppUrl('Oi', '(11) 98888-7777')).toBe('https://api.whatsapp.com/send?phone=5511988887777&text=Oi');
    expect(buildWhatsAppUrl('Oi', '5511988887777')).toContain('phone=5511988887777');
    // DDD 55 (RS): o número já começa com 55, mas ainda precisa do código do país.
    expect(buildWhatsAppUrl('Oi', '(55) 99999-8888')).toContain('phone=5555999998888');
    expect(buildWhatsAppUrl('', '11988887777')).toBe('https://api.whatsapp.com/send?phone=5511988887777&text=');
  });

  it('abre sem telefone quando ausente ou incompleto, codificando emojis', () => {
    expect(buildWhatsAppUrl('✨ R$ 12', '1234')).toBe(`https://api.whatsapp.com/send?text=${encodeURIComponent('✨ R$ 12')}`);
  });

  it('gera nomes de arquivo sem acentos', () => {
    expect(toFileSlug('Decoração Árvore 3D!')).toBe('decoracao-arvore-3d');
    expect(toFileSlug('***')).toBe('produto-3d');
  });
});

describe('SharingFacade', () => {
  it('copia imagem PNG decodificada e salva com nome amigável', async () => {
    const { sharing, calls } = setup();
    await sharing.copyImage(PNG);
    expect(calls.image![0]).toBeInstanceOf(Uint8Array);
    expect(await sharing.saveCardImage('Kit Dino', PNG)).toBe('C:/nessadaia-kit-dino.png');
  });

  it('recusa imagens que não são PNG em data URL', async () => {
    await expect(setup().sharing.copyImage('https://x/y.png')).rejects.toThrow('Imagem do card inválida.');
  });

  it('abre o WhatsApp com o link montado', async () => {
    const { sharing, calls } = setup();
    await sharing.openWhatsApp('Olá', '11977776666');
    expect(calls.open).toEqual(['https://api.whatsapp.com/send?phone=5511977776666&text=Ol%C3%A1']);
  });
});
