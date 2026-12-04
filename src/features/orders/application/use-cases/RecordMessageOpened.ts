import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import { DomainError } from '@shared/domain/DomainError';
import { LocalDateTime } from '@shared/domain/LocalDateTime';
import { Money } from '@shared/domain/Money';
import type { AtelierProfileRepository } from '@features/atelier/domain/AtelierProfileRepository';
import { OrderEvent } from '../../domain/OrderEvent';
import type { OrderEventRepository } from '../../domain/OrderEventRepository';
import { OrderMessages } from '../../domain/OrderMessages';
import type { OrderRepository } from '../../domain/OrderRepository';
import type { MessageOpenedInput } from '../OrdersService';

/**
 * "Abrir no WhatsApp" da prévia entra na linha do tempo. No orçamento e na retomada, grava a
 * validade prometida (hoje + os dias configurados agora): mudar a configuração depois não a altera.
 */
export class RecordMessageOpened {
  constructor(
    private readonly orders: OrderRepository,
    private readonly events: OrderEventRepository,
    private readonly atelier: AtelierProfileRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock
  ) {}

  execute(input: MessageOpenedInput): void {
    const order = this.orders.findById(input.orderId);
    if (!order) throw new DomainError('Pedido não encontrado. Ele pode ter sido excluído.');
    const cents = Number(input.amountCents);
    const amount = Number.isInteger(cents) && cents > 0 ? Money.fromCents(cents) : null;
    // Uma leitura só do relógio: na virada da meia-noite, a hora e a validade não se desencontram.
    const now = this.clock.now();
    const validUntil = OrderMessages.showsValidity(input.stage) ? LocalDateTime.dateOf(now).addDays(this.atelier.get().quoteValidityDays) : null;
    this.events.add(OrderEvent.whatsAppOpened(this.ids.next(), order.id, now, input.stage, amount, validUntil));
  }
}
