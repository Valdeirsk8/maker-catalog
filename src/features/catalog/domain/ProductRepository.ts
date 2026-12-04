import type { Product } from './Product';

/** Porta de saída (driven port) para persistência de produtos. */
export interface ProductRepository {
  /** Todos os produtos, do mais recente para o mais antigo. */
  findAll(): Product[];
  findById(id: string): Product | null;
  /** Insere (no topo da lista) ou atualiza mantendo a posição. */
  save(product: Product): void;
  delete(id: string): void;
  deleteAll(): void;
  /** Troca o nome da categoria em todos os produtos que a usam. */
  renameCategory(from: string, to: string): void;
  /**
   * Troca a etiqueta de chave `fromKey` por `to` em todos os produtos. Quem já
   * tinha as duas fica só com `to` (juntar). Mudar só a grafia também vale.
   */
  renameTag(fromKey: string, to: string): void;
  /** Tira a etiqueta de todos os produtos. */
  removeTag(key: string): void;
}
