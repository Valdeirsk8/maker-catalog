import type { Selection } from './Selection';

/** Porta de saída (driven port) para as seleções salvas. */
export interface SelectionRepository {
  /** Fixadas primeiro; depois da mais nova (maior código) para a mais antiga. */
  findAll(): Selection[];
  findById(id: string): Selection | null;
  save(selection: Selection): void;
  delete(id: string): void;
  deleteAll(): void;
  /** Último código usado (0 = nenhum). Excluir uma seleção não o diminui: o código nunca é reciclado. */
  lastCode(): number;
  setLastCode(code: number): void;
}
