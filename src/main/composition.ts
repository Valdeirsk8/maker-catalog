import type { Clock } from '@shared/application/Clock';
import type { IdGenerator } from '@shared/application/IdGenerator';
import type { SqliteDatabase } from '@shared/infrastructure/sqlite/SqliteDatabase';
import { CatalogFacade } from '@features/catalog/application/CatalogFacade';
import { SqliteProductRepository } from '@features/catalog/infrastructure/SqliteProductRepository';
import { OrdersFacade } from '@features/orders/application/OrdersFacade';
import { SqliteOrderRepository } from '@features/orders/infrastructure/SqliteOrderRepository';
import { CashFlowFacade } from '@features/cashflow/application/CashFlowFacade';
import { SqliteCashTransactionRepository } from '@features/cashflow/infrastructure/SqliteCashTransactionRepository';
import { PricingFacade } from '@features/pricing/application/PricingFacade';
import { SharingFacade } from '@features/sharing/application/SharingFacade';
import type { ClipboardPort, ExternalLinkPort, ImageFilePort } from '@features/sharing/application/SharingService';
import { BackupFacade } from '@features/backup/application/BackupFacade';
import type { BackupFilePort } from '@features/backup/application/BackupService';
import { BackupTranslator } from '@features/backup/application/BackupTranslator';
import { DataStore } from '@features/backup/application/DataStore';
import { SqliteAppStateRepository } from '@features/backup/infrastructure/SqliteAppStateRepository';

export interface PlatformAdapters {
  clock: Clock;
  ids: IdGenerator;
  clipboard: ClipboardPort;
  externalLinks: ExternalLinkPort;
  imageFiles: ImageFilePort;
  backupFiles: BackupFilePort;
}

/**
 * Raiz de composição: conecta as portas de cada feature aos adaptadores
 * concretos (SQLite + plataforma). Não importa Electron, para ser testável.
 */
export function createApplication(db: SqliteDatabase, platform: PlatformAdapters) {
  const products = new SqliteProductRepository(db);
  const orders = new SqliteOrderRepository(db);
  const transactions = new SqliteCashTransactionRepository(db);
  const appState = new SqliteAppStateRepository(db);

  const store = new DataStore(db, products, orders, transactions, appState);

  return {
    catalog: new CatalogFacade(products, platform.ids),
    orders: new OrdersFacade(orders, platform.ids, platform.clock),
    cashflow: new CashFlowFacade(transactions, platform.ids, platform.clock),
    pricing: new PricingFacade(),
    sharing: new SharingFacade(platform.clipboard, platform.externalLinks, platform.imageFiles),
    backup: new BackupFacade(store, new BackupTranslator(platform.ids), platform.backupFiles, appState, platform.clock)
  };
}

export type Application = ReturnType<typeof createApplication>;
