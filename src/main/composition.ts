import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import type { Logger } from '@shared/application/Logger';
import type { Scheduler } from '@shared/application/Scheduler';
import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { CatalogFacade } from '@features/catalog/application/CatalogFacade';
import { SqliteCatalogCategoryRepository } from '@features/catalog/infrastructure/SqliteCatalogCategoryRepository';
import { SqliteProductRepository } from '@features/catalog/infrastructure/SqliteProductRepository';
import { CustomersFacade } from '@features/customers/application/CustomersFacade';
import { SqliteCustomerRepository } from '@features/customers/infrastructure/SqliteCustomerRepository';
import { CustomerOrderStatsReader } from '@features/orders/application/CustomerOrderStats';
import { OrdersFacade } from '@features/orders/application/OrdersFacade';
import { SqliteOrderEventRepository } from '@features/orders/infrastructure/SqliteOrderEventRepository';
import { SqliteOrderRepository } from '@features/orders/infrastructure/SqliteOrderRepository';
import { CashFlowFacade } from '@features/cashflow/application/CashFlowFacade';
import { SqliteCashCategoryRepository } from '@features/cashflow/infrastructure/SqliteCashCategoryRepository';
import { SqliteCashTransactionRepository } from '@features/cashflow/infrastructure/SqliteCashTransactionRepository';
import { PricingFacade } from '@features/pricing/application/PricingFacade';
import { SharingFacade } from '@features/sharing/application/SharingFacade';
import type { ClipboardPort, ExternalLinkPort, ImageFilePort } from '@features/sharing/application/SharingService';
import { BackupFacade } from '@features/backup/application/BackupFacade';
import type { BackupFilePort } from '@features/backup/application/BackupService';
import { BackupTranslator } from '@features/backup/application/BackupTranslator';
import { DataStore } from '@features/backup/application/DataStore';
import { SqliteAppStateRepository } from '@features/backup/infrastructure/SqliteAppStateRepository';
import { AtelierFacade } from '@features/atelier/application/AtelierFacade';
import { SqliteAtelierProfileRepository } from '@features/atelier/infrastructure/SqliteAtelierProfileRepository';
import { SelectionsFacade } from '@features/selections/application/SelectionsFacade';
import type { ImageResolver, PdfRenderer, SelectionFiles } from '@features/selections/application/SelectionsService';
import { SqliteSelectionRepository } from '@features/selections/infrastructure/SqliteSelectionRepository';
import { AboutFacade } from '@features/about/application/AboutFacade';
import type { AppInfoProvider } from '@features/about/application/AboutService';
import { UpdatesFacade } from '@features/updates/application/UpdatesFacade';
import type { UpdaterPort, UpdateStatusPublisher } from '@features/updates/application/UpdatesService';

export interface PlatformAdapters {
  clock: Clock;
  ids: IdGenerator;
  clipboard: ClipboardPort;
  externalLinks: ExternalLinkPort;
  imageFiles: ImageFilePort;
  backupFiles: BackupFilePort;
  updater: UpdaterPort;
  updateStatus: UpdateStatusPublisher;
  scheduler: Scheduler;
  logger: Logger;
  appInfo: AppInfoProvider;
  pdfRenderer: PdfRenderer;
  imageResolver: ImageResolver;
  selectionFiles: SelectionFiles;
}

/**
 * Raiz de composição: conecta as portas de cada feature aos adaptadores
 * concretos (SQLite + plataforma). Não importa Electron, para ser testável.
 */
export function createApplication(db: SqliteDatabase, platform: PlatformAdapters) {
  const products = new SqliteProductRepository(db);
  const productCategories = new SqliteCatalogCategoryRepository(db);
  const customers = new SqliteCustomerRepository(db);
  const orders = new SqliteOrderRepository(db);
  const orderEvents = new SqliteOrderEventRepository(db);
  const transactions = new SqliteCashTransactionRepository(db);
  const cashCategories = new SqliteCashCategoryRepository(db);
  const appState = new SqliteAppStateRepository(db);
  const selections = new SqliteSelectionRepository(db);
  const atelier = new SqliteAtelierProfileRepository(db);

  const store = new DataStore(
    db,
    { products, productCategories, customers, orders, orderEvents, transactions, cashCategories, appState, selections, atelier },
    platform.ids
  );

  return {
    catalog: new CatalogFacade(products, productCategories, platform.ids, db, atelier),
    customers: new CustomersFacade(customers, new CustomerOrderStatsReader(orders), platform.ids),
    orders: new OrdersFacade(orders, customers, platform.ids, platform.clock, db, atelier, orderEvents),
    cashflow: new CashFlowFacade(transactions, cashCategories, platform.ids, platform.clock, db),
    pricing: new PricingFacade(),
    sharing: new SharingFacade(platform.clipboard, platform.externalLinks, platform.imageFiles),
    backup: new BackupFacade(store, new BackupTranslator(platform.ids), platform.backupFiles, appState, platform.clock),
    atelier: new AtelierFacade(atelier),
    selections: new SelectionsFacade({
      selections,
      products,
      customers,
      atelier,
      renderer: platform.pdfRenderer,
      images: platform.imageResolver,
      files: platform.selectionFiles,
      whatsapp: platform.externalLinks,
      ids: platform.ids,
      clock: platform.clock,
      uow: db
    }),
    updates: new UpdatesFacade(platform.updater, platform.updateStatus, platform.scheduler, platform.logger),
    about: new AboutFacade(platform.appInfo)
  };
}

export type Application = ReturnType<typeof createApplication>;
