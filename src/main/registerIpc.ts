import type { IpcMain } from 'electron';
import { registerIpcService } from '@shared/infrastructure/ipc/registerIpcService';
import { CATALOG_FEATURE, CATALOG_METHODS } from '@features/catalog/application/CatalogService';
import { CUSTOMERS_FEATURE, CUSTOMERS_METHODS } from '@features/customers/application/CustomersService';
import { ORDERS_FEATURE, ORDERS_METHODS } from '@features/orders/application/OrdersService';
import { CASHFLOW_FEATURE, CASHFLOW_METHODS } from '@features/cashflow/application/CashFlowService';
import { PRICING_FEATURE, PRICING_METHODS } from '@features/pricing/application/PricingService';
import { SHARING_FEATURE, SHARING_METHODS } from '@features/sharing/application/SharingService';
import { BACKUP_FEATURE, BACKUP_METHODS } from '@features/backup/application/BackupService';
import { UPDATES_FEATURE, UPDATES_METHODS } from '@features/updates/application/UpdatesService';
import { ABOUT_FEATURE, ABOUT_METHODS } from '@features/about/application/AboutService';
import { ATELIER_FEATURE, ATELIER_METHODS } from '@features/atelier/application/AtelierService';
import { SELECTIONS_FEATURE, SELECTIONS_METHODS } from '@features/selections/application/SelectionsService';
import type { Application } from './composition';

/** Publica a porta de entrada de cada feature como canais IPC. */
export function registerIpc(ipcMain: IpcMain, app: Application): void {
  registerIpcService(ipcMain, CATALOG_FEATURE, CATALOG_METHODS, app.catalog);
  registerIpcService(ipcMain, CUSTOMERS_FEATURE, CUSTOMERS_METHODS, app.customers);
  registerIpcService(ipcMain, ORDERS_FEATURE, ORDERS_METHODS, app.orders);
  registerIpcService(ipcMain, CASHFLOW_FEATURE, CASHFLOW_METHODS, app.cashflow);
  registerIpcService(ipcMain, PRICING_FEATURE, PRICING_METHODS, app.pricing);
  registerIpcService(ipcMain, SHARING_FEATURE, SHARING_METHODS, app.sharing);
  registerIpcService(ipcMain, BACKUP_FEATURE, BACKUP_METHODS, app.backup);
  registerIpcService(ipcMain, UPDATES_FEATURE, UPDATES_METHODS, app.updates);
  registerIpcService(ipcMain, ABOUT_FEATURE, ABOUT_METHODS, app.about);
  registerIpcService(ipcMain, ATELIER_FEATURE, ATELIER_METHODS, app.atelier);
  registerIpcService(ipcMain, SELECTIONS_FEATURE, SELECTIONS_METHODS, app.selections);
}
