import type { Clock } from '@shared/application/Clock';
import type { OrderRepository } from '../../domain/OrderRepository';
import { isOrderSort, sortOrders } from '../../domain/OrderSorting';
import type { OrderDTO, OrderFilter } from '../OrdersService';
import { toOrderDTO } from '../orderMapper';

/** Fila de pedidos filtrada, buscada e ordenada (padrão: entrega mais próxima, entregues no fim). */
export class ListOrders {
  constructor(
    private readonly orders: OrderRepository,
    private readonly clock: Clock
  ) {}

  execute(filter: OrderFilter = {}): OrderDTO[] {
    const status = filter.status ?? 'Todos';
    const payment = filter.payment ?? 'Todos';
    const search = filter.search ?? '';
    const sort = isOrderSort(filter.sort) ? filter.sort : 'due-asc';
    const today = this.clock.today();

    const found = this.orders.findAll().filter((o) => {
      if (status === 'Ativos' && !o.isOpen()) return false;
      if (status !== 'Todos' && status !== 'Ativos' && o.status !== status) return false;
      if (payment !== 'Todos' && o.payment !== payment) return false;
      return o.matches(search);
    });
    return sortOrders(found, sort).map((o) => toOrderDTO(o, today));
  }
}
