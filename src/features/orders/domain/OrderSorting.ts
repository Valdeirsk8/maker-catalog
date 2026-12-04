import type { Order } from './Order';

export const ORDER_SORTS = ['due-asc', 'due-desc', 'recent', 'client'] as const;
export type OrderSort = (typeof ORDER_SORTS)[number];

export const isOrderSort = (v: unknown): v is OrderSort => ORDER_SORTS.includes(v as OrderSort);

/** Grupos da ordem por entrega: com prazo, "A Definir", entregues com data e entregues sem data. */
function dueGroup(order: Order): number {
  const delivered = !order.isOpen();
  if (!delivered) return order.dueDate ? 0 : 1;
  return order.dueDate ? 2 : 3;
}

type Ranked = { order: Order; recency: number };

/** Prazo na direção pedida, só para pedidos com data; `null` nunca é comparado. */
function byDue(a: Order, b: Order, direction: 1 | -1): number {
  return a.dueDate && b.dueDate ? direction * a.dueDate.compare(b.dueDate) : 0;
}

function compareByDue(direction: 1 | -1) {
  return (a: Ranked, b: Ranked): number => {
    const group = dueGroup(a.order) - dueGroup(b.order);
    if (group !== 0) return group;
    // Entregues: do prazo mais recente para o mais antigo, nas duas direções.
    const due = dueGroup(a.order) === 2 ? byDue(a.order, b.order, -1) : byDue(a.order, b.order, direction);
    return due !== 0 ? due : a.recency - b.recency;
  };
}

const clientCollator = new Intl.Collator('pt-BR', { sensitivity: 'base' });

function comparator(sort: OrderSort, clientName: (order: Order) => string): (a: Ranked, b: Ranked) => number {
  switch (sort) {
    case 'due-desc':
      return compareByDue(-1);
    case 'recent':
      return (a, b) => a.recency - b.recency;
    case 'client':
      return (a, b) => clientCollator.compare(clientName(a.order), clientName(b.order)) || compareByDue(1)(a, b);
    default:
      return compareByDue(1);
  }
}

/**
 * Ordena a Fila. Recebe os pedidos na ordem do repositório (cadastro mais
 * recente primeiro), que desempata qualquer comparação.
 *
 * Nas ordens por entrega: primeiro os não entregues com prazo, depois os
 * "A Definir", por último os entregues (do prazo mais recente ao mais antigo,
 * e os sem data no fim).
 */
export function sortOrders(orders: readonly Order[], sort: OrderSort, clientName: (order: Order) => string): Order[] {
  return orders
    .map((order, recency) => ({ order, recency }))
    .sort(comparator(sort, clientName))
    .map((r) => r.order);
}
