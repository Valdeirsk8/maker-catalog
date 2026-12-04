import type { IdGenerator } from '@shared/application/IdGenerator';
import type { UnitOfWork } from '@shared/application/UnitOfWork';
import { catalogCategoriesMissingFor, type CatalogCategory } from '@features/catalog/domain/CatalogCategory';
import type { CatalogCategoryRepository } from '@features/catalog/domain/CatalogCategoryRepository';
import type { ProductRepository } from '@features/catalog/domain/ProductRepository';
import { categoriesMissingFor, type CashCategory } from '@features/cashflow/domain/CashCategory';
import type { CashCategoryRepository } from '@features/cashflow/domain/CashCategoryRepository';
import type { CashTransactionRepository } from '@features/cashflow/domain/CashTransactionRepository';
import type { CustomerRepository } from '@features/customers/domain/CustomerRepository';
import type { OrderEventRepository } from '@features/orders/domain/OrderEventRepository';
import type { OrderRepository } from '@features/orders/domain/OrderRepository';
import { AtelierProfile } from '@features/atelier/domain/AtelierProfile';
import type { AtelierProfileRepository } from '@features/atelier/domain/AtelierProfileRepository';
import type { SelectionRepository } from '@features/selections/domain/SelectionRepository';
import type { AppStateRepository } from '../domain/AppStateRepository';
import type { BackupContents } from './BackupTranslator';

export interface DataStoreRepositories {
  products: ProductRepository;
  productCategories: CatalogCategoryRepository;
  orders: OrderRepository;
  orderEvents: OrderEventRepository;
  customers: CustomerRepository;
  transactions: CashTransactionRepository;
  cashCategories: CashCategoryRepository;
  appState: AppStateRepository;
  selections: SelectionRepository;
  atelier: AtelierProfileRepository;
}

/** Agrupa os repositórios das features para ler/substituir todos os dados de uma vez. */
export class DataStore {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly repos: DataStoreRepositories,
    private readonly ids: IdGenerator
  ) {}

  read(): BackupContents {
    const r = this.repos;
    return {
      isDemo: r.appState.isDemo(),
      products: r.products.findAll(),
      customers: r.customers.findAll(),
      orders: r.orders.findAll(),
      orderEvents: r.orderEvents.findAll(),
      transactions: r.transactions.findAll(),
      cashCategories: r.cashCategories.findAll(),
      productCategories: r.productCategories.findAll(),
      selections: r.selections.findAll().sort((a, b) => a.code - b.code),
      lastSelectionCode: r.selections.lastCode(),
      atelier: r.atelier.get().toProps()
    };
  }

  /**
   * Substitui tudo atomicamente, preservando a ordem do arquivo (mais recente primeiro).
   * As categorias padrão sempre ficam; as da usuária só são trocadas se o
   * conteúdo trouxer a lista. Categorias usadas nos produtos e lançamentos e
   * ainda não cadastradas são cadastradas, para aparecerem nas listas de escolha.
   */
  replaceAll(contents: BackupContents): void {
    const r = this.repos;
    const newId = () => this.ids.next();
    this.uow.run(() => {
      r.products.deleteAll();
      r.orderEvents.deleteAll();
      // Pedidos apontam para clientes (chave estrangeira): apaga os pedidos antes e grava as clientes antes.
      r.orders.deleteAll();
      r.customers.deleteAll();
      r.transactions.deleteAll();
      [...contents.products].reverse().forEach((p) => r.products.save(p));
      contents.customers.forEach((c) => r.customers.save(c));
      [...contents.orders].reverse().forEach((o) => r.orders.save(o));
      // A linha do tempo vem junto com os pedidos (backup antigo e "Limpar Exemplos": vazia).
      const orderIds = new Set(contents.orders.map((o) => o.id));
      (contents.orderEvents ?? []).filter((e) => orderIds.has(e.orderId)).forEach((e) => r.orderEvents.add(e));
      [...contents.transactions].reverse().forEach((t) => r.transactions.save(t));

      if (contents.cashCategories) this.replaceCustomCashCategories(contents.cashCategories);
      categoriesMissingFor(contents.transactions, r.cashCategories.findAll(), newId).forEach((c) => r.cashCategories.save(c));

      if (contents.productCategories) this.replaceCustomProductCategories(contents.productCategories);
      catalogCategoriesMissingFor(contents.products, r.productCategories.findAll(), newId).forEach((c) => r.productCategories.save(c));

      // Seleções: sempre trocadas (backup antigo e "Limpar Exemplos" ficam sem nenhuma). O contador
      // nunca desce, para uma seleção nova não repetir o código de um PDF que já está na pasta.
      const lastCode = r.selections.lastCode();
      r.selections.deleteAll();
      (contents.selections ?? []).forEach((s) => r.selections.save(s));
      r.selections.setLastCode(Math.max(lastCode, contents.lastSelectionCode ?? 0, ...(contents.selections ?? []).map((s) => s.code)));
      // Dados do ateliê são cadastro da usuária, não exemplo: só mudam os campos que o arquivo trouxer.
      if (contents.atelier) {
        const present = Object.entries(contents.atelier).filter(([, value]) => value !== undefined);
        r.atelier.save(AtelierProfile.restore({ ...r.atelier.get().toProps(), ...Object.fromEntries(present) }));
      }

      r.appState.setDemo(contents.isDemo);
      r.appState.markInitialized();
    });
  }

  private replaceCustomCashCategories(categories: readonly CashCategory[]): void {
    const repo = this.repos.cashCategories;
    repo.deleteCustom();
    for (const category of categories) {
      const duplicate = repo.findAll().some((c) => c.id === category.id || c.conflictsWith(category.type, category.name));
      if (!duplicate) repo.save(category);
    }
  }

  private replaceCustomProductCategories(categories: readonly CatalogCategory[]): void {
    const repo = this.repos.productCategories;
    repo.deleteCustom();
    for (const category of categories) {
      const duplicate = repo.findAll().some((c) => c.id === category.id || c.conflictsWith(category.name));
      if (!duplicate) repo.save(category);
    }
  }
}
