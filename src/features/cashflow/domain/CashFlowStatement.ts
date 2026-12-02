import { Money } from '@shared/domain/Money';
import type { CashTransaction } from './CashTransaction';
import { MAINTENANCE_RESERVE_PERCENT } from './TransactionCategory';

/** Value Object com o balanço de um período. */
export class CashFlowStatement {
  readonly totalIn: Money;
  readonly totalOut: Money;
  readonly expensesByCategory: ReadonlyMap<string, Money>;

  constructor(transactions: readonly CashTransaction[]) {
    let totalIn = Money.ZERO;
    let totalOut = Money.ZERO;
    const byCategory = new Map<string, Money>();
    for (const t of transactions) {
      if (t.isIncome()) {
        totalIn = totalIn.add(t.amount);
      } else {
        totalOut = totalOut.add(t.amount);
        byCategory.set(t.category, (byCategory.get(t.category) ?? Money.ZERO).add(t.amount));
      }
    }
    this.totalIn = totalIn;
    this.totalOut = totalOut;
    this.expensesByCategory = byCategory;
  }

  /** Saldo líquido (lucro): entradas menos saídas. */
  get netBalance(): Money {
    return this.totalIn.subtract(this.totalOut);
  }

  /** Reserva de manutenção: 10% de todas as entradas do período. */
  get maintenanceReserve(): Money {
    return this.totalIn.percentage(MAINTENANCE_RESERVE_PERCENT);
  }
}
