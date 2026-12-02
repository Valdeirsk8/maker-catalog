/** Porta de saída que executa um bloco de forma atômica (tudo ou nada). */
export interface UnitOfWork {
  run<T>(work: () => T): T;
}
