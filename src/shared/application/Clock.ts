import type { LocalDate } from '@shared/domain/LocalDate';

/** Porta de saída para obter a data e a hora atuais (permite testes determinísticos). */
export interface Clock {
  today(): LocalDate;
  /** Data e hora local, `AAAA-MM-DDTHH:mm:ss` (ordenável e fácil de exibir). */
  now(): string;
}
