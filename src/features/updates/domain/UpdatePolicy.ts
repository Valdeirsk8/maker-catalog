/** Quando procurar uma versão nova enquanto o app está aberto. */
export interface UpdatePolicy {
  /** Espera depois de abrir, para não disputar a inicialização com a usuária. */
  readonly firstCheckDelayMs: number;
  /** O app costuma ficar aberto o dia todo: verifica de novo de tempos em tempos. */
  readonly checkIntervalMs: number;
}

export const DEFAULT_UPDATE_POLICY: UpdatePolicy = {
  firstCheckDelayMs: 15_000,
  checkIntervalMs: 4 * 60 * 60 * 1000
};
