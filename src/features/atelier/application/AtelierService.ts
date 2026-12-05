import type { PixKeyType } from '../domain/PixKey';

export interface AtelierProfileDTO {
  /** Nome do ateliê nas mensagens, imagens, PDF e vitrine; vazio = sem nome. */
  brandName: string;
  /** Nome do ateliê como vai no Pix (o nome do recebedor sugerido). */
  brandPixName: string;
  /** Só os dígitos, sem o 55; vazio = ainda não cadastrado. */
  whatsappPhone: string;
  /** "(11) 91234-5678", ou vazio. */
  whatsappFormatted: string;
  quoteValidityDays: number;
  /** Vazio = sem Pix. */
  pixKeyType: PixKeyType | '';
  /** Chave como vai no Pix; vazio = sem Pix. */
  pixKey: string;
  /** Nome do recebedor e cidade como vão no Pix (sem acentos, em maiúsculas). */
  pixName: string;
  pixCity: string;
  hasPix: boolean;
  /** Sinal sugerido, em %. */
  depositPercent: number;
  signature: string;
}

/** Os campos ausentes continuam como estão (o modal da seleção em PDF só manda WhatsApp e validade). */
export interface SaveAtelierProfileInput {
  whatsappPhone: string;
  quoteValidityDays: number;
  pixKeyType?: PixKeyType | '';
  pixKey?: string;
  pixName?: string;
  pixCity?: string;
  depositPercent?: number;
  signature?: string;
  brandName?: string;
}

/** Chave, nome e cidade do Pix como estão no formulário (ainda não salvos). */
export interface PixInput {
  pixKeyType: PixKeyType | '';
  pixKey: string;
  pixName: string;
  pixCity: string;
}

/** Conferência ao digitar: como o Pix vai sair, sem recusar nada. */
export interface PixCheckDTO {
  /** Nome e cidade como vão no Pix (podem estar vazios). */
  name: string;
  city: string;
  /** Problema da chave, do nome ou da cidade (só com chave preenchida). */
  error: string | null;
  /** Aviso que não bloqueia (chave CPF ou Celular). */
  warning: string | null;
}

/** "Testar Pix de R$ 0,01": o código para a dona pagar a si mesma. */
export interface PixTestDTO {
  code: string;
  amountCents: number;
  txid: string;
}

/** Porta de entrada (driving port) dos Dados do ateliê. */
export interface AtelierService {
  profile(): AtelierProfileDTO;
  saveProfile(input: SaveAtelierProfileInput): AtelierProfileDTO;
  /** Troca só o WhatsApp (pedido pelo modal da seleção em PDF). */
  saveWhatsApp(phone: string): AtelierProfileDTO;
  checkPix(input: PixInput): PixCheckDTO;
  testPix(input: PixInput): PixTestDTO;
}

export const ATELIER_FEATURE = 'atelier';
export const ATELIER_METHODS = ['profile', 'saveProfile', 'saveWhatsApp', 'checkPix', 'testPix'] as const satisfies readonly (keyof AtelierService)[];
