import type { OrderEventKind } from '../domain/OrderEvent';
import type { MessageImageTitle, MessageStage, PixKind } from '../domain/OrderMessages';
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
  /** Orçamento já aberto no WhatsApp: validade prometida e dias sem resposta. `null` fora do Orçamento ou nunca enviado. */
  followUp: OrderFollowUpDTO | null;
}

export interface OrderFollowUpDTO {
  /** AAAA-MM-DDTHH:mm:ss do último envio do orçamento (ou da retomada). */
  lastSentAt: string;
  /** AAAA-MM-DD prometido nesse envio. */
  validUntil: string | null;
  expired: boolean;
  daysSinceSent: number;
  /** Há 3 dias corridos ou mais sem resposta: oferece "Retomar conversa". */
  awaitingReply: boolean;
}

/** Um passo da linha do tempo de contato, já em texto. */
export interface OrderEventDTO {
  id: string;
  /** AAAA-MM-DDTHH:mm:ss. */
  at: string;
  kind: OrderEventKind;
  /** "Orçamento aberto no WhatsApp · Pix R$ 54,00 · válido até 11/12". */
  text: string;
}

export interface ApproveOrderInput {
  orderId: string;
  /** Prazo combinado na aprovação (AAAA-MM-DD); vazio/ausente mantém o atual. */
  dueDate?: string | null;
}

export interface ApproveOrderResultDTO {
  order: OrderDTO;
  /** Sinal sugerido a cobrar agora (0 = nada a cobrar de sinal). */
  depositCents: number;
  /** Prévia a oferecer: Cobrança do sinal, ou o aviso de Aprovado / Na Fila. */
  nextStage: MessageStage;
  /** Pix da prévia oferecida. */
  pix: PixChoice;
}

/** "Abrir no WhatsApp" da prévia: entra na linha do tempo. */
export interface MessageOpenedInput {
  orderId: string;
  stage: MessageStage;
  /** Valor do Pix deste envio (0 = sem Pix). */
  amountCents: number;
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
  /** 'Ativos' = tudo que ainda não foi entregue; 'Sem resposta' = orçamentos enviados há 3+ dias. */
  status?: 'Todos' | 'Ativos' | 'Sem resposta' | ProductionStatus;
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

/** Valor do Pix deste envio; `custom` traz o valor digitado. */
export interface PixChoice {
  kind: PixKind;
  amountCents?: number;
}

export interface OrderMessageInput {
  orderId: string;
  /** Padrão: a etapa do status (ou Cobrança, quando Pronto/Entregue tem saldo). */
  stage?: MessageStage;
  /** Padrão: o da etapa (sinal sugerido no orçamento, restante na cobrança...). */
  pix?: PixChoice;
}

/** O que vai na imagem do orçamento/cobrança: nunca observações, endereço ou telefone. */
export interface OrderMessageImageDTO {
  /** Nome do ateliê no cabeçalho; vazio = sem nome. */
  brandName: string;
  title: MessageImageTitle;
  firstName: string;
  items: { quantity: number; description: string; amountCents: number }[];
  totalCents: number;
  /** AAAA-MM-DD; `null` = "A Definir". */
  dueDate: string | null;
  /** AAAA-MM-DD, só no orçamento e na retomada. */
  validUntil: string | null;
  paidCents: number;
  pendingCents: number;
}

/** Prévia de uma mensagem para a cliente (nada é enviado sozinho). */
export interface OrderMessageDTO {
  orderId: string;
  stage: MessageStage;
  stageLabel: string;
  recipient: {
    customerId: string;
    name: string;
    firstName: string;
    /** Só os dígitos; vazio = cliente sem WhatsApp. */
    phone: string;
    phoneFormatted: string;
    /** Telefone completo, com DDD: dá para abrir a conversa (um número antigo sem DDD não serve). */
    hasWhatsApp: boolean;
  };
  /** Roteiro da etapa, já com a assinatura. */
  text: string;
  pix: {
    /** Há saldo e chave cadastrada: dá para escolher o valor. */
    offered: boolean;
    /** Há saldo, mas o ateliê ainda não cadastrou a chave. */
    missingKey: boolean;
    depositPercent: number;
    /** Sinal sugerido (0 = já pago ou sem saldo). */
    depositCents: number;
    remainingCents: number;
    kind: PixKind;
    /** Valor deste envio; 0 = sem Pix. */
    amountCents: number;
    /** Pix copia e cola; vazio = sem Pix. */
    code: string;
    /** Aviso que não bloqueia ("Outro valor" maior que o restante). */
    warning: string | null;
  };
  /** Padrão da etapa para "Incluir a imagem". */
  includeImage: boolean;
  image: OrderMessageImageDTO;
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
  /** Prévia da mensagem de uma etapa, com o Pix do valor escolhido. */
  message(input: OrderMessageInput): OrderMessageDTO;
  /** A conversa foi aberta no WhatsApp pela prévia: grava na linha do tempo (com a validade, no orçamento). */
  messageOpened(input: MessageOpenedInput): void;
  /** "Cliente aprovou": Aprovado / Na Fila (e o prazo, se vier), com o evento na linha do tempo. */
  approve(input: ApproveOrderInput): ApproveOrderResultDTO;
  /** Linha do tempo de contato do pedido, do mais recente para o mais antigo. */
  timeline(orderId: string): OrderEventDTO[];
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
  'message',
  'messageOpened',
  'approve',
  'timeline'
] as const satisfies readonly (keyof OrdersService)[];
