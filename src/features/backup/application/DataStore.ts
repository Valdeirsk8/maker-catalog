import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import type { ProductRepository } from '@features/catalog/domain/ProductRepository';
import { categoriesMissingFor, type CashCategory } from '@features/cashflow/domain/CashCategory';
import type { CashCategoryRepository } from '@features/cashflow/domain/CashCategoryRepository';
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
    private readonly categories: CashCategoryRepository,
    private readonly appState: AppStateRepository,
    private readonly ids: IdGenerator
  ) {}

  read(): BackupContents {
    return {
      isDemo: this.appState.isDemo(),
      products: this.products.findAll(),
      orders: this.orders.findAll(),
      transactions: this.transactions.findAll(),
      categories: this.categories.findAll()
    };
  }

  /**
   * Substitui tudo atomicamente, preservando a ordem do arquivo (mais recente primeiro).
   * As categorias padrão sempre ficam; as da usuária só são trocadas se o
   * conteúdo trouxer a lista. Categorias usadas nos lançamentos e ainda não
   * cadastradas são cadastradas, para aparecerem na lista do lançamento rápido.
   */
  replaceAll(contents: BackupContents): void {
    this.uow.run(() => {
      this.products.deleteAll();
      this.orders.deleteAll();
      this.transactions.deleteAll();
      [...contents.products].reverse().forEach((p) => this.products.save(p));
      [...contents.orders].reverse().forEach((o) => this.orders.save(o));
      [...contents.transactions].reverse().forEach((t) => this.transactions.save(t));
      if (contents.categories) this.replaceCustomCategories(contents.categories);
      categoriesMissingFor(contents.transactions, this.categories.findAll(), () => this.ids.next()).forEach((c) =>
        this.categories.save(c)
      );
      this.appState.setDemo(contents.isDemo);
      this.appState.markInitialized();
    });
  }

  private replaceCustomCategories(categories: readonly CashCategory[]): void {
    this.categories.deleteCustom();
    for (const category of categories) {
      const registered = this.categories.findAll();
      const duplicate = registered.some((c) => c.id === category.id || c.conflictsWith(category.type, category.name));
      if (!duplicate) this.categories.save(category);
    }
  }
}
