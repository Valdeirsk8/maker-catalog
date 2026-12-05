import { describe, expect, it } from 'vitest';
import { LocalDate } from '@shared/domain/LocalDate';
import { Money } from '@shared/domain/Money';
import { Order, type OrderChanges, type OrderProps } from './Order';
import type { OrderItemProps } from './OrderItem';
import { OrderMessages } from './OrderMessages';

const today = LocalDate.parse('2026-12-02');
const item = (over: Partial<OrderItemProps> = {}): OrderItemProps => ({
  id: 'i1',
  productId: 'prod_1',
  description: 'Kit de Colorir',
  quantity: 2,
  amount: Money.fromReais(76),
  addedOn: today.addDays(-3),
  ...over
});
const props = (over: Partial<OrderProps> = {}): OrderProps => ({
  id: 'o1',
  customerId: 'cli_1',
  items: [item()],
  dueDate: today,
  status: 'Imprimindo',
  paid: Money.fromReais(38),
  notes: '',
  ...over
});
const changesOf = (order: Order, over: Partial<OrderChanges> = {}): OrderChanges => ({
  customerId: order.customerId,
  items: order.items.map((i) => ({ id: i.id, productId: i.productId, description: i.description, quantity: i.quantity, amount: i.amount })),
  dueDate: order.dueDate,
  status: order.status,
  paid: order.paid,
  notes: order.notes,
  ...over
});
let seq = 0;
const newId = () => `novo${++seq}`;

