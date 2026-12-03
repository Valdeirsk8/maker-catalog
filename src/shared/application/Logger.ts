/** Porta de saída para registrar o que acontece em segundo plano (arquivo de log no app). */
export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}
