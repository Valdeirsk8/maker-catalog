import { DomainError } from '@shared/domain/DomainError';

export const PIX_KEY_TYPES = ['random', 'email', 'cnpj', 'cpf', 'phone'] as const;
export type PixKeyType = (typeof PIX_KEY_TYPES)[number];

export const PIX_KEY_TYPE_LABEL: Record<PixKeyType, string> = {
  random: 'Aleatória',
  email: 'E-mail',
  cnpj: 'CNPJ',
  cpf: 'CPF',
  phone: 'Celular'
};

/** Chaves que expõem um dado pessoal da dona em todas as cobranças. */
export const PIX_PERSONAL_KEY_WARNING = 'A chave vai em todas as cobranças: prefira chave aleatória, e-mail ou CNPJ.';

const MAX_KEY_LENGTH = 77;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EMAIL = /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/** Dígitos verificadores de CPF e CNPJ (módulo 11). O CNPJ alfanumérico usa o código ASCII − 48 de cada caractere. */
function checkDigit(body: string, weights: number[]): number {
  const sum = [...body].reduce((acc, ch, i) => acc + (ch.charCodeAt(0) - 48) * weights[i]!, 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

function isCpf(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const first = checkDigit(d.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]);
  const second = checkDigit(d.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d.endsWith(`${first}${second}`);
}

/** CNPJ numérico ou alfanumérico (12 caracteres A–Z/0–9 e 2 dígitos verificadores). */
function isCnpj(c: string): boolean {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(\d)\1{13}$/.test(c)) return false;
  const first = checkDigit(c.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  const second = checkDigit(c.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return c.endsWith(`${first}${second}`);
}

/** Celular brasileiro como chave Pix: +55, DDD (11 a 99) e 9 dígitos começando por 9. */
function phoneKey(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
  if (d.length === 10) throw new DomainError('Número fixo não serve como chave Pix: use o celular com DDD e o 9 na frente.');
  if (!/^[1-9][1-9]9\d{8}$/.test(d)) throw new DomainError('Chave Celular: informe o celular com DDD, como (11) 91234-5678.');
  return `+55${d}`;
}

/**
 * Chave Pix do ateliê, normalizada como o Banco Central espera.
 * Só existe chave válida: `PixKey.normalize` recusa o que não estiver no formato do tipo.
 */
export const PixKey = {
  isType(value: unknown): value is PixKeyType {
    return typeof value === 'string' && (PIX_KEY_TYPES as readonly string[]).includes(value);
  },

  normalize(type: PixKeyType, raw: unknown): string {
    const text = String(raw ?? '').trim();
    if (!text) throw new DomainError('Informe a chave Pix.');
    switch (type) {
      case 'cpf': {
        const d = text.replace(/[\s.\-/]/g, '');
        if (!isCpf(d)) throw new DomainError('Chave CPF inválida: confira os 11 dígitos.');
        return d;
      }
      case 'cnpj': {
        const c = text.replace(/[\s.\-/]/g, '').toUpperCase();
        if (!isCnpj(c)) throw new DomainError('Chave CNPJ inválida: confira os 14 caracteres.');
        return c;
      }
      case 'email': {
        const e = text.toLowerCase();
        if (e.length > MAX_KEY_LENGTH || !EMAIL.test(e)) throw new DomainError('Chave E-mail inválida.');
        return e;
      }
      case 'phone':
        return phoneKey(text);
      case 'random': {
        const hex = text.toLowerCase().replace(/[\s-]/g, '');
        if (!/^[0-9a-f]{32}$/.test(hex)) throw new DomainError('Chave aleatória inválida: são 32 letras e números, com ou sem hífens.');
        const uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
        if (!UUID.test(uuid)) throw new DomainError('Chave aleatória inválida.');
        return uuid;
      }
    }
  },

  /** Aviso (não bloqueia) para chaves que expõem CPF ou celular da dona. */
  warning(type: PixKeyType | ''): string | null {
    return type === 'cpf' || type === 'phone' ? PIX_PERSONAL_KEY_WARNING : null;
  }
};
