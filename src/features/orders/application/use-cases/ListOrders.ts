import type { Clock } from '@shared/application/Clock';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import type { OrderEventRepository } from '../../domain/OrderEventRepository';
import type { OrderRepository } from '../../domain/OrderRepository';
import { QuoteFollowUp } from '../../domain/QuoteFollowUp';
import { isOrderSort, sortOrders } from '../../domain/OrderSorting';
import { OrderContacts } from '../OrderContacts';
import type { OrderDTO, OrderFilter } from '../OrdersService';
import { toOrderDTO } from '../orderMapper';

/** Fila de pedidos filtrada, buscada e ordenada (padrão: entrega mais próxima, entregues no fim). */
export class ListOrders {
  constructor(
    private readonly orders: OrderRepository,
    private readonly customers: CustomerRepository,
    private readonly events: OrderEventRepository,
    private readonly clock: Clock
  ) {}

  execute(filter: OrderFilter = {}): OrderDTO[] {
    const status = filter.status ?? 'Todos';
    const payment = filter.payment ?? 'Todos';
    const search = filter.search ?? '';
    const sort = isOrderSort(filter.sort) ? filter.sort : 'due-asc';
    const today = this.clock.today();
    const contacts = OrderContacts.all(this.customers);
    // Uma consulta só para a linha do tempo de todos os pedidos.
    const events = this.events.findAll();

    const found = this.orders.findAll().filter((o) => {
      if (filter.customerId && o.customerId !== filter.customerId) return false;
      if (status === 'Ativos' && !o.isOpen()) return false;
      if (status === 'Sem resposta' && !QuoteFollowUp.of(o, events, today)?.awaitingReply) return false;
      if (status !== 'Todos' && status !== 'Ativos' && status !== 'Sem resposta' && o.status !== status) return false;
      if (payment !== 'Todos' && o.paymentStatus() !== payment) return false;
      return o.matches(search, contacts.contactOf(o));
    });
    return sortOrders(found, sort, (o) => contacts.contactOf(o).name).map((o) => toOrderDTO(o, today, contacts.contactOf(o), events));
  }
}
