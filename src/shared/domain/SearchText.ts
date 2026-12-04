/** Texto para comparar em buscas: sem acentos, minúsculo e com espaços simples. */
export function normalizeSearchText(text: unknown): string {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Só os dígitos: "(11) 99999-8888" vira "11999998888". */
export function digitsOnly(text: unknown): string {
  return String(text ?? '').replace(/\D/g, '');
}

/** Quantos dígitos o termo precisa ter para também ser procurado num telefone. */
export const MIN_PHONE_SEARCH_DIGITS = 3;
