import type { Clock } from '@shared/application/Clock';
import { LocalDate } from '@shared/domain/LocalDate';

export class SystemClock implements Clock {
  today(): LocalDate {
    return LocalDate.fromDate(new Date());
  }
}
