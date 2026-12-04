export interface AtelierProfileDTO {
  /** Só os dígitos, sem o 55; vazio = ainda não cadastrado. */
  whatsappPhone: string;
  /** "(66) 99632-9017", ou vazio. */
  whatsappFormatted: string;
  quoteValidityDays: number;
}

export interface SaveAtelierProfileInput {
  whatsappPhone: string;
  quoteValidityDays: number;
}

/** Porta de entrada (driving port) dos Dados do ateliê. */
export interface AtelierService {
  profile(): AtelierProfileDTO;
  saveProfile(input: SaveAtelierProfileInput): AtelierProfileDTO;
  /** Troca só o WhatsApp (pedido pelo modal da seleção em PDF). */
  saveWhatsApp(phone: string): AtelierProfileDTO;
}

export const ATELIER_FEATURE = 'atelier';
export const ATELIER_METHODS = ['profile', 'saveProfile', 'saveWhatsApp'] as const satisfies readonly (keyof AtelierService)[];
