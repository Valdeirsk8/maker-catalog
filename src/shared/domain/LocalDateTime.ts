import { DomainError } from './DomainError';
import { LocalDate } from './LocalDate';

const ISO_DATE_TIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/** Data e hora local sem fuso, como texto `AAAA-MM-DDTHH:mm:ss` (ordena como texto). */
export const LocalDateTime = {
  /** Aceita com ou sem os segundos; devolve sempre com os segundos. */
  parse(raw: unknown): string {
    const match = ISO_DATE_TIME.exec(String(raw ?? '').trim());
    if (!match) throw new DomainError(`Data e hora inválidas: "${String(raw ?? '')}".`);
    const [, date, h, m, s = '00'] = match;
    LocalDate.parse(date!);
    if (Number(h) > 23 || Number(m) > 59 || Number(s) > 59) throw new DomainError(`Data e hora inválidas: "${String(raw)}".`);
    return `${date}T${h}:${m}:${s}`;
  },

  isValid(raw: unknown): boolean {
    try {
      LocalDateTime.parse(raw);
      return true;
    } catch {
      return false;
    }
  },

  fromDate(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${LocalDate.fromDate(date).iso}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  },

  dateOf(dateTime: string): LocalDate {
    return LocalDate.parse(dateTime.slice(0, 10));
  }
};
