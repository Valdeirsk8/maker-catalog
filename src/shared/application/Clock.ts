import type { LocalDate } from '@shared/domain/LocalDate';

/** Porta de saída para obter a data atual (permite testes determinísticos). */
export interface Clock {
  today(): LocalDate;
}
