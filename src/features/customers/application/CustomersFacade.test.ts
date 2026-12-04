import { beforeEach, describe, expect, it } from 'vitest';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { InMemoryAtelierProfileRepository } from '@features/atelier/infrastructure/InMemoryAtelierProfileRepository';
import { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { FixedClock, ImmediateUnitOfWork, SequentialIdGenerator } from '@shared/testing/doubles';
import { CustomerOrderStatsReader } from '@features/orders/application/CustomerOrderStats';
import { OrdersFacade } from '@features/orders/application/OrdersFacade';
import type { SaveOrderInput } from '@features/orders/application/OrdersService';
import type { OrderRepository } from '@features/orders/domain/OrderRepository';
import { InMemoryOrderEventRepository } from '@features/orders/infrastructure/InMemoryOrderEventRepository';
import { InMemoryOrderRepository } from '@features/orders/infrastructure/InMemoryOrderRepository';
import { SqliteOrderRepository } from '@features/orders/infrastructure/SqliteOrderRepository';
import type { CustomerRepository } from '../domain/CustomerRepository';
import { InMemoryCustomerRepository } from '../infrastructure/InMemoryCustomerRepository';
import { SqliteCustomerRepository } from '../infrastructure/SqliteCustomerRepository';
import { CustomersFacade } from './CustomersFacade';

interface Repos {
  orders: OrderRepository;
  customers: CustomerRepository;
  uow: UnitOfWork;
}

/** Pedido de um item (atalhos `item`, `quantity` e `totalCents` para o item único). */
type TestOrder = Partial<SaveOrderInput> & { item?: string; quantity?: number; totalCents?: number };
const order = ({ item = 'Chaveiro', quantity = 1, totalCents = 1500, ...over }: TestOrder = {}): SaveOrderInput => ({
  items: [{ description: item, quantity, amountCents: totalCents }],
  paidCents: 0,
  dueDate: '2026-12-10',
  status: 'Aprovado / Na Fila',
  notes: '',
  ...over
});
const firstItem = (o: { items: { description: string }[] }) => o.items[0]!.description;

describe.each<[string, () => Repos]>([
  ['em memória', () => ({ orders: new InMemoryOrderRepository(), customers: new InMemoryCustomerRepository(), uow: new ImmediateUnitOfWork() })],
  [
    'SQLite',
    () => {
      const db = SqliteDatabase.open(':memory:');
      return { orders: new SqliteOrderRepository(db), customers: new SqliteCustomerRepository(db), uow: db };
    }
  ]
])('Clientes e pedidos (%s)', (_name, makeRepos) => {
  let customers: CustomersFacade;
  let orders: OrdersFacade;

  beforeEach(() => {
    const r = makeRepos();
    const ids = new SequentialIdGenerator('id');
    customers = new CustomersFacade(r.customers, new CustomerOrderStatsReader(r.orders), ids);
    orders = new OrdersFacade(r.orders, r.customers, ids, new FixedClock('2026-12-02'), r.uow, new InMemoryAtelierProfileRepository(), new InMemoryOrderEventRepository());
  });

  it('cadastra, edita e devolve o telefone formatado', () => {
    const c = customers.save({ name: 'Mariana Silva', phone: '(11) 99999-8888', address: '' });
    expect(c).toMatchObject({ name: 'Mariana Silva', phone: '11999998888', phoneFormatted: '(11) 99999-8888', orderCount: 0, openOrderCount: 0 });
    const edited = customers.save({ id: c.id, name: 'Mariana S.', phone: '', address: 'Retira no ateliê' });
    expect(customers.get(c.id)).toEqual(edited);
    expect(edited).toMatchObject({ phone: '', phoneFormatted: '', address: 'Retira no ateliê' });
    expect(() => customers.save({ id: 'nao-existe', name: 'X', phone: '', address: '' })).toThrow('Cliente não encontrada');
  });

  it('busca e ordena por nome ou pelo pedido mais recente', () => {
    const bia = customers.save({ name: 'Bia', phone: '', address: 'Vila Mariana' });
    const ana = customers.save({ name: 'Ana Júlia', phone: '11999998888', address: '' });
    customers.save({ name: 'Carla', phone: '', address: '' });
    orders.save(order({ customerId: ana.id }));
    orders.save(order({ customerId: bia.id }));

    expect(customers.list().map((c) => c.name)).toEqual(['Ana Júlia', 'Bia', 'Carla']);
    expect(customers.list({ sort: 'recent' }).map((c) => c.name)).toEqual(['Bia', 'Ana Júlia', 'Carla']);
    expect(customers.list({ search: 'julia' }).map((c) => c.name)).toEqual(['Ana Júlia']);
    expect(customers.list({ search: 'mariana' }).map((c) => c.name)).toEqual(['Bia']);
    expect(customers.list({ search: '9999-88' }).map((c) => c.name)).toEqual(['Ana Júlia']);
    expect(customers.list({ search: '+55 (11) 99999-8888' }).map((c) => c.name)).toEqual(['Ana Júlia']);
    expect(customers.list({ search: 'mariana', includeAddress: false })).toEqual([]);
    expect(orders.list({ search: '+55 11 99999-8888' }).map((o) => o.client)).toEqual(['Ana Júlia']);
  });

  it('conta os pedidos e só exclui cliente sem pedidos', () => {
    const c = customers.save({ name: 'Mariana', phone: '', address: '' });
    orders.save(order({ customerId: c.id }));
    orders.save(order({ customerId: c.id, status: 'Entregue' }));
    expect(customers.get(c.id)).toMatchObject({ orderCount: 2, openOrderCount: 1 });
    expect(() => customers.remove(c.id)).toThrow('A cliente Mariana tem 2 pedidos. Exclua os pedidos ou troque a cliente deles antes.');

    const sem = customers.save({ name: 'Sem pedidos', phone: '', address: '' });
    customers.remove(sem.id);
    expect(customers.get(sem.id)).toBeNull();
  });

  it('avisa quando o telefone já é de outra cliente (com ou sem 55)', () => {
    const mae = customers.save({ name: 'Mari Silva', phone: '11999998888', address: '' });
    expect(customers.phoneOwner('+55 (11) 99999-8888')).toEqual({ id: mae.id, name: 'Mari Silva' });
    expect(customers.phoneOwner('11999998888', mae.id)).toBeNull();
    expect(customers.phoneOwner('')).toBeNull();
    // O aviso não bloqueia: mãe e filha podem dividir o número.
    expect(customers.save({ name: 'Filha', phone: '11999998888', address: '' }).phone).toBe('11999998888');
  });

  it('cadastra a cliente nova junto com o pedido, e não grava a cliente se o pedido for inválido', () => {
    const saved = orders.save(order({ newCustomer: { name: 'Paula Reis', phone: '21988887777', address: 'Centro' } })).order;
    expect(saved).toMatchObject({ client: 'Paula Reis', phone: '21988887777' });
    expect(customers.list()).toEqual([expect.objectContaining({ id: saved.customerId, name: 'Paula Reis', orderCount: 1 })]);

    expect(() => orders.save(order({ quantity: 0, newCustomer: { name: 'Fantasma', phone: '', address: '' } }))).toThrow('quantidade');
    expect(() => orders.save(order({ newCustomer: { name: 'Fone ruim', phone: '1234', address: '' } }))).toThrow('WhatsApp com DDD');
    expect(customers.list().map((c) => c.name)).toEqual(['Paula Reis']);
  });

  it('pedido precisa de cliente existente, e não aceita cliente cadastrada e nova ao mesmo tempo', () => {
    expect(() => orders.save(order())).toThrow('Escolha a cliente do pedido');
    const c = customers.save({ name: 'Ana', phone: '', address: '' });
    expect(() => orders.save(order({ customerId: c.id, newCustomer: { name: 'Bia', phone: '', address: '' } }))).toThrow('não os dois');
    expect(customers.list().map((x) => x.name)).toEqual(['Ana']);
    expect(() => orders.save(order({ customerId: 'sumiu' }))).toThrow('Cliente não encontrada');
  });

  it('corrigir o telefone no cadastro corrige o WhatsApp de todos os pedidos dela', () => {
    const c = customers.save({ name: 'Mariana', phone: '11911112222', address: '' });
    const o1 = orders.save(order({ customerId: c.id })).order;
    const o2 = orders.save(order({ customerId: c.id, item: 'Vaso' })).order;
    customers.save({ id: c.id, name: 'Mariana Silva', phone: '11933334444', address: '' });

    for (const id of [o1.id, o2.id]) {
      expect(orders.message({ orderId: id }).recipient).toMatchObject({ name: 'Mariana Silva', phone: '11933334444' });
      expect(orders.message({ orderId: id, stage: 'charge' }).text).toContain('Olá, *Mariana*!');
      expect(orders.get(id)).toMatchObject({ client: 'Mariana Silva', phone: '11933334444' });
    }
    expect(orders.markAsPaid(o1.id).cashDescription).toBe('Pedido: Mariana Silva (1x Chaveiro)');
  });

  it('"Ver pedidos" filtra pelo cadastro: inclui entregues e não traz homônimas parciais', () => {
    const maria = customers.save({ name: 'Maria', phone: '', address: '' });
    const mariana = customers.save({ name: 'Mariana', phone: '', address: '' });
    orders.save(order({ customerId: maria.id, item: 'A' }));
    orders.save(order({ customerId: maria.id, item: 'B', status: 'Entregue' }));
    orders.save(order({ customerId: mariana.id, item: 'C' }));

    expect(orders.list({ customerId: maria.id }).map(firstItem)).toEqual(['A', 'B']);
    expect(orders.list({ search: 'maria' }).map(firstItem).sort()).toEqual(['A', 'B', 'C']);
    expect(orders.list({ customerId: maria.id, status: 'Ativos' }).map(firstItem)).toEqual(['A']);
  });
});
