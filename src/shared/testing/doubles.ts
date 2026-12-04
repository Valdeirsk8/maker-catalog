import type { Logger } from '@shared/application/Logger';
import type { Scheduler } from '@shared/application/Scheduler';
import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { LocalDate } from '@shared/domain/LocalDate';
import { LocalDateTime } from '@shared/domain/LocalDateTime';

/** Relógio parado. `set('2026-12-05')` muda o dia (às 10:00); `set('2026-12-05T14:20')`, o dia e a hora. */
export class FixedClock implements Clock {
  private current!: string;
  constructor(iso = '2026-12-02') {
    this.set(iso);
  }
  today(): LocalDate {
    return LocalDate.parse(this.current.slice(0, 10));
  }
  now(): string {
    return this.current;
  }
  set(iso: string): void {
    this.current = iso.includes('T') ? LocalDateTime.parse(iso) : `${LocalDate.parse(iso).iso}T10:00:00`;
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

/** Agendador manual: guarda as tarefas e só as executa quando o teste manda. */
export class ManualScheduler implements Scheduler {
  readonly once: { delayMs: number; task: () => void }[] = [];
  readonly repeating: { intervalMs: number; task: () => void }[] = [];
  after(delayMs: number, task: () => void): void {
    this.once.push({ delayMs, task });
  }
  every(intervalMs: number, task: () => void): void {
    this.repeating.push({ intervalMs, task });
  }
  runOnce(): void {
    this.once.splice(0).forEach((t) => t.task());
  }
  tick(): void {
    this.repeating.forEach((t) => t.task());
  }
}

export class MemoryLogger implements Logger {
  readonly lines: string[] = [];
  info(message: string): void {
    this.lines.push(`info: ${message}`);
  }
  warn(message: string): void {
    this.lines.push(`warn: ${message}`);
  }
  error(message: string): void {
    this.lines.push(`error: ${message}`);
  }
}
