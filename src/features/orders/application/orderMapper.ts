import type { LocalDate } from '@shared/domain/LocalDate';
import type { Order } from '../domain/Order';
import type { OrderDTO } from './OrdersService';

export function toOrderDTO(order: Order, today: LocalDate): OrderDTO {
  const p = order.toProps();
  return {
    id: p.id,
    client: p.client,
    phone: p.phone,
    item: p.item,
    quantity: p.quantity,
    totalCents: p.total.cents,
    dueDate: p.dueDate?.iso ?? null,
    status: p.status,
    payment: p.payment,
    notes: p.notes,
    dueState: order.dueState(today),
    pendingCents: order.pendingAmount().cents
  };
}
