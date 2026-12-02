import { DomainError } from '@shared/domain/DomainError';
import { buildWhatsAppUrl, toFileSlug } from '../domain/WhatsAppLink';
import type { ClipboardPort, ExternalLinkPort, ImageFilePort, SharingService } from './SharingService';

const PNG_DATA_URL = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/;

export function decodePngDataUrl(dataUrl: string): Uint8Array {
  const match = PNG_DATA_URL.exec(String(dataUrl ?? ''));
  if (!match) throw new DomainError('Imagem do card inválida.');
  return Uint8Array.from(atob(match[1]!), (c) => c.charCodeAt(0));
}

export class SharingFacade implements SharingService {
  constructor(
    private readonly clipboard: ClipboardPort,
    private readonly links: ExternalLinkPort,
    private readonly files: ImageFilePort
  ) {}

  copyText(text: string): Promise<void> {
    return this.clipboard.writeText(String(text ?? ''));
  }

  async copyImage(pngDataUrl: string): Promise<void> {
    await this.clipboard.writePngImage(decodePngDataUrl(pngDataUrl));
  }

  saveCardImage(productName: string, pngDataUrl: string): Promise<string | null> {
    return this.files.savePng(`nessadaia-${toFileSlug(productName, 'card-3d')}.png`, decodePngDataUrl(pngDataUrl));
  }

  openWhatsApp(text: string, phone = ''): Promise<void> {
    return this.links.open(buildWhatsAppUrl(text, phone));
  }
}
