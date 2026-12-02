import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { LocalDate } from '@shared/domain/LocalDate';

export class FixedClock implements Clock {
  private current: LocalDate;
  constructor(iso = '2026-12-02') {
    this.current = LocalDate.parse(iso);
  }
  today(): LocalDate {
    return this.current;
  }
  set(iso: string): void {
    this.current = LocalDate.parse(iso);
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private counter = 0;
  constructor(private readonly prefix = 'id') {}
  next(): string {
    this.counter += 1;
    return `${this.prefix}_${this.counter}`;
  }
}

export class ImmediateUnitOfWork implements UnitOfWork {
  run<T>(work: () => T): T {
    return work();
  }
}
