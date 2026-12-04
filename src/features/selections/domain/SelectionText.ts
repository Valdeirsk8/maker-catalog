/**
 * Formatos de texto da seleção (PDF, mensagens e nome do arquivo). Com espaço
 * comum depois do "R$": o `toLocaleString` usa um espaço especial, que chega
 * diferente no WhatsApp.
 */

const groupThousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** "R$ 14,00", "R$ 1.234,50". */
export function brl(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cents));
  return `${sign}R$ ${groupThousands(Math.trunc(abs / 100))},${String(abs % 100).padStart(2, '0')}`;
}

/** Sem os centavos quando são zero: "R$ 14", "R$ 14,50" (faixa de preço da capa). */
export function brlShort(cents: number): string {
  return Math.round(cents) % 100 === 0 ? `R$ ${groupThousands(Math.trunc(Math.abs(cents) / 100))}` : brl(cents);
}

/** "11/12" a partir de "2026-12-11". */
export function dayMonth(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

/** Primeiro nome: o único pedaço do nome da cliente que sai do computador. */
export function firstNameOf(name: string): string {
  return String(name ?? '').trim().split(/\s+/)[0] ?? '';
}

/** Escapa texto para HTML (o domínio não usa o `escapeHtml` da UI). */
export function escapeHtmlText(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
