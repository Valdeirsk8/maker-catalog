import type { Clock } from '@shared/application/Clock';
import { DomainError } from '@shared/domain/DomainError';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import type { OrderRepository } from '../../domain/OrderRepository';
import type { ProductionStatus } from '../../domain/OrderStatus';
import { OrderContacts } from '../OrderContacts';
import type { OrderDTO } from '../OrdersService';
import { toOrderDTO } from '../orderMapper';

/** Troca rápida do status de produção direto no cartão do pedido. */
export class ChangeOrderStatus {
  constructor(
    private readonly orders: OrderRepository,
    private readonly customers: CustomerRepository,
    private readonly clock: Clock
  ) {}

  execute(id: string, status: ProductionStatus): OrderDTO {
    const order = this.orders.findById(id);
    if (!order) throw new DomainError('Pedido não encontrado.');
    order.changeStatus(status);
    this.orders.save(order);
    return toOrderDTO(order, this.clock.today(), OrderContacts.of(this.customers, order).contactOf(order));
  }
}
