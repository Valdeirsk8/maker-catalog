import { beforeEach, describe, expect, it } from 'vitest';
import { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { FixedClock, SequentialIdGenerator } from '@shared/testing/doubles';
import type { CashTransactionRepository } from '../domain/CashTransactionRepository';
import { InMemoryCashTransactionRepository } from '../infrastructure/InMemoryCashTransactionRepository';
import { SqliteCashTransactionRepository } from '../infrastructure/SqliteCashTransactionRepository';
import { CashFlowFacade } from './CashFlowFacade';

describe.each<[string, () => CashTransactionRepository]>([
  ['em memória', () => new InMemoryCashTransactionRepository()],
  ['SQLite', () => new SqliteCashTransactionRepository(SqliteDatabase.open(':memory:'))]
])('CashFlowFacade (%s)', (_name, makeRepo) => {
  let cash: CashFlowFacade;

  beforeEach(() => {
    cash = new CashFlowFacade(makeRepo(), new SequentialIdGenerator('tx'), new FixedClock('2026-12-02'));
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

  it('oferece as categorias por tipo', () => {
    expect(cash.categories('saida').map((c) => c.value)).toContain('Peças & Manutenção');
    expect(cash.categories('entrada')[0]).toEqual({ value: 'Venda de Peça', label: 'Venda de Peça / Kit' });
  });
});
