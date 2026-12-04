import type { LocalDate } from '@shared/domain/LocalDate';
import type { Order, OrderContact } from '../domain/Order';
import type { OrderDTO } from './OrdersService';

export function toOrderDTO(order: Order, today: LocalDate, contact: OrderContact): OrderDTO {
  const p = order.toProps();
  return {
    id: p.id,
    customerId: p.customerId,
    client: contact.name,
    phone: contact.phone,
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
