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
}
