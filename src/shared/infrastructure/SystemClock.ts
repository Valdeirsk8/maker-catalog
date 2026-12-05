import type { Clock } from '@shared/application/Clock';
import { LocalDate } from '@shared/domain/LocalDate';
import { LocalDateTime } from '@shared/domain/LocalDateTime';

/**
 * Relógio do computador, no fuso local. `MAKER_CATALOG_NOW` (`AAAA-MM-DDTHH:mm[:ss]`) fixa a data
 * e a hora nos testes E2E (ex.: três dias depois de um orçamento enviado).
 */
export class SystemClock implements Clock {
  today(): LocalDate {
    return LocalDate.parse(this.now().slice(0, 10));
  }

  now(): string {
    const fixed = process.env.MAKER_CATALOG_NOW;
    if (fixed && LocalDateTime.isValid(fixed)) return LocalDateTime.parse(fixed);
    return LocalDateTime.fromDate(new Date());
  }
}
