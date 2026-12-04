import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { DomainError } from '@shared/domain/DomainError';
import { LocalDate } from '@shared/domain/LocalDate';
import { LocalDateTime } from '@shared/domain/LocalDateTime';
import type { AtelierProfileRepository } from '@features/atelier/domain/AtelierProfileRepository';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import { OrderEvent } from '../../domain/OrderEvent';
import type { OrderEventRepository } from '../../domain/OrderEventRepository';
import { OrderMessages } from '../../domain/OrderMessages';
import type { OrderRepository } from '../../domain/OrderRepository';
import { OrderContacts } from '../OrderContacts';
import type { ApproveOrderInput, ApproveOrderResultDTO } from '../OrdersService';
import { toOrderDTO } from '../orderMapper';

/**
 * "Cliente aprovou" no card: o orçamento vai para Aprovado / Na Fila (com o prazo combinado, se vier),
 * o evento entra na linha do tempo na mesma transação, e a resposta diz qual prévia oferecer:
 * a cobrança do sinal sugerido ou, sem sinal a cobrar, o aviso de Aprovado / Na Fila.
 */
export class ApproveOrder {
  constructor(
    private readonly orders: OrderRepository,
    private readonly customers: CustomerRepository,
    private readonly events: OrderEventRepository,
    private readonly atelier: AtelierProfileRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly uow: UnitOfWork
  ) {}

  execute(input: ApproveOrderInput): ApproveOrderResultDTO {
    const due = String(input.dueDate ?? '').trim();
    if (due && !LocalDate.isValid(due)) throw new DomainError('Informe um prazo de entrega válido ou deixe "A definir".');
    const now = this.clock.now();
    return this.uow.run(() => {
      const order = this.orders.findById(input.orderId);
      if (!order) throw new DomainError('Pedido não encontrado. Ele pode ter sido excluído.');
      order.approve(due ? LocalDate.parse(due) : null);
      this.orders.save(order);
      this.events.add(OrderEvent.approved(this.ids.next(), order.id, now, order.status));

      const deposit = OrderMessages.depositFor(order, this.atelier.get().depositPercent);
      const contact = OrderContacts.of(this.customers, order).contactOf(order);
      return {
        order: toOrderDTO(order, LocalDateTime.dateOf(now), contact, this.events.forOrder(order.id)),
        depositCents: deposit.cents,
        nextStage: deposit.isPositive() ? 'charge' : 'approved',
        pix: { kind: deposit.isPositive() ? 'deposit' : 'none' }
      };
    });
  }
}
