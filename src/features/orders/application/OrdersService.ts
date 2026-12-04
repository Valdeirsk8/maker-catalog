import type { OrderSort } from '../domain/OrderSorting';
import type { DueState, PaymentStatus, ProductionStatus } from '../domain/OrderStatus';

export interface OrderItemDTO {
  id: string;
  /** Produto do catálogo de onde veio (pode não existir mais). */
  productId: string | null;
  description: string;
  quantity: number;
  /** Subtotal da linha. */
  amountCents: number;
  /** AAAA-MM-DD; `null` nos itens que vieram da versão anterior. */
  addedOn: string | null;
}

export interface OrderDTO {
  id: string;
  customerId: string;
  /** Nome da cliente, do cadastro. */
  client: string;
  /** WhatsApp da cliente (só dígitos), do cadastro. */
  phone: string;
  items: OrderItemDTO[];
  /** Soma dos subtotais. */
  totalCents: number;
  /** Já recebido. */
  paidCents: number;
  /** Falta receber (nunca negativo). */
  pendingCents: number;
  /** Recebido além do total (só aviso). */
  overpaidCents: number;
  /** Calculado pelo valor recebido. */
  paymentStatus: PaymentStatus;
  /** AAAA-MM-DD, ou `null` quando o prazo é "A Definir". */
  dueDate: string | null;
  status: ProductionStatus;
  notes: string;
  dueState: DueState;
}

/** Item como o formulário envia: sem `id` é item novo (entra com a data de hoje). */
export interface OrderItemInput {
  id?: string | null;
  productId?: string | null;
  description: string;
  quantity: number;
  amountCents: number;
}

/** Cliente cadastrada junto com o pedido ("+ Cadastrar como nova cliente"). */
export interface NewCustomerInput {
  name: string;
  phone: string;
  address: string;
}

export interface SaveOrderInput {
  id?: string | null;
  /** Cliente já cadastrada. Informe esta OU `newCustomer`. */
  customerId?: string | null;
  /** Cliente nova, gravada na mesma transação do pedido. */
  newCustomer?: NewCustomerInput | null;
  items: OrderItemInput[];
  /** Quanto a cliente já pagou, no total (não só o que entrou agora). */
  paidCents: number;
  /** AAAA-MM-DD; `null` ou vazio = prazo "A Definir". */
  dueDate: string | null;
  status: ProductionStatus;
  notes: string;
}

/** Pedido salvo e quanto o recebido aumentou, para oferecer o lançamento no Fluxo de Caixa. */
export interface SaveOrderResultDTO {
  order: OrderDTO;
  /** Recebido depois − recebido antes (pedido novo: tudo o que já foi pago). */
  receivedDeltaCents: number;
  /** Descrição sugerida para o lançamento no fluxo de caixa. */
  cashDescription: string;
}

export interface OrderFilter {
  /** 'Ativos' = tudo que ainda não foi entregue. */
  status?: 'Todos' | 'Ativos' | ProductionStatus;
  payment?: 'Todos' | PaymentStatus;
  /** Só os pedidos desta cliente ("Ver pedidos" da aba Clientes). */
  customerId?: string;
  /** Cliente, telefone, itens ou observações (sem diferenciar maiúsculas nem acentos). */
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
  save(input: SaveOrderInput): SaveOrderResultDTO;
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
