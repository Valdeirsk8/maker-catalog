import { describe, expect, it } from 'vitest';
import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import { Order, type OrderProps } from './Order';
import { OrderMessages } from './OrderMessages';

const today = LocalDate.parse('2026-12-02');
const props = (over: Partial<OrderProps> = {}): OrderProps => ({
  id: 'o1',
  customerId: 'cli_1',
  item: 'Kit de Colorir',
  quantity: 2,
  total: Money.fromReais(76),
  dueDate: today,
  status: 'Imprimindo',
  payment: 'Sinal 50% Pago',
  notes: '',
  ...over
});

describe('Order', () => {
  it('classifica o prazo: atrasado, hoje, no prazo e concluído', () => {
    expect(Order.create(props({ dueDate: today.addDays(-1) })).dueState(today)).toBe('overdue');
    expect(Order.create(props()).dueState(today)).toBe('today');
    expect(Order.create(props({ dueDate: today.addDays(3) })).dueState(today)).toBe('ok');
    expect(Order.create(props({ dueDate: today.addDays(-5), status: 'Entregue' })).dueState(today)).toBe('done');
  });

  it('calcula o valor pendente descontando o sinal de 50%', () => {
    expect(Order.create(props({ payment: 'Pendente' })).pendingAmount().cents).toBe(7600);
    expect(Order.create(props({ payment: 'Sinal 50% Pago' })).pendingAmount().cents).toBe(3800);
    expect(Order.create(props({ payment: 'Pago Total' })).pendingAmount().cents).toBe(0);
  });

  it('ao quitar devolve apenas o restante recebido agora', () => {
    const order = Order.create(props());
    const receipt = order.markAsPaid('Camila Andrade');
    expect(receipt.amountReceived.cents).toBe(3800);
    expect(receipt.description).toBe('Pedido: Camila Andrade (2x Kit de Colorir)');
    expect(order.payment).toBe('Pago Total');
    expect(() => order.markAsPaid('Camila Andrade')).toThrow('já está quitado');
  });

  it.each([
    [{ customerId: ' ' }, 'Escolha a cliente do pedido'],
    [{ item: '' }, 'Informe o produto'],
    [{ quantity: 0 }, 'quantidade'],
    [{ quantity: 1.5 }, 'quantidade'],
    [{ total: Money.fromReais(-1) }, 'negativo'],
    [{ status: 'Perdido' as never }, 'Status de produção inválido.'],
    [{ payment: 'Fiado' as never }, 'Status de pagamento inválido.']
  ])('valida regras de negócio %#', (over, message) => {
    expect(() => Order.create(props(over))).toThrow(message);
  });

  it('gera mensagem de cobrança com valor pendente ou quitado', () => {
    const pending = OrderMessages.statusUpdate(Order.create(props()), 'Camila Andrade').replace(/\u00a0/g, ' ');
    expect(pending).toContain('Olá *Camila Andrade*!');
    expect(pending).toContain('*Previsão/Prazo:* 02/12/2026');
    expect(pending).toContain('*Valor pendente:* R$ 38,00 (Sinal 50% Pago)');

    const paid = OrderMessages.statusUpdate(Order.create(props({ payment: 'Pago Total' })), 'Camila Andrade').replace(/\u00a0/g, ' ');
    expect(paid).toContain('*Pagamento:* Quitado (R$ 76,00)');
  });
});

describe('Order: prazo "A Definir" e busca', () => {
  it('sem data o prazo fica "A Definir": nunca atrasado nem urgente, e "Concluído" se entregue', () => {
    const quote = Order.create(props({ dueDate: null, status: 'Orçamento' }));
    expect(quote.dueState(today)).toBe('unscheduled');
    expect(quote.isUrgent(today)).toBe(false);
    expect(Order.create(props({ dueDate: null, status: 'Entregue' })).dueState(today)).toBe('done');
  });

  it('a mensagem mostra "A Definir" no lugar da data', () => {
    expect(OrderMessages.statusUpdate(Order.create(props({ dueDate: null })), 'Camila Andrade')).toContain('*Previsão/Prazo:* A Definir');
    expect(OrderMessages.statusUpdate(Order.create(props()), 'Camila Andrade')).toContain('*Previsão/Prazo:* 02/12/2026');
  });

  it('busca ignora maiúsculas, acentos e a máscara do telefone', () => {
    const contact = { name: 'Camila Andrade', phone: '11988887777' };
    const order = Order.create(props({ item: 'Kit de Colorir', notes: 'Tema Dinossauros' }));
    const matches = (term: string) => order.matches(term, contact);
    expect(matches('')).toBe(true);
    expect(matches('  camila  ')).toBe(true);
    expect(matches('COLORIR')).toBe(true);
    expect(matches('dinossáuros')).toBe(true);
    expect(matches('98888')).toBe(true);
    expect(matches('11988887777')).toBe(true);
    expect(matches('12345')).toBe(false);
    expect(matches('unicórnio')).toBe(false);
  });
});
