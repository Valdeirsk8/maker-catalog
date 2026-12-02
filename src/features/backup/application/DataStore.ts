import type { UnitOfWork } from '@shared/application/UnitOfWork';
import type { ProductRepository } from '@features/catalog/domain/ProductRepository';
import type { CashTransactionRepository } from '@features/cashflow/domain/CashTransactionRepository';
import type { OrderRepository } from '@features/orders/domain/OrderRepository';
import type { AppStateRepository } from '../domain/AppStateRepository';
import type { BackupContents } from './BackupTranslator';

/** Agrupa os repositórios das features para ler/substituir todos os dados de uma vez. */
export class DataStore {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly products: ProductRepository,
    private readonly orders: OrderRepository,
    private readonly transactions: CashTransactionRepository,
    private readonly appState: AppStateRepository
  ) {}

  read(): BackupContents {
    return {
      isDemo: this.appState.isDemo(),
      products: this.products.findAll(),
      orders: this.orders.findAll(),
      transactions: this.transactions.findAll()
    };
  }

  /** Substitui tudo atomicamente, preservando a ordem do arquivo (mais recente primeiro). */
  replaceAll(contents: BackupContents): void {
    this.uow.run(() => {
      this.products.deleteAll();
      this.orders.deleteAll();
      this.transactions.deleteAll();
      [...contents.products].reverse().forEach((p) => this.products.save(p));
      [...contents.orders].reverse().forEach((o) => this.orders.save(o));
      [...contents.transactions].reverse().forEach((t) => this.transactions.save(t));
      this.appState.setDemo(contents.isDemo);
      this.appState.markInitialized();
    });
  }
}
