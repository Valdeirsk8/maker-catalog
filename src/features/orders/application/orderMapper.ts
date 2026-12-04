import type { LocalDate } from '@shared/domain/LocalDate';
import type { Order, OrderContact } from '../domain/Order';
import type { OrderEvent } from '../domain/OrderEvent';
import { QuoteFollowUp } from '../domain/QuoteFollowUp';
import type { OrderDTO, OrderFollowUpDTO } from './OrdersService';

/** `events`: a linha do tempo (de um ou de vários pedidos), para a validade e o "sem resposta". */
export function toOrderDTO(order: Order, today: LocalDate, contact: OrderContact, events: readonly OrderEvent[] = []): OrderDTO {
  const p = order.toProps();
  return {
    id: p.id,
    customerId: p.customerId,
    client: contact.name,
    phone: contact.phone,
    items: p.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      description: i.description,
      quantity: i.quantity,
      amountCents: i.amount.cents,
      addedOn: i.addedOn?.iso ?? null
    })),
    totalCents: order.total().cents,
    paidCents: p.paid.cents,
    pendingCents: order.pendingAmount().cents,
    overpaidCents: order.overpaidAmount().cents,
    paymentStatus: order.paymentStatus(),
    dueDate: p.dueDate?.iso ?? null,
    status: p.status,
    notes: p.notes,
    dueState: order.dueState(today),
    followUp: followUpDTO(order, events, today)
  };
}

function followUpDTO(order: Order, events: readonly OrderEvent[], today: LocalDate): OrderFollowUpDTO | null {
  const state = QuoteFollowUp.of(order, events, today);
  return state && { ...state, validUntil: state.validUntil?.iso ?? null };
}
