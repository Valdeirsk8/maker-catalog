import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import type { CashTransactionRepository } from '../domain/CashTransactionRepository';
import { ORDER_SALE_CATEGORY, TRANSACTION_CATEGORIES, type CategoryOption, type TransactionType } from '../domain/TransactionCategory';
import type { AddTransactionInput, CashFlowFilter, CashFlowReportDTO, CashFlowService, CashTransactionDTO } from './CashFlowService';
import { AddCashTransaction } from './use-cases/AddCashTransaction';
import { GetCashFlowReport } from './use-cases/GetCashFlowReport';

export class CashFlowFacade implements CashFlowService {
  private readonly addTransaction: AddCashTransaction;
  private readonly getReport: GetCashFlowReport;

  constructor(
    private readonly transactions: CashTransactionRepository,
    ids: IdGenerator,
    private readonly clock: Clock
  ) {
    this.addTransaction = new AddCashTransaction(transactions, ids);
    this.getReport = new GetCashFlowReport(transactions);
  }

  categories(type: TransactionType): CategoryOption[] {
    return [...(TRANSACTION_CATEGORIES[type] ?? [])];
  }

  report(filter?: CashFlowFilter): CashFlowReportDTO {
    return this.getReport.execute(filter);
  }

  add(input: AddTransactionInput): CashTransactionDTO {
    return this.addTransaction.execute(input);
  }

  registerOrderPayment(description: string, amountCents: number): CashTransactionDTO {
    return this.addTransaction.execute({
      type: 'entrada',
      category: ORDER_SALE_CATEGORY,
      description,
      amountCents,
      date: this.clock.today().iso
    });
  }

  remove(id: string): void {
    this.transactions.delete(id);
  }
}
