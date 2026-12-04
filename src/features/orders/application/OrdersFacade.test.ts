import { beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { FixedClock, ImmediateUnitOfWork, SequentialIdGenerator } from '@shared/testing/doubles';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import { InMemoryCustomerRepository } from '@features/customers/infrastructure/InMemoryCustomerRepository';
import { SqliteCustomerRepository } from '@features/customers/infrastructure/SqliteCustomerRepository';
import type { OrderRepository } from '../domain/OrderRepository';
import { InMemoryOrderRepository } from '../infrastructure/InMemoryOrderRepository';
import { SqliteOrderRepository } from '../infrastructure/SqliteOrderRepository';
import { OrdersFacade } from './OrdersFacade';
import type { SaveOrderInput } from './OrdersService';
import type { OrderSort } from '../domain/OrderSorting';

/** Pedido com cliente nova (cada chamada cadastra uma cliente com este nome e telefone). */
type TestInput = Partial<SaveOrderInput> & { client?: string; phone?: string };
const input = ({ client = 'Rafael Costa', phone = '11977776666', ...over }: TestInput = {}): SaveOrderInput => ({
  newCustomer: { name: client, phone, address: '' },
  item: 'Chaveiro Nome',
  quantity: 10,
  totalCents: 10000,
  dueDate: '2026-12-05',
  status: 'Aprovado / Na Fila',
  payment: 'Pendente',
  notes: '',
  ...over
});

interface Repos {
  orders: OrderRepository;
  customers: CustomerRepository;
  uow: UnitOfWork;
}

const inMemory = (): Repos => ({ orders: new InMemoryOrderRepository(), customers: new InMemoryCustomerRepository(), uow: new ImmediateUnitOfWork() });
const sqlite = (): Repos => {
  const db = SqliteDatabase.open(':memory:');
  return { orders: new SqliteOrderRepository(db), customers: new SqliteCustomerRepository(db), uow: db };
};

describe.each<[string, () => Repos]>([
  ['em memória', inMemory],
  ['SQLite', sqlite]
])('OrdersFacade (%s)', (_name, makeRepos) => {
  let orders: OrdersFacade;
  let repos: Repos;

  beforeEach(() => {
    repos = makeRepos();
    orders = new OrdersFacade(repos.orders, repos.customers, new SequentialIdGenerator('ord'), new FixedClock('2026-12-02'), repos.uow);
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
    expect(() => orders.save(input({ dueDate: '2026-02-30' }))).toThrow('prazo de entrega válido');
    expect(() => orders.save(input({ dueDate: '05/12/2026' }))).toThrow('prazo de entrega válido');
  });

  it('aceita pedido sem prazo ("A Definir"), que nunca fica urgente', () => {
    const quote = orders.save(input({ status: 'Orçamento', dueDate: null }));
    expect(quote).toMatchObject({ dueDate: null, dueState: 'unscheduled' });
    expect(orders.save({ ...input({ dueDate: '  ' }), id: quote.id }).dueDate).toBeNull();
    expect(orders.get(quote.id)?.dueDate).toBeNull();
    expect(orders.summary()).toEqual({ openCount: 1, urgentCount: 0, receivableCents: 10000 });
    expect(orders.statusMessage(quote.id).text).toContain('*Previsão/Prazo:* A Definir');

    expect(orders.save({ ...input({ dueDate: '2026-12-01' }), id: quote.id }).dueState).toBe('overdue');
  });

  it('busca por cliente, produto, observações e telefone, sem acentos', () => {
    orders.save(input({ client: 'Mariana Silva', phone: '(11) 99999-8888', item: 'Vaso Decoração' }));
    orders.save(input({ client: 'João Pedro', item: 'Chaveiro Pet', notes: 'Pedir foto do gato' }));
    const found = (search: string) => orders.list({ search }).map((o) => o.client);
    expect(found('MARIANA')).toEqual(['Mariana Silva']);
    expect(found('decoracao')).toEqual(['Mariana Silva']);
    expect(found('joao')).toEqual(['João Pedro']);
    expect(found('gato')).toEqual(['João Pedro']);
    expect(found('99999')).toEqual(['Mariana Silva']);
    expect(found('(11) 8888-77777')).toEqual([]);
    expect(found('nada disso')).toEqual([]);
    expect(found('')).toHaveLength(2);
  });

  it('busca junto com os filtros', () => {
    orders.save(input({ client: 'Ana', item: 'Chaveiro', payment: 'Pago Total' }));
    orders.save(input({ client: 'Bia', item: 'Chaveiro' }));
    orders.save(input({ client: 'Cris', item: 'Vaso', payment: 'Pago Total' }));
    expect(orders.list({ search: 'chaveiro', payment: 'Pago Total' }).map((o) => o.client)).toEqual(['Ana']);
  });

  it('ordena: entregues no fim, "A Definir" antes deles, e as outras ordens', () => {
    orders.save(input({ client: 'Entregue antigo', status: 'Entregue', dueDate: '2026-06-01' }));
    orders.save(input({ client: 'Daqui a 8 dias', dueDate: '2026-12-10' }));
    orders.save(input({ client: 'Sem data', status: 'Orçamento', dueDate: null }));
    orders.save(input({ client: 'Atrasado', dueDate: '2026-11-30' }));
    orders.save(input({ client: 'Entregue recente', status: 'Entregue', dueDate: '2026-11-20' }));
    orders.save(input({ client: 'Entregue sem data', status: 'Entregue', dueDate: null }));
    const order = (sort?: OrderSort) => orders.list({ sort }).map((o) => o.client);

    expect(order()).toEqual(['Atrasado', 'Daqui a 8 dias', 'Sem data', 'Entregue recente', 'Entregue antigo', 'Entregue sem data']);
    expect(order('due-desc')).toEqual(['Daqui a 8 dias', 'Atrasado', 'Sem data', 'Entregue recente', 'Entregue antigo', 'Entregue sem data']);
    expect(order('recent')).toEqual(['Entregue sem data', 'Entregue recente', 'Atrasado', 'Sem data', 'Daqui a 8 dias', 'Entregue antigo']);
    expect(order('client')).toEqual(['Atrasado', 'Daqui a 8 dias', 'Entregue antigo', 'Entregue recente', 'Entregue sem data', 'Sem data']);
  });
});
