import { describe, expect, it } from 'vitest';
import { LocalDate } from '@shared/domain/LocalDate';
import { LocalDateTime } from '@shared/domain/LocalDateTime';
import { Money } from '@shared/domain/Money';
import { Order, type OrderProps } from './Order';
import { OrderEvent } from './OrderEvent';
import { NO_REPLY_DAYS, QuoteFollowUp } from './QuoteFollowUp';

const props = (over: Partial<OrderProps> = {}): OrderProps => ({
  id: 'o1',
  customerId: 'c1',
  items: [{ id: 'i1', productId: null, description: 'Kit Dino', quantity: 2, amount: Money.fromReais(108), addedOn: null }],
  dueDate: null,
  status: 'Orçamento',
  paid: Money.ZERO,
  notes: '',
  ...over
});
const day = (iso: string) => LocalDate.parse(iso);
const opened = (id: string, at: string, stage: 'quote' | 'followUp' | 'charge', validUntil: string | null = null, orderId = 'o1') =>
  OrderEvent.whatsAppOpened(id, orderId, at, stage, Money.fromReais(54), validUntil ? day(validUntil) : null);

describe('Order.approve', () => {
  it('passa o orçamento para Aprovado / Na Fila e grava o prazo combinado', () => {
    const order = Order.create(props());
    order.approve(day('2026-12-10'));
    expect(order.status).toBe('Aprovado / Na Fila');
    expect(order.dueDate?.iso).toBe('2026-12-10');
  });

  it('sem data, mantém o prazo (A Definir ou o que já estava)', () => {
    const tbd = Order.create(props());
    tbd.approve();
    expect(tbd.dueDate).toBeNull();
    const dated = Order.create(props({ dueDate: day('2026-12-08') }));
    dated.approve(null);
    expect(dated.dueDate?.iso).toBe('2026-12-08');
  });

  it('o domínio recusa aprovar o que não está em Orçamento', () => {
    const order = Order.create(props({ status: 'Imprimindo' }));
    expect(() => order.approve()).toThrow('Só um pedido em Orçamento pode ser aprovado.');
    expect(order.status).toBe('Imprimindo');
  });
});

describe('OrderEvent', () => {
  it('a validade só fica nas aberturas de Orçamento e Retomada; Pix zero vira "sem Pix"', () => {
    expect(opened('e1', '2026-12-04T14:20', 'quote', '2026-12-11').validUntil?.iso).toBe('2026-12-11');
    expect(opened('e2', '2026-12-04T14:20', 'charge', '2026-12-11').validUntil).toBeNull();
    expect(OrderEvent.whatsAppOpened('e3', 'o1', '2026-12-04T14:20:00', 'ready', Money.ZERO, null).amount).toBeNull();
    expect(opened('e1', '2026-12-04T14:20', 'quote').at).toBe('2026-12-04T14:20:00');
  });

  it('recusa etapa, status, hora e tipo inválidos', () => {
    expect(() => OrderEvent.whatsAppOpened('e', 'o1', '2026-12-04T14:20', 'nada' as 'quote', null, null)).toThrow('Etapa da mensagem inválida.');
    expect(() => OrderEvent.statusChanged('e', 'o1', '2026-12-04T14:20', 'Perdido' as 'Pronto')).toThrow('Status de produção inválido.');
    expect(() => OrderEvent.approved('e', 'o1', '04/12/2026 14:20', 'Aprovado / Na Fila')).toThrow('Data e hora inválidas');
    expect(() =>
      OrderEvent.create({ id: 'e', orderId: 'o1', at: '2026-12-04T14:20', kind: 'enviado' as 'approved', stage: 'Pronto', amount: null, validUntil: null })
    ).toThrow('Tipo de evento inválido.');
  });
});

describe('QuoteFollowUp', () => {
  const quote = Order.create(props());

  it('orçamento nunca enviado (ou já fora do Orçamento) fica de fora', () => {
    expect(QuoteFollowUp.of(quote, [], day('2026-12-20'))).toBeNull();
    expect(QuoteFollowUp.of(quote, [opened('e1', '2026-12-04T10:00', 'charge')], day('2026-12-20'))).toBeNull();
    const approved = Order.create(props({ status: 'Aprovado / Na Fila' }));
    expect(QuoteFollowUp.of(approved, [opened('e1', '2026-12-04T10:00', 'quote', '2026-12-11')], day('2026-12-20'))).toBeNull();
  });

  it(`"sem resposta" a partir de ${NO_REPLY_DAYS} dias corridos desde o último envio, contando pela data local`, () => {
    const events = [opened('e1', '2026-12-04T23:50', 'quote', '2026-12-11')];
    expect(QuoteFollowUp.of(quote, events, day('2026-12-06'))).toMatchObject({ daysSinceSent: 2, awaitingReply: false });
    expect(QuoteFollowUp.of(quote, events, day('2026-12-07'))).toMatchObject({ lastSentAt: '2026-12-04T23:50:00', daysSinceSent: 3, awaitingReply: true });
  });

  it('a retomada conta como envio e reinicia a contagem; eventos de outro pedido não contam', () => {
    const events = [
      opened('e1', '2026-12-01T10:00', 'quote', '2026-12-08'),
      opened('e2', '2026-12-05T09:00', 'followUp', '2026-12-12'),
      opened('e3', '2026-12-06T09:00', 'quote', '2026-12-13', 'outro')
    ];
    expect(QuoteFollowUp.of(quote, events, day('2026-12-06'))).toMatchObject({ lastSentAt: '2026-12-05T09:00:00', daysSinceSent: 1, awaitingReply: false });
  });

  it('vencido só depois do último dia prometido (é só um aviso)', () => {
    const events = [opened('e1', '2026-12-04T10:00', 'quote', '2026-12-11')];
    expect(QuoteFollowUp.of(quote, events, day('2026-12-11'))?.expired).toBe(false);
    expect(QuoteFollowUp.of(quote, events, day('2026-12-12'))).toMatchObject({ expired: true, validUntil: day('2026-12-11') });
  });
});

describe('LocalDateTime e LocalDate.daysUntil', () => {
  it('aceita com ou sem segundos e recusa datas e horas impossíveis', () => {
    expect(LocalDateTime.parse('2026-12-04T14:20')).toBe('2026-12-04T14:20:00');
    expect(LocalDateTime.parse('2026-12-04T14:20:05')).toBe('2026-12-04T14:20:05');
    expect(LocalDateTime.isValid('2026-02-30T10:00')).toBe(false);
    expect(LocalDateTime.isValid('2026-12-04T24:00')).toBe(false);
    expect(LocalDateTime.isValid('2026-12-04')).toBe(false);
    expect(LocalDateTime.fromDate(new Date(2026, 11, 4, 9, 5, 7))).toBe('2026-12-04T09:05:07');
  });

  it('conta dias corridos, inclusive na virada do mês e do ano', () => {
    expect(day('2026-12-04').daysUntil(day('2026-12-07'))).toBe(3);
    expect(day('2026-11-29').daysUntil(day('2026-12-02'))).toBe(3);
    expect(day('2026-12-30').daysUntil(day('2027-01-02'))).toBe(3);
    expect(day('2026-12-07').daysUntil(day('2026-12-04'))).toBe(-3);
  });
});
