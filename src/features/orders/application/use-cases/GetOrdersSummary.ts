import type { Clock } from '@shared/application/Clock';
import { Money } from '@shared/domain/Money';
import type { OrderRepository } from '../../domain/OrderRepository';
import type { OrdersSummaryDTO } from '../OrdersService';

/** Indicadores do topo da fila: em aberto, urgentes e total a receber. */
export class GetOrdersSummary {
  constructor(
    private readonly orders: OrderRepository,
    private readonly clock: Clock
  ) {}

  execute(): OrdersSummaryDTO {
    const today = this.clock.today();
    const all = this.orders.findAll();
    return {
      openCount: all.filter((o) => o.isOpen()).length,
      urgentCount: all.filter((o) => o.isUrgent(today)).length,
      receivableCents: all.reduce((sum, o) => sum.add(o.pendingAmount()), Money.ZERO).cents
    };
  }
}
