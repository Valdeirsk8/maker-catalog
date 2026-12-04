import { assertDomain } from '@shared/domain/DomainError';
import type { LocalDate } from '@shared/domain/LocalDate';
import { LocalDateTime } from '@shared/domain/LocalDateTime';
import type { Money } from '@shared/domain/Money';
import { isMessageStage, type MessageStage } from './OrderMessages';
import { isProductionStatus, type ProductionStatus } from './OrderStatus';

export const ORDER_EVENT_KINDS = ['whatsapp_opened', 'approved', 'status_changed'] as const;
export type OrderEventKind = (typeof ORDER_EVENT_KINDS)[number];
export const isOrderEventKind = (v: unknown): v is OrderEventKind => ORDER_EVENT_KINDS.includes(v as OrderEventKind);

/** Um passo na linha do tempo de contato do pedido. */
export interface OrderEventProps {
  id: string;
  orderId: string;
  /** Data e hora local, `AAAA-MM-DDTHH:mm:ss`. */
  at: string;
  kind: OrderEventKind;
  /** Etapa da mensagem (`whatsapp_opened`) ou status novo (`approved` / `status_changed`). */
  stage: string | null;
  /** Valor do Pix enviado junto, se houve. */
  amount: Money | null;
  /** Até quando vale o orçamento enviado (só nas aberturas de Orçamento ou Retomada). */
  validUntil: LocalDate | null;
}

/** Etapas que prometem preço com validade (contam para "sem resposta"). */
export const QUOTE_STAGES: readonly MessageStage[] = ['quote', 'followUp'];

/**
 * Evento da linha do tempo. O app só sabe que a conversa foi **aberta** no WhatsApp
 * (não se a mensagem foi enviada): o texto diz "aberto".
 */
export class OrderEvent {
  private constructor(private readonly props: OrderEventProps) {}

  static whatsAppOpened(id: string, orderId: string, at: string, stage: MessageStage, amount: Money | null, validUntil: LocalDate | null): OrderEvent {
    return OrderEvent.create({ id, orderId, at, kind: 'whatsapp_opened', stage, amount, validUntil });
  }

  static approved(id: string, orderId: string, at: string, status: ProductionStatus): OrderEvent {
    return OrderEvent.create({ id, orderId, at, kind: 'approved', stage: status, amount: null, validUntil: null });
  }

  static statusChanged(id: string, orderId: string, at: string, status: ProductionStatus): OrderEvent {
    return OrderEvent.create({ id, orderId, at, kind: 'status_changed', stage: status, amount: null, validUntil: null });
  }

  /**
   * Valida e normaliza (também o que vem de um backup): Pix zero vira "sem Pix", e a validade
   * só fica nas aberturas de Orçamento ou Retomada.
   */
  static create(props: OrderEventProps): OrderEvent {
    const at = LocalDateTime.parse(props.at);
    assertDomain(props.id, 'Evento sem identificador.');
    assertDomain(props.orderId, 'Evento sem pedido.');
    assertDomain(isOrderEventKind(props.kind), 'Tipo de evento inválido.');
    if (props.kind === 'whatsapp_opened') assertDomain(isMessageStage(props.stage), 'Etapa da mensagem inválida.');
    else assertDomain(isProductionStatus(props.stage), 'Status de produção inválido.');
    assertDomain(!props.amount || !props.amount.isNegative(), 'O valor do Pix não pode ser negativo.');
    const opened = props.kind === 'whatsapp_opened';
    const quote = opened && QUOTE_STAGES.includes(props.stage as MessageStage);
    return new OrderEvent({
      ...props,
      at,
      amount: opened && props.amount?.isPositive() ? props.amount : null,
      validUntil: quote ? props.validUntil : null
    });
  }

  /** Do banco: sem validar (o que foi gravado continua aparecendo). */
  static restore(props: OrderEventProps): OrderEvent {
    return new OrderEvent({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get orderId(): string {
    return this.props.orderId;
  }
  get at(): string {
    return this.props.at;
  }
  get kind(): OrderEventKind {
    return this.props.kind;
  }
  get stage(): string | null {
    return this.props.stage;
  }
  get amount(): Money | null {
    return this.props.amount;
  }
  get validUntil(): LocalDate | null {
    return this.props.validUntil;
  }

  /** Abertura do orçamento (ou da retomada) no WhatsApp. */
  isQuoteSent(): boolean {
    return this.kind === 'whatsapp_opened' && QUOTE_STAGES.includes(this.stage as MessageStage);
  }

  toProps(): OrderEventProps {
    return { ...this.props };
  }
}
