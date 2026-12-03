import { beforeEach, describe, expect, it } from 'vitest';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { FixedClock, ImmediateUnitOfWork, SequentialIdGenerator } from '@shared/testing/doubles';
import type { CashCategoryRepository } from '../domain/CashCategoryRepository';
import type { CashTransactionRepository } from '../domain/CashTransactionRepository';
import { InMemoryCashCategoryRepository } from '../infrastructure/InMemoryCashCategoryRepository';
import { InMemoryCashTransactionRepository } from '../infrastructure/InMemoryCashTransactionRepository';
import { SqliteCashCategoryRepository } from '../infrastructure/SqliteCashCategoryRepository';
import { SqliteCashTransactionRepository } from '../infrastructure/SqliteCashTransactionRepository';
import { CashFlowFacade } from './CashFlowFacade';

interface Repos {
  transactions: CashTransactionRepository;
  categories: CashCategoryRepository;
  uow: UnitOfWork;
}

describe.each<[string, () => Repos]>([
  [
    'em memória',
    () => ({
      transactions: new InMemoryCashTransactionRepository(),
      categories: new InMemoryCashCategoryRepository(),
      uow: new ImmediateUnitOfWork()
    })
  ],
  [
    'SQLite',
    () => {
      const db = SqliteDatabase.open(':memory:');
      return { transactions: new SqliteCashTransactionRepository(db), categories: new SqliteCashCategoryRepository(db), uow: db };
    }
  ]
])('CashFlowFacade (%s)', (_name, makeRepos) => {
  let cash: CashFlowFacade;

  beforeEach(() => {
    const repos = makeRepos();
    cash = new CashFlowFacade(repos.transactions, repos.categories, new SequentialIdGenerator('tx'), new FixedClock('2026-12-02'), repos.uow);
    // Mesmos dados do exemplo do manual
    cash.add({ type: 'entrada', category: 'Venda de Peça', description: 'Sinal Camila', amountCents: 3800, date: '2026-11-30' });
    cash.add({ type: 'entrada', category: 'Venda de Peça', description: 'Topo de Bolo', amountCents: 3200, date: '2026-12-01' });
    cash.add({ type: 'saida', category: 'Filamento PLA/PETG', description: 'Rolo PLA', amountCents: 10890, date: '2026-11-27' });
    cash.add({ type: 'saida', category: 'Argolas/Embalagens/Insumos', description: 'Argolas', amountCents: 2450, date: '2026-11-29' });
  });

  it('calcula receita, despesas, saldo e reserva de manutenção de 10%', () => {
    const r = cash.report();
    expect(r.totalInCents).toBe(7000);
    expect(r.totalOutCents).toBe(13340);
    expect(r.netBalanceCents).toBe(-6340);
    expect(r.maintenanceReserveCents).toBe(700);
    expect(r.expensesByCategory).toEqual([
      { category: 'Argolas/Embalagens/Insumos', amountCents: 2450 },
      { category: 'Filamento PLA/PETG', amountCents: 10890 }
    ]);
  });

  it('filtra por mês (resumo e tabela) e por tipo (só a tabela)', () => {
    const dez = cash.report({ month: '2026-12', type: 'saida' });
    expect(dez.totalInCents).toBe(3200);
    expect(dez.transactions).toEqual([]);
    expect(cash.report({ type: 'entrada' }).transactions.map((t) => t.description)).toEqual(['Topo de Bolo', 'Sinal Camila']);
  });

  it('ordena o histórico da data mais recente para a mais antiga', () => {
    expect(cash.report().transactions.map((t) => t.date)).toEqual(['2026-12-01', '2026-11-30', '2026-11-29', '2026-11-27']);
  });

  it('lança pagamento de pedido como venda com a data de hoje', () => {
    const t = cash.registerOrderPayment('Pedido: Camila (2x Kit)', 3800);
    expect(t).toMatchObject({ type: 'entrada', category: 'Venda de Peça', date: '2026-12-02', amountCents: 3800 });
  });

  it('valida e exclui lançamentos', () => {
    expect(() => cash.add({ type: 'saida', category: 'Energia/Outros', description: 'x', amountCents: 0, date: '2026-12-02' })).toThrow('maior que zero');
    expect(() => cash.add({ type: 'saida', category: 'Energia/Outros', description: ' ', amountCents: 10, date: '2026-12-02' })).toThrow('descrição');
    const id = cash.report().transactions[0]!.id;
    cash.remove(id);
    expect(cash.report().transactions).toHaveLength(3);
  });

  it('só aceita lançamentos em categorias cadastradas para o tipo', () => {
    expect(() => cash.add({ type: 'saida', category: 'Inexistente', description: 'x', amountCents: 10, date: '2026-12-02' })).toThrow(
      'Categoria não encontrada'
    );
    // Categoria de entrada não serve para uma saída.
    expect(() => cash.add({ type: 'saida', category: 'Venda de Peça', description: 'x', amountCents: 10, date: '2026-12-02' })).toThrow(
      'Categoria não encontrada'
    );
  });

  it('vem com as categorias padrão da instalação', () => {
    expect(cash.categories('entrada')).toEqual([
      { value: 'Venda de Peça', label: 'Venda de Peça / Kit' },
      { value: 'Sinal / Encomenda', label: 'Sinal / Encomenda' },
      { value: 'Outras Entradas', label: 'Outras Entradas' }
    ]);
    expect(cash.categories('saida').map((c) => c.value)).toEqual([
      'Filamento PLA/PETG',
      'Peças & Manutenção',
      'Argolas/Embalagens/Insumos',
      'Energia/Outros'
    ]);
    const list = cash.listCategories();
    expect(list.every((c) => c.isDefault)).toBe(true);
    expect(list.find((c) => c.name === 'Venda de Peça')).toMatchObject({ id: 'cat_venda_peca', type: 'entrada', transactionCount: 2 });
  });

  it('cadastra categorias de entrada e de saída, depois das padrão', () => {
    const frete = cash.addCategory({ type: 'saida', name: '  Frete   Correios ' });
    expect(frete).toMatchObject({ type: 'saida', name: 'Frete Correios', label: 'Frete Correios', isDefault: false, transactionCount: 0 });
    cash.addCategory({ type: 'entrada', name: 'Aulas de modelagem' });

    expect(cash.categories('saida').at(-1)).toEqual({ value: 'Frete Correios', label: 'Frete Correios' });
    expect(cash.categories('entrada').map((c) => c.value)).toEqual(['Venda de Peça', 'Sinal / Encomenda', 'Outras Entradas', 'Aulas de modelagem']);

    cash.add({ type: 'saida', category: 'Frete Correios', description: 'Envio Sedex', amountCents: 2290, date: '2026-12-02' });
    expect(cash.report().expensesByCategory).toContainEqual({ category: 'Frete Correios', amountCents: 2290 });
    expect(cash.listCategories().find((c) => c.id === frete.id)?.transactionCount).toBe(1);
  });

  it('não aceita nome vazio, longo demais ou repetido no mesmo tipo', () => {
    expect(() => cash.addCategory({ type: 'saida', name: '   ' })).toThrow('Informe o nome da categoria.');
    expect(() => cash.addCategory({ type: 'saida', name: 'x'.repeat(41) })).toThrow('até 40 caracteres');
    expect(() => cash.addCategory({ type: 'saida', name: 'energia/outros' })).toThrow('Já existe a categoria de saída "Energia / Outros"');
    expect(() => cash.addCategory({ type: 'entrada', name: 'Venda de Peça / Kit' })).toThrow('Já existe a categoria de entrada');
    // O mesmo nome pode existir no outro tipo.
    expect(cash.addCategory({ type: 'entrada', name: 'Energia/Outros' }).type).toBe('entrada');
  });

  it('renomeia uma categoria da usuária e leva os lançamentos junto', () => {
    const frete = cash.addCategory({ type: 'saida', name: 'Frete' });
    cash.add({ type: 'saida', category: 'Frete', description: 'Sedex', amountCents: 2000, date: '2026-12-02' });
    cash.addCategory({ type: 'saida', name: 'Embalagem Presente' });

    expect(() => cash.renameCategory(frete.id, 'embalagem presente')).toThrow('Já existe');
    const renamed = cash.renameCategory(frete.id, 'Frete / Correios');
    expect(renamed).toMatchObject({ id: frete.id, name: 'Frete / Correios', transactionCount: 1 });
    expect(cash.report().transactions.find((t) => t.description === 'Sedex')?.category).toBe('Frete / Correios');
    // Renomear para o próprio nome (mudando só maiúsculas) é permitido.
    expect(cash.renameCategory(frete.id, 'frete / correios').name).toBe('frete / correios');
  });

  it('exclui categorias da usuária; os lançamentos mantêm o nome', () => {
    const frete = cash.addCategory({ type: 'saida', name: 'Frete' });
    cash.add({ type: 'saida', category: 'Frete', description: 'Sedex', amountCents: 2000, date: '2026-12-02' });
    cash.removeCategory(frete.id);

    expect(cash.categories('saida').map((c) => c.value)).not.toContain('Frete');
    expect(cash.report().transactions.find((t) => t.description === 'Sedex')?.category).toBe('Frete');
    expect(() => cash.add({ type: 'saida', category: 'Frete', description: 'x', amountCents: 10, date: '2026-12-02' })).toThrow(
      'Categoria não encontrada'
    );
  });

  it('protege as categorias padrão', () => {
    expect(() => cash.renameCategory('cat_venda_peca', 'Vendas')).toThrow('As categorias padrão não podem ser alteradas');
    expect(() => cash.removeCategory('cat_filamento')).toThrow('As categorias padrão não podem ser alteradas');
    expect(() => cash.removeCategory('nao-existe')).toThrow('Categoria não encontrada.');
    expect(cash.categories('saida')).toHaveLength(4);
  });
});
