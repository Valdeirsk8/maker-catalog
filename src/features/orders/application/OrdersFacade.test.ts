import { beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { FixedClock, SequentialIdGenerator } from '@shared/testing/doubles';
import type { OrderRepository } from '../domain/OrderRepository';
import { InMemoryOrderRepository } from '../infrastructure/InMemoryOrderRepository';
import { SqliteOrderRepository } from '../infrastructure/SqliteOrderRepository';
import { OrdersFacade } from './OrdersFacade';
import type { SaveOrderInput } from './OrdersService';

const input = (over: Partial<SaveOrderInput> = {}): SaveOrderInput => ({
  client: 'Rafael Costa',
  phone: '11977776666',
  item: 'Chaveiro Nome',
  quantity: 10,
  totalCents: 10000,
  dueDate: '2026-12-05',
  status: 'Aprovado / Na Fila',
  payment: 'Pendente',
  notes: '',
  ...over
});

describe.each<[string, () => OrderRepository]>([
  ['em memória', () => new InMemoryOrderRepository()],
  ['SQLite', () => new SqliteOrderRepository(SqliteDatabase.open(':memory:'))]
])('OrdersFacade (%s)', (_name, makeRepo) => {
  let orders: OrdersFacade;

  beforeEach(() => {
    orders = new OrdersFacade(makeRepo(), new SequentialIdGenerator('ord'), new FixedClock('2026-12-02'));
  });

  it('ordena a fila pelo prazo mais próximo', () => {
    orders.save(input({ client: 'C', dueDate: '2026-12-10' }));
    orders.save(input({ client: 'A', dueDate: '2026-12-01' }));
    orders.save(input({ client: 'B', dueDate: '2026-12-02' }));
    const list = orders.list();
    expect(list.map((o) => o.client)).toEqual(['A', 'B', 'C']);
    expect(list.map((o) => o.dueState)).toEqual(['overdue', 'today', 'ok']);
  });

  it('filtra por produção (incluindo "Ativos") e pagamento', () => {
    orders.save(input({ client: 'Entregue', status: 'Entregue', payment: 'Pago Total' }));
    orders.save(input({ client: 'Fila' }));
    expect(orders.list({ status: 'Ativos' }).map((o) => o.client)).toEqual(['Fila']);
    expect(orders.list({ status: 'Entregue' }).map((o) => o.client)).toEqual(['Entregue']);
    expect(orders.list({ payment: 'Pendente' }).map((o) => o.client)).toEqual(['Fila']);
  });

  it('resume pedidos em aberto, urgentes e total a receber', () => {
    orders.save(input({ dueDate: '2026-12-02', payment: 'Sinal 50% Pago', totalCents: 7600 }));
    orders.save(input({ dueDate: '2026-12-05', payment: 'Pendente', totalCents: 10000 }));
    orders.save(input({ dueDate: '2026-12-01', status: 'Pronto', payment: 'Pago Total', totalCents: 3200 }));
    orders.save(input({ dueDate: '2026-11-01', status: 'Entregue', payment: 'Pago Total' }));
    expect(orders.summary()).toEqual({ openCount: 3, urgentCount: 2, receivableCents: 13800 });
  });

  it('edita, troca status, quita e exclui pedidos', () => {
    const created = orders.save(input());
    orders.save({ ...input({ notes: '5 azul e 5 rosa' }), id: created.id });
    expect(orders.get(created.id)?.notes).toBe('5 azul e 5 rosa');

    expect(orders.changeStatus(created.id, 'Imprimindo').status).toBe('Imprimindo');

    const paid = orders.markAsPaid(created.id);
    expect(paid.receivedCents).toBe(10000);
    expect(paid.order.payment).toBe('Pago Total');
    expect(paid.cashDescription).toBe('Pedido: Rafael Costa (10x Chaveiro Nome)');

    orders.remove(created.id);
    expect(orders.list()).toEqual([]);
  });

  it('devolve a mensagem com o telefone da cliente', () => {
    const created = orders.save(input());
    const msg = orders.statusMessage(created.id);
    expect(msg.phone).toBe('11977776666');
    expect(msg.text).toContain('*Status:* Aprovado / Na Fila');
  });

  it('recusa prazo inválido', () => {
    expect(() => orders.save(input({ dueDate: '' }))).toThrow('prazo de entrega válido');
  });
});
