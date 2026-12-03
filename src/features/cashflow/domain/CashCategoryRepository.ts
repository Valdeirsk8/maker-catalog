import type { CashCategory } from './CashCategory';

/** Porta de saída (driven port) para persistência das categorias financeiras. */
export interface CashCategoryRepository {
  /** Padrão primeiro, depois as criadas pela usuária, na ordem de cadastro. */
  findAll(): CashCategory[];
  findById(id: string): CashCategory | undefined;
  save(category: CashCategory): void;
  delete(id: string): void;
  /** Apaga as categorias criadas pela usuária; as padrão ficam. */
  deleteCustom(): void;
}
