import { assertDomain } from '@shared/domain/DomainError';

export const PIX_NAME_MAX = 25;
export const PIX_CITY_MAX = 15;
const TXID_PREFIX = 'ND';
const TXID_MAX = 25;
const MAX_AMOUNT_CENTS = 9_999_999_999_99; // campo 54: até 13 caracteres

/**
 * Texto de nome e cidade como o Pix aceita: sem acentos, em maiúsculas, só `A–Z 0–9 espaço . - / &`,
 * com os espaços colapsados e cortado no limite. Pode ficar vazio (quem chama recusa).
 */
export function pixText(raw: unknown, max: number): string {
  return String(raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/[^A-Z0-9 .\-/&]/g, '')
    .replace(/ {2,}/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF, sem reflexão), em 4 hex maiúsculos. */
export function crc16(text: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;

/** Centavos inteiros em "54.00" (sem ponto flutuante). */
function amountText(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

export interface PixPayloadInput {
  /** Chave já normalizada (`PixKey.normalize`). */
  key: string;
  /** Já no formato do Pix (`pixText`). */
  name: string;
  city: string;
  /** 0 = sem valor (a cliente digita). */
  amountCents: number;
  txid: string;
}

/** BR Code estático do Pix (copia e cola), montado sem internet. */
export const PixPayload = {
  build({ key, name, city, amountCents, txid }: PixPayloadInput): string {
    const ascii = /^[\x20-\x7e]+$/;
    assertDomain(key.length > 0 && key.length <= 77 && ascii.test(key), 'Chave Pix inválida.');
    assertDomain(name.length > 0 && name.length <= PIX_NAME_MAX && ascii.test(name), 'Nome do recebedor do Pix inválido.');
    assertDomain(city.length > 0 && city.length <= PIX_CITY_MAX && ascii.test(city), 'Cidade do Pix inválida.');
    assertDomain(Number.isInteger(amountCents) && amountCents >= 0 && amountCents <= MAX_AMOUNT_CENTS, 'Valor do Pix inválido.');
    assertDomain(/^[A-Za-z0-9]{1,25}$/.test(txid) || txid === '***', 'Identificador do Pix inválido.');

    const account = field('00', 'br.gov.bcb.pix') + field('01', key);
    const payload =
      field('00', '01') +
      field('26', account) +
      field('52', '0000') +
      field('53', '986') +
      (amountCents > 0 ? field('54', amountText(amountCents)) : '') +
      field('58', 'BR') +
      field('59', name) +
      field('60', city) +
      field('62', field('05', txid)) +
      '6304';
    return payload + crc16(payload);
  },

  /** `ND` + até 23 letras e números do id do pedido (`ord_1` → `NDord1`); `***` se nada sobrar. */
  txidFor(orderId: string): string {
    const rest = String(orderId ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, TXID_MAX - TXID_PREFIX.length);
    return rest ? `${TXID_PREFIX}${rest}` : '***';
  },

  /** Confere o CRC de um código (usado nos testes e no "Testar Pix"). */
  isValid(code: string): boolean {
    return code.length > 8 && code.slice(-8, -4) === '6304' && crc16(code.slice(0, -4)) === code.slice(-4);
  }
};

export const PIX_TEST_TXID = 'NDTESTE';
export const PIX_TEST_AMOUNT_CENTS = 1;
