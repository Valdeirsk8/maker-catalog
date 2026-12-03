/** Porta de saída para tarefas agendadas (permite testar sem esperar o relógio). */
export interface Scheduler {
  /** Executa uma vez, depois de `delayMs`. */
  after(delayMs: number, task: () => void): void;
  /** Executa a cada `intervalMs`. */
  every(intervalMs: number, task: () => void): void;
}
