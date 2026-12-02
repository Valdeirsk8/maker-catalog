/** Porta de saída para geração de identificadores. */
export interface IdGenerator {
  next(): string;
}
