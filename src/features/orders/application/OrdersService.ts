import type { OrderSort } from '../domain/OrderSorting';
import type { DueState, PaymentStatus, ProductionStatus } from '../domain/OrderStatus';

export interface OrderDTO {
  id: string;
  client: string;
  phone: string;
  item: string;
  quantity: number;
  totalCents: number;
  /** AAAA-MM-DD, ou `null` quando o prazo é "A Definir". */
  dueDate: string | null;
  status: ProductionStatus;
  payment: PaymentStatus;
  notes: string;
  dueState: DueState;
  pendingCents: number;
}

export interface SaveOrderInput {
  id?: string | null;
  client: string;
  phone: string;
  item: string;
  quantity: number;
  totalCents: number;
  /** AAAA-MM-DD; `null` ou vazio = prazo "A Definir". */
  dueDate: string | null;
  status: ProductionStatus;
  payment: PaymentStatus;
  notes: string;
}

export interface OrderFilter {
  /** 'Ativos' = tudo que ainda não foi entregue. */
  status?: 'Todos' | 'Ativos' | ProductionStatus;
  payment?: 'Todos' | PaymentStatus;
  /** Cliente, telefone, produto ou observações (sem diferenciar maiúsculas nem acentos). */
  search?: string;
  /** Padrão: 'due-asc' (entrega mais próxima, entregues no fim). */
  sort?: OrderSort;
}

export interface OrdersSummaryDTO {
  openCount: number;
  urgentCount: number;
  receivableCents: number;
}

export interface MarkAsPaidResultDTO {
  order: OrderDTO;
  receivedCents: number;
  /** Descrição sugerida para o lançamento no fluxo de caixa. */
  cashDescription: string;
}

export interface OrderMessageDTO {
  text: string;
  phone: string;
}

/** Porta de entrada (driving port) da feature Pedidos & Prazos. */
export interface OrdersService {
  list(filter?: OrderFilter): OrderDTO[];
  summary(): OrdersSummaryDTO;
  get(id: string): OrderDTO | null;
  save(input: SaveOrderInput): OrderDTO;
  remove(id: string): void;
  changeStatus(id: string, status: ProductionStatus): OrderDTO;
  markAsPaid(id: string): MarkAsPaidResultDTO;
  statusMessage(id: string): OrderMessageDTO;
}

export const ORDERS_FEATURE = 'orders';
export const ORDERS_METHODS = [
  'list',
  'summary',
  'get',
  'save',
  'remove',
  'changeStatus',
  'markAsPaid',
  'statusMessage'
] as const satisfies readonly (keyof OrdersService)[];
