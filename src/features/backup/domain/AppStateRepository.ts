/** Porta de saída para o estado geral do app (primeira execução e dados de exemplo). */
export interface AppStateRepository {
  isInitialized(): boolean;
  markInitialized(): void;
  isDemo(): boolean;
  setDemo(isDemo: boolean): void;
}
