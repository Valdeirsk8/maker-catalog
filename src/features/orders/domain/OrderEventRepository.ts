import type { OrderEvent } from './OrderEvent';

/** Porta de saída da linha do tempo de contato dos pedidos. */
export interface OrderEventRepository {
  add(event: OrderEvent): void;
  /** Eventos do pedido, do mais antigo para o mais recente. */
  forOrder(orderId: string): OrderEvent[];
  /** Todos, do mais antigo para o mais recente. */
  findAll(): OrderEvent[];
  deleteForOrder(orderId: string): void;
  deleteAll(): void;
}
