import type { Order } from './Order';

/** Porta de saída (driven port) para persistência de pedidos. */
export interface OrderRepository {
  /** Todos os pedidos, do cadastro mais recente para o mais antigo. */
  findAll(): Order[];
  findById(id: string): Order | null;
  save(order: Order): void;
  delete(id: string): void;
  deleteAll(): void;
}
