import { DomainError } from './DomainError';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Data de calendário sem fuso horário (AAAA-MM-DD).
 * Usar o fuso local evita o bug do protótipo, em que `toISOString()`
 * (UTC) adiantava o dia após as 21h no horário de Brasília.
 */
export class LocalDate {
  private constructor(readonly iso: string) {}

  static parse(iso: string): LocalDate {
    const match = ISO_DATE.exec(String(iso ?? '').trim());
    if (!match) throw new DomainError(`Data inválida: "${iso}".`);
    const [, y, m, d] = match;
    const date = new Date(Number(y), Number(m) - 1, Number(d));
    if (date.getFullYear() !== Number(y) || date.getMonth() !== Number(m) - 1 || date.getDate() !== Number(d)) {
      throw new DomainError(`Data inválida: "${iso}".`);
    }
    return new LocalDate(`${y}-${m}-${d}`);
  }

  static isValid(iso: string): boolean {
    try {
      LocalDate.parse(iso);
      return true;
    } catch {
      return false;
    }
  }

  static fromDate(date: Date): LocalDate {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return new LocalDate(`${y}-${m}-${d}`);
  }

  addDays(days: number): LocalDate {
    const [y, m, d] = this.iso.split('-').map(Number);
    return LocalDate.fromDate(new Date(y!, m! - 1, d! + days));
  }

  /** Dias corridos de `this` até `other` (negativo se `other` vem antes). */
  daysUntil(other: LocalDate): number {
    const [y1, m1, d1] = this.iso.split('-').map(Number);
    const [y2, m2, d2] = other.iso.split('-').map(Number);
    return Math.round((Date.UTC(y2!, m2! - 1, d2!) - Date.UTC(y1!, m1! - 1, d1!)) / 86_400_000);
  }

  compare(other: LocalDate): number {
    return this.iso.localeCompare(other.iso);
  }

  isBefore(other: LocalDate): boolean {
    return this.compare(other) < 0;
  }

  equals(other: LocalDate): boolean {
    return this.iso === other.iso;
  }

  /** Mês no formato AAAA-MM. */
  get month(): string {
    return this.iso.slice(0, 7);
  }

  /** Formato brasileiro DD/MM/AAAA. */
  formatBR(): string {
    return formatDateBR(this.iso);
  }

  toString(): string {
    return this.iso;
  }
}

export function formatDateBR(iso: string | null | undefined): string {
  if (!iso) return '-';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
