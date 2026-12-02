import type { Clock } from '@shared/application/Clock';
import type { OrderRepository } from '../../domain/OrderRepository';
import type { OrderDTO, OrderFilter } from '../OrdersService';
import { toOrderDTO } from '../orderMapper';

/** Fila de pedidos filtrada e ordenada pelo prazo mais próximo. */
export class ListOrders {
  constructor(
    private readonly orders: OrderRepository,
    private readonly clock: Clock
  ) {}

  execute(filter: OrderFilter = {}): OrderDTO[] {
    const status = filter.status ?? 'Todos';
    const payment = filter.payment ?? 'Todos';
    const today = this.clock.today();

    return this.orders
      .findAll()
      .filter((o) => {
        if (status === 'Ativos' && !o.isOpen()) return false;
        if (status !== 'Todos' && status !== 'Ativos' && o.status !== status) return false;
        if (payment !== 'Todos' && o.payment !== payment) return false;
        return true;
      })
      .sort((a, b) => a.dueDate.compare(b.dueDate)) // sort estável: empate mantém o mais recente primeiro
      .map((o) => toOrderDTO(o, today));
  }
}
