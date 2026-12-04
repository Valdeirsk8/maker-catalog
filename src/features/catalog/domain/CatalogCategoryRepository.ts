import type { CatalogCategory } from './CatalogCategory';

/** Porta de saída (driven port) para persistência das categorias de produtos. */
export interface CatalogCategoryRepository {
  /** Padrão primeiro, depois as criadas pela usuária, na ordem de cadastro. */
  findAll(): CatalogCategory[];
  findById(id: string): CatalogCategory | undefined;
  save(category: CatalogCategory): void;
  delete(id: string): void;
  /** Apaga as categorias criadas pela usuária; as padrão ficam. */
  deleteCustom(): void;
}
