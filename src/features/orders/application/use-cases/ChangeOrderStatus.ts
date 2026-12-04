import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { LocalDateTime } from '@shared/domain/LocalDateTime';
import { DomainError } from '@shared/domain/DomainError';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import { OrderEvent } from '../../domain/OrderEvent';
import type { OrderEventRepository } from '../../domain/OrderEventRepository';
import type { OrderRepository } from '../../domain/OrderRepository';
import type { ProductionStatus } from '../../domain/OrderStatus';
import { OrderContacts } from '../OrderContacts';
import type { OrderDTO } from '../OrdersService';
import { toOrderDTO } from '../orderMapper';

/** Troca rápida do status de produção direto no cartão do pedido (a mudança entra na linha do tempo). */
export class ChangeOrderStatus {
  constructor(
    private readonly orders: OrderRepository,
    private readonly customers: CustomerRepository,
    private readonly events: OrderEventRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly uow: UnitOfWork
  ) {}

  execute(id: string, status: ProductionStatus): OrderDTO {
    const now = this.clock.now();
    return this.uow.run(() => {
      const order = this.orders.findById(id);
      if (!order) throw new DomainError('Pedido não encontrado.');
      const before = order.status;
      order.changeStatus(status);
      this.orders.save(order);
      if (order.status !== before) this.events.add(OrderEvent.statusChanged(this.ids.next(), order.id, now, order.status));
      return toOrderDTO(order, LocalDateTime.dateOf(now), OrderContacts.of(this.customers, order).contactOf(order), this.events.forOrder(order.id));
    });
  }
}
