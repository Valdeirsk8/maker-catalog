export { formatBRL } from '@shared/domain/Money';
export { formatDateBR } from '@shared/domain/LocalDate';

/** Data local de hoje (+/- dias) em AAAA-MM-DD. */
export function todayISO(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Converte o valor digitado em reais ("12.5") para centavos. */
export function reaisToCents(value: string): number {
  const n = parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** Valor em centavos para preencher um input numérico ("12.50"). */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** "04/12 14:20" a partir de `AAAA-MM-DDTHH:mm:ss` (data e hora local). */
export function formatDayMonthTime(at: string): string {
  const [y, m, d] = at.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m} ${at.slice(11, 16)}` : at;
}
