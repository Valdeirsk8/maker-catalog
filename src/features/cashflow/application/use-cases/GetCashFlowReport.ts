import { CashFlowStatement } from '../../domain/CashFlowStatement';
import type { CashTransactionRepository } from '../../domain/CashTransactionRepository';
import type { CashFlowFilter, CashFlowReportDTO } from '../CashFlowService';
import { toTransactionDTO } from '../transactionMapper';

/** Monta os cards de resumo, os dados dos gráficos e o histórico do período. */
export class GetCashFlowReport {
  constructor(private readonly transactions: CashTransactionRepository) {}

  execute(filter: CashFlowFilter = {}): CashFlowReportDTO {
    const month = filter.month ?? '';
    const type = filter.type ?? 'Todos';
    const period = this.transactions.findAll().filter((t) => t.inMonth(month));
    const statement = new CashFlowStatement(period);

    return {
      totalInCents: statement.totalIn.cents,
      totalOutCents: statement.totalOut.cents,
      netBalanceCents: statement.netBalance.cents,
      maintenanceReserveCents: statement.maintenanceReserve.cents,
      expensesByCategory: [...statement.expensesByCategory].map(([category, amount]) => ({
        category,
        amountCents: amount.cents
      })),
      transactions: period
        .filter((t) => type === 'Todos' || t.type === type)
        .sort((a, b) => b.date.compare(a.date))
        .map(toTransactionDTO)
    };
  }
}
