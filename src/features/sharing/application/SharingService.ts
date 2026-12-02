import { DomainError } from '@shared/domain/DomainError';
import { buildWhatsAppUrl, toFileSlug } from '../domain/WhatsAppLink';

/** Portas de saída: área de transferência, navegador externo e salvamento de arquivo. */
export interface ClipboardPort {
  writeText(text: string): void;
  writePngImage(png: Uint8Array): void;
}

export interface ExternalLinkPort {
  open(url: string): Promise<void>;
}

export interface ImageFilePort {
  /** Pergunta onde salvar; devolve o caminho ou null se a usuária cancelar. */
  savePng(defaultFileName: string, png: Uint8Array): Promise<string | null>;
}

/** Porta de entrada (driving port) da feature Compartilhamento. */
export interface SharingService {
  copyText(text: string): void;
  copyImage(pngDataUrl: string): void;
  saveCardImage(productName: string, pngDataUrl: string): Promise<string | null>;
  openWhatsApp(text: string, phone?: string): Promise<void>;
}

export const SHARING_FEATURE = 'sharing';
export const SHARING_METHODS = ['copyText', 'copyImage', 'saveCardImage', 'openWhatsApp'] as const satisfies readonly (keyof SharingService)[];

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

  copyText(text: string): void {
    this.clipboard.writeText(String(text ?? ''));
  }

  copyImage(pngDataUrl: string): void {
    this.clipboard.writePngImage(decodePngDataUrl(pngDataUrl));
  }

  saveCardImage(productName: string, pngDataUrl: string): Promise<string | null> {
    return this.files.savePng(`nessadaia-${toFileSlug(productName, 'card-3d')}.png`, decodePngDataUrl(pngDataUrl));
  }

  openWhatsApp(text: string, phone = ''): Promise<void> {
    return this.links.open(buildWhatsAppUrl(text, phone));
  }
}
