import type { Clock } from '@shared/application/Clock';
import { DomainError } from '@shared/domain/DomainError';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import type { OrderEventRepository } from '../../domain/OrderEventRepository';
import type { OrderRepository } from '../../domain/OrderRepository';
import { OrderContacts } from '../OrderContacts';
import type { MarkAsPaidResultDTO } from '../OrdersService';
import { toOrderDTO } from '../orderMapper';

/**
 * Marca o pedido como "Pago Total". Devolve o valor recebido agora para que
 * a UI ofereça o lançamento automático no Fluxo de Caixa (sem digitação dupla).
 */
export class MarkOrderAsPaid {
  constructor(
    private readonly orders: OrderRepository,
    private readonly customers: CustomerRepository,
    private readonly events: OrderEventRepository,
    private readonly clock: Clock
  ) {}

  execute(id: string): MarkAsPaidResultDTO {
    const order = this.orders.findById(id);
    if (!order) throw new DomainError('Pedido não encontrado.');
    const contact = OrderContacts.of(this.customers, order).contactOf(order);
    const receipt = order.markAsPaid(contact.name);
    this.orders.save(order);
    return {
      order: toOrderDTO(order, this.clock.today(), contact, this.events.forOrder(order.id)),
      receivedCents: receipt.amountReceived.cents,
      cashDescription: receipt.description
    };
  }
}