describe('Order', () => {
  it('classifica o prazo: atrasado, hoje, no prazo e concluído', () => {
    expect(Order.create(props({ dueDate: today.addDays(-1) })).dueState(today)).toBe('overdue');
    expect(Order.create(props()).dueState(today)).toBe('today');
    expect(Order.create(props({ dueDate: today.addDays(3) })).dueState(today)).toBe('ok');
    expect(Order.create(props({ dueDate: today.addDays(-5), status: 'Entregue' })).dueState(today)).toBe('done');
  });

  it('total é a soma dos itens; o status do pagamento sai do valor recebido', () => {
    const two = [item(), item({ id: 'i2', description: 'Chaveiro', quantity: 1, amount: Money.fromReais(24) })];
    const status = (paid: number, items = two) => Order.create(props({ items, paid: Money.fromReais(paid) }));
    expect(status(0).total().cents).toBe(10000);
    expect(status(0).paymentStatus()).toBe('Pendente');
    expect(status(35).paymentStatus()).toBe('Sinal Pago');
    expect(status(35).pendingAmount().cents).toBe(6500);
    expect(status(100).paymentStatus()).toBe('Pago Total');
    expect(status(120).paymentStatus()).toBe('Pago Total');
    expect(status(120).pendingAmount().cents).toBe(0);
    expect(status(120).overpaidAmount().cents).toBe(2000);
    // Total zero (ex.: brinde) nunca fica "Pago Total" por acaso.
    expect(status(0, [item({ amount: Money.ZERO })]).paymentStatus()).toBe('Pendente');
  });

  it('aceite da issue: R$ 70 com R$ 35 pagos, inclui um item de R$ 25 → total R$ 95, falta R$ 60, Sinal Pago', () => {
    const order = Order.create(props({ items: [item({ amount: Money.fromReais(70) })], paid: Money.fromReais(35) }));
    const changes = changesOf(order);
    changes.items.push({ description: 'Chaveiro extra', quantity: 1, amount: Money.fromReais(25) });
    order.update(changes, today, newId);
    expect(order.total().cents).toBe(9500);
    expect(order.pendingAmount().cents).toBe(6000);
    expect(order.paymentStatus()).toBe('Sinal Pago');
    const added = order.items[1]!;
    expect(added.addedOn?.iso).toBe(today.iso);
    expect(added.productId).toBeNull();
    expect(order.items[0]!.addedOn?.iso).toBe(today.addDays(-3).iso); // o item antigo mantém a data
  });

  it('reconcilia os itens pelo id: mantém, altera, remove e exige pelo menos um', () => {
    const order = Order.create(props({ items: [item(), item({ id: 'i2', description: 'Vaso' })] }));
    const changes = changesOf(order);
    changes.items = [{ ...changes.items[1]!, quantity: 3 }];
    order.update(changes, today, newId);
    expect(order.items.map((i) => [i.id, i.quantity])).toEqual([['i2', 3]]);
    expect(() => order.update(changesOf(order, { items: [] }), today, newId)).toThrow('pelo menos um item');
  });

  it('pedido entregue não aceita item novo nem alteração; mudando o status, aceita', () => {
    const order = Order.create(props({ status: 'Entregue' }));
    const withNew = changesOf(order);
    withNew.items.push({ description: 'Mais um', quantity: 1, amount: Money.fromReais(10) });
    expect(() => order.update(withNew, today, newId)).toThrow('Pedido já entregue. Crie um novo pedido.');
    const changed = changesOf(order);
    changed.items[0] = { ...changed.items[0]!, quantity: 5 };
    expect(() => order.update(changed, today, newId)).toThrow('mude antes o status');
    // Só observações e pagamento: tudo bem.
    order.update(changesOf(order, { notes: 'Retirou', paid: Money.fromReais(76) }), today, newId);
    expect(order.paymentStatus()).toBe('Pago Total');
    // Voltando o status, pode incluir.
    order.update({ ...withNew, status: 'Pronto' }, today, newId);
    expect(order.items).toHaveLength(2);
  });

  it('ao quitar devolve apenas o restante recebido agora', () => {
    const order = Order.create(props());
    const receipt = order.markAsPaid('Camila Andrade');
    expect(receipt.amountReceived.cents).toBe(3800);
    expect(receipt.description).toBe('Pedido: Camila Andrade (2x Kit de Colorir)');
    expect(order.paymentStatus()).toBe('Pago Total');
    expect(order.paid.cents).toBe(7600);
    expect(() => order.markAsPaid('Camila Andrade')).toThrow('já está quitado');
  });

  it('a descrição do caixa lista os itens e não passa de 120 caracteres', () => {
    const many = Array.from({ length: 12 }, (_, n) => item({ id: `i${n}`, description: `Chaveiro modelo ${n}`, quantity: 1 }));
    const text = Order.create(props({ items: many })).cashDescription('Mariana');
    expect(text.length).toBeLessThanOrEqual(120);
    expect(text.startsWith('Pedido: Mariana (1x Chaveiro modelo 0, 1x Chaveiro modelo 1')).toBe(true);
    expect(text.endsWith('…)')).toBe(true);
    expect(text).not.toMatch(/,…\)$/);
    // Corte logo depois de ", ": a vírgula sai junto com o espaço.
    const cut = Order.create(props({ items: [item({ description: 'A'.repeat(100) }), item({ id: 'i2', description: 'B' })] })).cashDescription('Ana');
    expect(cut).toBe(`Pedido: Ana (2x ${'A'.repeat(100)}…)`);
  });

  it('total zero (brinde) fica "Pendente" e a mensagem não diz que está quitado', () => {
    const gift = Order.create(props({ items: [item({ amount: Money.ZERO })], paid: Money.ZERO }));
    expect(gift.paymentStatus()).toBe('Pendente');
    const msg = OrderMessages.compose('charge', gift, { firstName: 'Ana', pixCents: 0, pixKind: 'none', validUntil: null, signature: '', brandName: '' }).replace(/ /g, ' ');
    expect(msg).not.toContain('Quitado');
    expect(msg).toContain('*Total:* R$ 0,00');
  });

  it.each([
    [{ customerId: ' ' }, 'Escolha a cliente do pedido'],
    [{ items: [] }, 'pelo menos um item'],
    [{ items: [item({ description: ' ' })] }, 'Informe a descrição'],
    [{ items: [item({ quantity: 0 })] }, 'quantidade'],
    [{ items: [item({ quantity: 1.5 })] }, 'quantidade'],
    [{ items: [item({ amount: Money.fromReais(-1) })] }, 'não pode ser negativo'],
    [{ items: [item(), item()] }, 'itens repetidos'],
    [{ paid: Money.fromReais(-1) }, 'recebido não pode ser negativo'],
    [{ status: 'Perdido' as never }, 'Status de produção inválido.']
  ])('valida regras de negócio %#', (over, message) => {
    expect(() => Order.create(props(over))).toThrow(message);
  });

  it('gera mensagem de cobrança com itens, total, já pago e pendente', () => {
    const nb = (s: string) => s.replace(/ /g, ' ');
    const charge = (order: Order) => nb(OrderMessages.compose('charge', order, { firstName: 'Camila', pixCents: 0, pixKind: 'none', validUntil: null, signature: '', brandName: '' }));
    const pending = charge(Order.create(props()));
    expect(pending).toContain('Olá, *Camila*!');
    expect(pending).toContain('*Item:* 2x Kit de Colorir');
    expect(pending).toContain('*Previsão/Prazo:* 02/12/2026');
    expect(pending).toContain('*Total:* R$ 76,00 (já pago: R$ 38,00)');
    expect(pending).toContain('*Valor pendente:* R$ 38,00');

    const two = Order.create(props({ items: [item(), item({ id: 'i2', description: 'Chaveiro', quantity: 1, amount: Money.fromReais(19) })] }));
    const list = charge(two);
    expect(list).toContain('• 2x Kit de Colorir: R$ 76,00');
    expect(list).toContain('• 1x Chaveiro: R$ 19,00');
    expect(list).toContain('*Valor pendente:* R$ 57,00');

    const paid = charge(Order.create(props({ paid: Money.fromReais(76) })));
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
    expect(OrderMessages.compose('charge', Order.create(props({ dueDate: null })), { firstName: 'Camila', pixCents: 0, pixKind: 'none', validUntil: null, signature: '', brandName: '' })).toContain('*Previsão/Prazo:* A Definir');
  });

  it('busca em todos os itens, ignorando maiúsculas, acentos e a máscara do telefone', () => {
    const contact = { name: 'Camila Andrade', phone: '11988887777' };
    const order = Order.create(props({ items: [item(), item({ id: 'i2', description: 'Luminária Lua' })], notes: 'Tema Dinossauros' }));
    const matches = (term: string) => order.matches(term, contact);
    expect(matches('')).toBe(true);
    expect(matches('  camila  ')).toBe(true);
    expect(matches('COLORIR')).toBe(true);
    expect(matches('luminaria')).toBe(true);
    expect(matches('dinossáuros')).toBe(true);
    expect(matches('98888')).toBe(true);
    expect(matches('12345')).toBe(false);
    expect(matches('unicórnio')).toBe(false);
  });
});
