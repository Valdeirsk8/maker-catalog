import { describe, expect, it } from 'vitest';
import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import { OrderEvent, type OrderEventProps } from './OrderEvent';

const props = (over: Partial<OrderEventProps> = {}): OrderEventProps => ({
  id: 'e1',
  orderId: 'o1',
  at: '2026-12-04T14:20',
  kind: 'whatsapp_opened',
  stage: 'quote',
  amount: Money.fromCents(5400),
  validUntil: LocalDate.parse('2026-12-11'),
  ...over
});

describe('OrderEvent', () => {
  it('guarda a hora com segundos e marca o orçamento enviado', () => {
    const e = OrderEvent.create(props());
    expect(e.at).toBe('2026-12-04T14:20:00');
    expect(e.amount?.cents).toBe(5400);
    expect(e.validUntil?.toString()).toBe('2026-12-11');
    expect(e.isQuoteSent()).toBe(true);
  });

  it('normaliza também o que vem de um backup: Pix zero vira "sem Pix" e a validade só fica no Orçamento ou na Retomada', () => {
    expect(OrderEvent.create(props({ amount: Money.ZERO })).amount).toBeNull();
    const charge = OrderEvent.create(props({ stage: 'charge' }));
    expect(charge.validUntil).toBeNull();
    expect(charge.amount?.cents).toBe(5400);
    expect(charge.isQuoteSent()).toBe(false);
    const approved = OrderEvent.create(props({ kind: 'approved', stage: 'Aprovado / Na Fila' }));
    expect([approved.amount, approved.validUntil]).toEqual([null, null]);
    expect(OrderEvent.whatsAppOpened('e2', 'o1', '2026-12-04T14:20', 'followUp', Money.ZERO, LocalDate.parse('2026-12-11')).toProps()).toMatchObject({
      amount: null,
      validUntil: LocalDate.parse('2026-12-11')
    });
  });

  it('recusa tipo, etapa, status, hora ou valor inválidos', () => {
    expect(() => OrderEvent.create(props({ kind: 'lido' as never }))).toThrow('Tipo de evento inválido.');
    expect(() => OrderEvent.create(props({ stage: 'Orçamento' }))).toThrow('Etapa da mensagem inválida.');
    expect(() => OrderEvent.create(props({ kind: 'status_changed', stage: 'quote' }))).toThrow('Status de produção inválido.');
    expect(() => OrderEvent.create(props({ amount: Money.fromCents(-1) }))).toThrow('negativo');
    expect(() => OrderEvent.create(props({ at: '04/12/2026' }))).toThrow();
    expect(() => OrderEvent.create(props({ id: '' }))).toThrow('Evento sem identificador.');
  });
});
