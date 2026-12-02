
/** Portas de saída: área de transferência, navegador externo e salvamento de arquivo. */
export interface ClipboardPort {
  writeText(text: string): Promise<void>;
  writePngImage(png: Uint8Array): Promise<void>;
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
  copyText(text: string): Promise<void>;
  copyImage(pngDataUrl: string): Promise<void>;
  saveCardImage(productName: string, pngDataUrl: string): Promise<string | null>;
  openWhatsApp(text: string, phone?: string): Promise<void>;
}

export const SHARING_FEATURE = 'sharing';
export const SHARING_METHODS = ['copyText', 'copyImage', 'saveCardImage', 'openWhatsApp'] as const satisfies readonly (keyof SharingService)[];
