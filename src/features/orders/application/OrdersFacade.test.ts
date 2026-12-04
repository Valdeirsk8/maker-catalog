import { beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { FixedClock, ImmediateUnitOfWork, SequentialIdGenerator } from '@shared/testing/doubles';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import { InMemoryCustomerRepository } from '@features/customers/infrastructure/InMemoryCustomerRepository';
import type { AtelierProfileRepository } from '@features/atelier/domain/AtelierProfileRepository';
import { InMemoryAtelierProfileRepository } from '@features/atelier/infrastructure/InMemoryAtelierProfileRepository';
import { SqliteAtelierProfileRepository } from '@features/atelier/infrastructure/SqliteAtelierProfileRepository';
import { SqliteCustomerRepository } from '@features/customers/infrastructure/SqliteCustomerRepository';
import type { OrderRepository } from '../domain/OrderRepository';
import { InMemoryOrderRepository } from '../infrastructure/InMemoryOrderRepository';
import { SqliteOrderRepository } from '../infrastructure/SqliteOrderRepository';
import { AtelierProfile } from '@features/atelier/domain/AtelierProfile';
import { Customer } from '@features/customers/domain/Customer';
import { PixPayload } from '@features/atelier/domain/PixPayload';
import { OrdersFacade } from './OrdersFacade';
import type { OrderDTO, SaveOrderInput } from './OrdersService';
import type { OrderSort } from '../domain/OrderSorting';

/**
 * Pedido de um item com cliente nova (cada chamada cadastra uma cliente com este nome e telefone).
 * `item`, `quantity` e `totalCents` montam o item único; `paidPercent` calcula o já recebido.
 */
type TestInput = Partial<SaveOrderInput> & { client?: string; phone?: string; item?: string; quantity?: number; totalCents?: number; paidPercent?: number };
const input = ({
  client = 'Rafael Costa',
  phone = '11977776666',
  item = 'Chaveiro Nome',
  quantity = 10,
  totalCents = 10000,
  paidPercent = 0,
  ...over
}: TestInput = {}): SaveOrderInput => ({
  newCustomer: { name: client, phone, address: '' },
  items: [{ description: item, quantity, amountCents: totalCents }],
  paidCents: Math.round((totalCents * paidPercent) / 100),
  dueDate: '2026-12-05',
  status: 'Aprovado / Na Fila',
  notes: '',
  ...over
});
/** Mesmo pedido, salvo de novo (edição) sem cadastrar outra cliente. */
const again = (saved: OrderDTO, over: Partial<SaveOrderInput> = {}): SaveOrderInput => ({
  id: saved.id,
  customerId: saved.customerId,
  items: saved.items,
  paidCents: saved.paidCents,
  dueDate: saved.dueDate,
  status: saved.status,
  notes: saved.notes,
  ...over
});

interface Repos {
  orders: OrderRepository;
  customers: CustomerRepository;
  atelier: AtelierProfileRepository;
  uow: UnitOfWork;
}

const inMemory = (): Repos => ({
  orders: new InMemoryOrderRepository(),
  customers: new InMemoryCustomerRepository(),
  atelier: new InMemoryAtelierProfileRepository(),
  uow: new ImmediateUnitOfWork()
});
const sqlite = (): Repos => {
  const db = SqliteDatabase.open(':memory:');
  return { orders: new SqliteOrderRepository(db), customers: new SqliteCustomerRepository(db), atelier: new SqliteAtelierProfileRepository(db), uow: db };
};

describe.each<[string, () => Repos]>([
  ['em memória', inMemory],
  ['SQLite', sqlite]
])('OrdersFacade (%s)', (_name, makeRepos) => {
  let orders: OrdersFacade;
  let repos: Repos;

  beforeEach(() => {
    repos = makeRepos();
    orders = new OrdersFacade(repos.orders, repos.customers, new SequentialIdGenerator('ord'), new FixedClock('2026-12-02'), repos.uow, repos.atelier);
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
    orders.save(input({ client: 'Entregue', status: 'Entregue', paidPercent: 100 }));
    orders.save(input({ client: 'Fila' }));
    expect(orders.list({ status: 'Ativos' }).map((o) => o.client)).toEqual(['Fila']);
    expect(orders.list({ status: 'Entregue' }).map((o) => o.client)).toEqual(['Entregue']);
    expect(orders.list({ payment: 'Pendente' }).map((o) => o.client)).toEqual(['Fila']);
  });

  it('resume pedidos em aberto, urgentes e total a receber', () => {
    orders.save(input({ dueDate: '2026-12-02', paidPercent: 50, totalCents: 7600 }));
    orders.save(input({ dueDate: '2026-12-05', totalCents: 10000 }));
    orders.save(input({ dueDate: '2026-12-01', status: 'Pronto', paidPercent: 100, totalCents: 3200 }));
    orders.save(input({ dueDate: '2026-11-01', status: 'Entregue', paidPercent: 100 }));
    expect(orders.summary()).toEqual({ openCount: 3, urgentCount: 2, receivableCents: 13800 });
  });

  it('edita, troca status, quita e exclui pedidos', () => {
    const created = orders.save(input()).order;
    orders.save(again(created, { notes: '5 azul e 5 rosa' }));
    expect(orders.get(created.id)?.notes).toBe('5 azul e 5 rosa');

    expect(orders.changeStatus(created.id, 'Imprimindo').status).toBe('Imprimindo');

    const paid = orders.markAsPaid(created.id);
    expect(paid.receivedCents).toBe(10000);
    expect(paid.order.paymentStatus).toBe('Pago Total');
    expect(paid.cashDescription).toBe('Pedido: Rafael Costa (10x Chaveiro Nome)');

    orders.remove(created.id);
    expect(orders.list()).toEqual([]);
  });

  it('devolve a mensagem com o telefone da cliente', () => {
    const created = orders.save(input()).order;
    const msg = orders.message({ orderId: created.id, stage: 'charge' });
    expect(msg.recipient).toEqual({ customerId: created.customerId, name: 'Rafael Costa', firstName: 'Rafael', phone: '11977776666', phoneFormatted: '(11) 97777-6666', hasWhatsApp: true });
    expect(msg.text).toContain('*Status:* Aprovado / Na Fila');
  });

  describe('prévia da mensagem (atendimento guiado)', () => {
    const plain = (s: string) => s.replace(/ /g, ' ');
    const withPix = () =>
      repos.atelier.save(
        AtelierProfile.create({ whatsappPhone: '', quoteValidityDays: 7, pixKeyType: 'email', pixKey: 'Nessadaia@Gmail.com', pixName: 'Ateliê Nessa', pixCity: 'Sinop', signature: 'Vanessa' })
      );
    const quote = (over: TestInput = {}) =>
      orders.save(input({ client: 'Camila Andrade', status: 'Orçamento', dueDate: null, totalCents: 10800, notes: 'Rua das Flores, 10', ...over })).order;

    it('orçamento de R$ 108,00 com sinal de 50%: Pix válido com 54.00, chave e nome normalizados e o txid do pedido', () => {
      withPix();
      const o = quote();
      const msg = orders.message({ orderId: o.id });
      expect(msg).toMatchObject({ stage: 'quote', stageLabel: 'Orçamento', includeImage: true });
      expect(msg.pix).toMatchObject({ offered: true, missingKey: false, depositPercent: 50, depositCents: 5400, remainingCents: 10800, kind: 'deposit', amountCents: 5400, warning: null });
      expect(PixPayload.isValid(msg.pix.code)).toBe(true);
      expect(msg.pix.code).toContain('540554.00');
      expect(msg.pix.code).toContain('0119nessadaia@gmail.com');
      expect(msg.pix.code).toContain('5912ATELIE NESSA6005SINOP');
      expect(msg.pix.code).toContain(`05${String(PixPayload.txidFor(o.id).length).padStart(2, '0')}${PixPayload.txidFor(o.id)}`);
      expect(msg.text).toContain('Olá, *Camila*!');
      expect(plain(msg.text)).toContain('o sinal é de *R$ 54,00* no Pix');
      expect(msg.text).toContain('Orçamento válido até 09/12.');
      expect(msg.text.endsWith('\n\nVanessa')).toBe(true);
      expect(msg.image).toEqual({
        title: 'ORÇAMENTO',
        firstName: 'Camila',
        items: [{ quantity: 10, description: 'Chaveiro Nome', amountCents: 10800 }],
        totalCents: 10800,
        dueDate: null,
        validUntil: '2026-12-09',
        paidCents: 0,
        pendingCents: 10800
      });
      // A imagem nunca leva observações, endereço nem telefone.
      expect(JSON.stringify(msg.image)).not.toMatch(/Rua das Flores|11977776666|Andrade/);
    });

    it('o valor é escolhido na hora: restante, outro valor (com aviso acima do restante) ou sem Pix', () => {
      withPix();
      const o = quote();
      expect(orders.message({ orderId: o.id, pix: { kind: 'remaining' } }).pix).toMatchObject({ kind: 'remaining', amountCents: 10800 });
      const custom = orders.message({ orderId: o.id, pix: { kind: 'custom', amountCents: 2000 } });
      expect(custom.pix).toMatchObject({ kind: 'custom', amountCents: 2000, warning: null });
      expect(plain(custom.text)).toContain('o Pix é de *R$ 20,00*');
      expect(orders.message({ orderId: o.id, pix: { kind: 'custom', amountCents: 20000 } }).pix.warning).toContain('maior do que falta receber');
      expect(() => orders.message({ orderId: o.id, pix: { kind: 'custom', amountCents: 0 } })).toThrow('maior que zero');
      expect(() => orders.message({ orderId: o.id, pix: { kind: 'custom', amountCents: -5 } })).toThrow('maior que zero');
      const none = orders.message({ orderId: o.id, pix: { kind: 'none' } });
      expect(none.pix).toMatchObject({ amountCents: 0, code: '' });
      expect(none.text).toContain('é só me confirmar por aqui');
      expect(() => orders.message({ orderId: o.id, stage: 'nada' as never })).toThrow('Etapa da mensagem inválida');
    });

    it('pedido quitado e brinde de R$ 0,00 não oferecem Pix', () => {
      withPix();
      const paid = orders.save(input({ status: 'Pronto', paidPercent: 100 })).order;
      const gift = orders.save(input({ status: 'Pronto', totalCents: 0 })).order;
      for (const o of [paid, gift]) {
        const msg = orders.message({ orderId: o.id, pix: { kind: 'remaining' } });
        expect(msg.pix).toMatchObject({ offered: false, missingKey: false, kind: 'none', amountCents: 0, code: '' });
        expect(msg.image.title).toBe('PEDIDO');
        expect(msg.text).not.toContain('Pix');
      }
      expect(orders.message({ orderId: paid.id }).stage).toBe('ready');
    });

    it('sem chave cadastrada tudo funciona sem Pix, e a prévia avisa', () => {
      const o = quote();
      const msg = orders.message({ orderId: o.id });
      expect(msg.pix).toMatchObject({ offered: false, missingKey: true, amountCents: 0, code: '' });
      expect(msg.text).not.toContain('Pix');
    });

    it('Pronto com saldo: o card abre em Cobrança; a etapa Pronto usa o restante no Pix', () => {
      withPix();
      const o = orders.save(input({ status: 'Pronto', paidPercent: 50, totalCents: 7600 })).order;
      expect(orders.message({ orderId: o.id })).toMatchObject({ stage: 'charge', includeImage: true, pix: { kind: 'remaining', amountCents: 3800 } });
      const ready = orders.message({ orderId: o.id, stage: 'ready' });
      expect(ready).toMatchObject({ stage: 'ready', stageLabel: 'Pronto', includeImage: true, image: { title: 'COBRANÇA', validUntil: null } });
      expect(ready.pix).toMatchObject({ kind: 'remaining', amountCents: 3800 });
    });

    it('cliente sem WhatsApp (ou com número antigo sem DDD): a prévia sai, mas sem abrir a conversa', () => {
      const o = orders.save(input({ phone: '' })).order;
      expect(orders.message({ orderId: o.id }).recipient).toMatchObject({ phone: '', phoneFormatted: '', hasWhatsApp: false });
      const old = orders.save(input({ client: 'Antiga', phone: '' })).order;
      // Dado antigo, sem DDD (o cadastro só recusa ao editar).
      repos.customers.save(Customer.restore({ ...repos.customers.findById(old.customerId)!.toProps(), phone: '99998888' }));
      expect(orders.message({ orderId: old.id }).recipient).toMatchObject({ phone: '99998888', hasWhatsApp: false });
    });

    it('sinal já pago: o pedido de sinal vira "sem Pix" (não sobra chip de sinal)', () => {
      withPix();
      const o = quote({ paidPercent: 50 });
      const msg = orders.message({ orderId: o.id, pix: { kind: 'deposit' } });
      expect(msg.pix).toMatchObject({ depositCents: 0, kind: 'none', amountCents: 0, code: '' });
    });
  });

  it('recusa prazo inválido', () => {
    expect(() => orders.save(input({ dueDate: '2026-02-30' }))).toThrow('prazo de entrega válido');
    expect(() => orders.save(input({ dueDate: '05/12/2026' }))).toThrow('prazo de entrega válido');
  });

  it('aceita pedido sem prazo ("A Definir"), que nunca fica urgente', () => {
    const quote = orders.save(input({ status: 'Orçamento', dueDate: null })).order;
    expect(quote).toMatchObject({ dueDate: null, dueState: 'unscheduled' });
    expect(orders.save(again(quote, { dueDate: '  ' })).order.dueDate).toBeNull();
    expect(orders.get(quote.id)?.dueDate).toBeNull();
    expect(orders.summary()).toEqual({ openCount: 1, urgentCount: 0, receivableCents: 10000 });
    expect(orders.message({ orderId: quote.id }).text).toContain('*Previsão/Prazo:* A Definir');

    expect(orders.save(again(quote, { dueDate: '2026-12-01' })).order.dueState).toBe('overdue');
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
    orders.save(input({ client: 'Ana', item: 'Chaveiro', paidPercent: 100 }));
    orders.save(input({ client: 'Bia', item: 'Chaveiro' }));
    orders.save(input({ client: 'Cris', item: 'Vaso', paidPercent: 100 }));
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

  it('vários itens: inclui um item depois do sinal e calcula o que falta (aceite da issue #4)', () => {
    const first = orders.save(input({ item: 'Topo de Bolo', quantity: 1, totalCents: 7000, paidPercent: 50 }));
    expect(first.receivedDeltaCents).toBe(3500);
    expect(first.order).toMatchObject({ totalCents: 7000, paidCents: 3500, pendingCents: 3500, paymentStatus: 'Sinal Pago' });
    expect(first.order.items[0]).toMatchObject({ description: 'Topo de Bolo', addedOn: '2026-12-02' });

    const updated = orders.save(again(first.order, { items: [...first.order.items, { description: 'Chaveiro extra', quantity: 1, amountCents: 2500 }] }));
    expect(updated.receivedDeltaCents).toBe(0);
    expect(updated.order).toMatchObject({ totalCents: 9500, paidCents: 3500, pendingCents: 6000, paymentStatus: 'Sinal Pago' });
    expect(updated.order.items.map((i) => i.description)).toEqual(['Topo de Bolo', 'Chaveiro extra']);
    expect(updated.order.items[0]!.id).toBe(first.order.items[0]!.id);
    expect(updated.cashDescription).toBe('Pedido: Rafael Costa (1x Topo de Bolo, 1x Chaveiro extra)');

    const settled = orders.markAsPaid(first.order.id);
    expect(settled.receivedCents).toBe(6000);
    expect(orders.summary().receivableCents).toBe(0);
    expect(orders.list({ payment: 'Pago Total' })).toHaveLength(1);
  });

  it('aumentar o recebido ao editar devolve a diferença para lançar no caixa', () => {
    const created = orders.save(input({ totalCents: 8000 })).order;
    const res = orders.save(again(created, { paidCents: 3000 }));
    expect(res.receivedDeltaCents).toBe(3000);
    expect(orders.list({ payment: 'Sinal Pago' })).toHaveLength(1);
    expect(orders.save(again(res.order, { paidCents: 2000 })).receivedDeltaCents).toBe(-1000);
  });

  it('não grava nada quando o pedido é inválido (nem a cliente nova)', () => {
    expect(() => orders.save(input({ items: [] }))).toThrow('pelo menos um item');
    expect(() => orders.save(input({ paidCents: -1 }))).toThrow('negativo');
    expect(orders.list()).toEqual([]);
    expect(repos.customers.findAll()).toEqual([]);
  });
});
