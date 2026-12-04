import type { LocalDate } from '@shared/domain/LocalDate';
import { LocalDateTime } from '@shared/domain/LocalDateTime';
import type { Order } from './Order';
import type { OrderEvent } from './OrderEvent';

/** A partir de quantos dias corridos sem resposta o orçamento pede uma retomada. */
export const NO_REPLY_DAYS = 3;

/** Situação de um orçamento enviado: validade prometida e há quanto tempo está sem resposta. */
export interface QuoteFollowUpState {
  /** Última abertura do orçamento (ou da retomada) no WhatsApp. */
  lastSentAt: string;
  /** Validade prometida nesse envio (a configuração atual não muda o que já foi prometido). */
  validUntil: LocalDate | null;
  /** Passou da validade (só aviso). */
  expired: boolean;
  /** Dias corridos desde o último envio. */
  daysSinceSent: number;
  /** Em Orçamento há `NO_REPLY_DAYS` dias ou mais desde o último envio. */
  awaitingReply: boolean;
}

export const QuoteFollowUp = {
  /**
   * Só vale para pedido em Orçamento já enviado. Orçamento nunca enviado (ou já aprovado) → `null`.
   * `events` podem ser de vários pedidos e em qualquer ordem (passar só os do pedido é mais rápido).
   */
  of(order: Order, events: readonly OrderEvent[], today: LocalDate): QuoteFollowUpState | null {
    if (order.status !== 'Orçamento') return null;
    const last = events.filter((e) => e.orderId === order.id && e.isQuoteSent()).reduce<OrderEvent | null>((a, e) => (!a || e.at >= a.at ? e : a), null);
    if (!last) return null;
    const daysSinceSent = LocalDateTime.dateOf(last.at).daysUntil(today);
    return {
      lastSentAt: last.at,
      validUntil: last.validUntil,
      expired: !!last.validUntil && last.validUntil.isBefore(today),
      daysSinceSent,
      awaitingReply: daysSinceSent >= NO_REPLY_DAYS
    };
  }
};
