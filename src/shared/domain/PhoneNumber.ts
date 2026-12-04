import { digitsOnly } from './SearchText';

const COUNTRY_CODE = '55';

/**
 * Telefone (WhatsApp) brasileiro. Grava só os dígitos e mostra formatado.
 * Aceita DDD + número (10 ou 11 dígitos) ou o mesmo com o 55 na frente (12 ou 13).
 */
export const PhoneNumber = {
  /** Só os dígitos, como é gravado. */
  digits(raw: unknown): string {
    return digitsOnly(raw);
  },

  /** Vazio (sem WhatsApp) também é válido; o nome do campo é "opcional". */
  isValid(raw: unknown): boolean {
    const d = digitsOnly(raw);
    if (d.length === 0 || d.length === 10 || d.length === 11) return true;
    return (d.length === 12 || d.length === 13) && d.startsWith(COUNTRY_CODE);
  },

  /** Número nacional, sem o 55: serve para comparar telefones escritos de jeitos diferentes. */
  key(raw: unknown): string {
    const d = digitsOnly(raw);
    return (d.length === 12 || d.length === 13) && d.startsWith(COUNTRY_CODE) ? d.slice(2) : d;
  },

  /** "(11) 99999-8888". Números fora do padrão (dados antigos) aparecem como estão. */
  format(raw: unknown): string {
    const d = PhoneNumber.key(raw);
    if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
    if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return d;
  }
};
