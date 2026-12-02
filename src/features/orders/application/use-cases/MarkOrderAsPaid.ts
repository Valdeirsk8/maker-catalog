import type { Clock } from '@shared/application/Clock';
import { DomainError } from '@shared/domain/DomainError';
import type { OrderRepository } from '../../domain/OrderRepository';
import type { MarkAsPaidResultDTO } from '../OrdersService';
import { toOrderDTO } from '../orderMapper';

/**
 * Marca o pedido como "Pago Total". Devolve o valor recebido agora para que
 * a UI ofereça o lançamento automático no Fluxo de Caixa (sem digitação dupla).
 */
export class MarkOrderAsPaid {
  constructor(
    private readonly orders: OrderRepository,
    private readonly clock: Clock
  ) {}

  execute(id: string): MarkAsPaidResultDTO {
    const order = this.orders.findById(id);
    if (!order) throw new DomainError('Pedido não encontrado.');
    const receipt = order.markAsPaid();
    this.orders.save(order);
    return {
      order: toOrderDTO(order, this.clock.today()),
      receivedCents: receipt.amountReceived.cents,
      cashDescription: receipt.description
    };
  }
}
