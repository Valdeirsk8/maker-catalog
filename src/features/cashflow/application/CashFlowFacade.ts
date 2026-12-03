import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import type { CashCategoryRepository } from '../domain/CashCategoryRepository';
import type { CashTransactionRepository } from '../domain/CashTransactionRepository';
import { ORDER_SALE_CATEGORY, type CategoryOption, type TransactionType } from '../domain/TransactionCategory';
import type {
  AddCategoryInput,
  AddTransactionInput,
  CashCategoryDTO,
  CashFlowFilter,
  CashFlowReportDTO,
  CashFlowService,
  CashTransactionDTO
} from './CashFlowService';
import { AddCashTransaction } from './use-cases/AddCashTransaction';
import { GetCashFlowReport } from './use-cases/GetCashFlowReport';
import { ManageCashCategories } from './use-cases/ManageCashCategories';

export class CashFlowFacade implements CashFlowService {
  private readonly addTransaction: AddCashTransaction;
  private readonly getReport: GetCashFlowReport;
  private readonly manageCategories: ManageCashCategories;

  constructor(
    private readonly transactions: CashTransactionRepository,
    private readonly categoryRepository: CashCategoryRepository,
    ids: IdGenerator,
    private readonly clock: Clock,
    uow: UnitOfWork
  ) {
    this.addTransaction = new AddCashTransaction(transactions, categoryRepository, ids);
    this.getReport = new GetCashFlowReport(transactions);
    this.manageCategories = new ManageCashCategories(categoryRepository, transactions, ids, uow);
  }

  categories(type: TransactionType): CategoryOption[] {
    return this.categoryRepository
      .findAll()
      .filter((c) => c.type === type)
      .map((c) => ({ value: c.name, label: c.label }));
  }

  listCategories(): CashCategoryDTO[] {
    return this.manageCategories.list();
  }

  addCategory(input: AddCategoryInput): CashCategoryDTO {
    return this.manageCategories.add(input);
  }

  renameCategory(id: string, name: string): CashCategoryDTO {
    return this.manageCategories.rename(id, name);
  }

  removeCategory(id: string): void {
    this.manageCategories.remove(id);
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
