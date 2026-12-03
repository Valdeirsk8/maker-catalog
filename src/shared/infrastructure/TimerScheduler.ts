import type { Scheduler } from '@shared/application/Scheduler';

/** Agendador com os temporizadores do Node; `unref` para nunca segurar o app aberto. */
export class TimerScheduler implements Scheduler {
  after(delayMs: number, task: () => void): void {
    setTimeout(task, delayMs).unref();
  }

  every(intervalMs: number, task: () => void): void {
    setInterval(task, intervalMs).unref();
  }
}
