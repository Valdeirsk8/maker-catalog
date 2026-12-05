import type { Clock } from '@shared/application/Clock';
import { assertDomain, DomainError } from '@shared/domain/DomainError';
import { Money } from '@shared/domain/Money';
import { PhoneNumber } from '@shared/domain/PhoneNumber';
import type { AtelierProfileRepository } from '@features/atelier/domain/AtelierProfileRepository';
import { PixPayload } from '@features/atelier/domain/PixPayload';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import { isMessageStage, MESSAGE_STAGE_LABEL, OrderMessages, type PixKind } from '../../domain/OrderMessages';
import type { OrderRepository } from '../../domain/OrderRepository';
import { OrderContacts } from '../OrderContacts';
import type { OrderMessageDTO, OrderMessageInput } from '../OrdersService';

const PIX_KINDS: readonly PixKind[] = ['deposit', 'remaining', 'custom', 'none'];

/**
 * Prévia de uma mensagem para a cliente: roteiro da etapa, valor e código do Pix,
 * e os dados da imagem. O Pix e a assinatura vêm dos Dados do ateliê, pela porta.
 */
export class ComposeOrderMessage {
  constructor(
    private readonly orders: OrderRepository,
    private readonly customers: CustomerRepository,
    private readonly atelier: AtelierProfileRepository,
    private readonly clock: Clock
  ) {}

  execute(input: OrderMessageInput): OrderMessageDTO {
    const order = this.orders.findById(String(input?.orderId ?? ''));
    if (!order) throw new DomainError('Pedido não encontrado.');
    const contact = OrderContacts.of(this.customers, order).requireContact(order);
    const profile = this.atelier.get();
    const stage = input.stage === undefined ? OrderMessages.stageFor(order) : input.stage;
    assertDomain(isMessageStage(stage), 'Etapa da mensagem inválida.');

    const pending = order.pendingAmount();
    const deposit = OrderMessages.depositFor(order, profile.depositPercent);
    const defaults = OrderMessages.defaults(stage, order, deposit);
    let kind: PixKind = input.pix?.kind ?? defaults.pix;
    assertDomain(PIX_KINDS.includes(kind), 'Escolha do Pix inválida.');
    // Sinal já pago (ou o % mudou): não há mais sinal a pedir.
    if (kind === 'deposit' && !deposit.isPositive()) kind = 'none';

    // Sem saldo, nunca há Pix (pedido quitado ou brinde de R$ 0,00).
    let amount = Money.ZERO;
    let warning: string | null = null;
    if (pending.isPositive()) {
      if (kind === 'deposit') amount = deposit;
      if (kind === 'remaining') amount = pending;
      if (kind === 'custom') {
        const cents = Number(input.pix?.amountCents);
        assertDomain(Number.isFinite(cents) && Math.round(cents) > 0, 'Informe um valor maior que zero para o Pix.');
        amount = Money.fromCents(cents);
        if (amount.cents > pending.cents) warning = `O valor é maior do que falta receber (${pending.format()}).`;
      }
    }
    const code = profile.pixCode(amount.cents, PixPayload.txidFor(order.id)) ?? '';
    const pixCents = code ? amount.cents : 0;
    const validUntil = OrderMessages.showsValidity(stage) ? this.clock.today().addDays(profile.quoteValidityDays) : null;
    const firstName = OrderMessages.firstName(contact.name);
    const text = OrderMessages.compose(stage, order, { firstName, pixCents, pixKind: kind, validUntil, signature: profile.signature, brandName: profile.brandName });

    return {
      orderId: order.id,
      stage,
      stageLabel: MESSAGE_STAGE_LABEL[stage],
      recipient: { customerId: order.customerId, name: contact.name, firstName, phone: contact.phone, phoneFormatted: PhoneNumber.format(contact.phone), hasWhatsApp: PhoneNumber.key(contact.phone).length >= 10 },
      text,
      pix: {
        offered: pending.isPositive() && profile.hasPix,
        missingKey: pending.isPositive() && !profile.hasPix,
        depositPercent: profile.depositPercent,
        depositCents: deposit.cents,
        remainingCents: pending.cents,
        kind: pending.isPositive() ? kind : 'none',
        amountCents: pixCents,
        code,
        warning
      },
      includeImage: defaults.image,
      image: {
        brandName: profile.brandName,
        title: OrderMessages.imageTitle(stage, order),
        firstName,
        items: order.items.map((i) => ({ quantity: i.quantity, description: i.description, amountCents: i.amount.cents })),
        totalCents: order.total().cents,
        dueDate: order.dueDate?.iso ?? null,
        validUntil: validUntil?.iso ?? null,
        paidCents: order.paid.cents,
        pendingCents: pending.cents
      }
    };
  }
}
