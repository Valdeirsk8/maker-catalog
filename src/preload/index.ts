import { contextBridge, ipcRenderer } from 'electron';
import { createIpcClient } from '@shared/infrastructure/ipc/createIpcClient';
import { subscribeIpcEvent } from '@shared/infrastructure/ipc/subscribeIpcEvent';
import { CATALOG_FEATURE, CATALOG_METHODS, type CatalogService } from '@features/catalog/application/CatalogService';
import { CUSTOMERS_FEATURE, CUSTOMERS_METHODS, type CustomersService } from '@features/customers/application/CustomersService';
import { ORDERS_FEATURE, ORDERS_METHODS, type OrdersService } from '@features/orders/application/OrdersService';
import { CASHFLOW_FEATURE, CASHFLOW_METHODS, type CashFlowService } from '@features/cashflow/application/CashFlowService';
import { PRICING_FEATURE, PRICING_METHODS, type PricingService } from '@features/pricing/application/PricingService';
import { SHARING_FEATURE, SHARING_METHODS, type SharingService } from '@features/sharing/application/SharingService';
import { BACKUP_FEATURE, BACKUP_METHODS, type BackupService } from '@features/backup/application/BackupService';
import {
  UPDATES_FEATURE,
  UPDATES_METHODS,
  UPDATES_STATUS_EVENT,
  type UpdatesService
} from '@features/updates/application/UpdatesService';
import { ABOUT_FEATURE, ABOUT_METHODS, type AboutService } from '@features/about/application/AboutService';
import type { UpdateStatus } from '@features/updates/domain/UpdateStatus';
import { ATELIER_FEATURE, ATELIER_METHODS, type AtelierService } from '@features/atelier/application/AtelierService';
import { SELECTIONS_FEATURE, SELECTIONS_METHODS, type SelectionsService } from '@features/selections/application/SelectionsService';
import type { MakerCatalogApi } from './api';

const api: MakerCatalogApi = {
  catalog: createIpcClient<CatalogService>(ipcRenderer, CATALOG_FEATURE, CATALOG_METHODS),
  customers: createIpcClient<CustomersService>(ipcRenderer, CUSTOMERS_FEATURE, CUSTOMERS_METHODS),
  orders: createIpcClient<OrdersService>(ipcRenderer, ORDERS_FEATURE, ORDERS_METHODS),
  cashflow: createIpcClient<CashFlowService>(ipcRenderer, CASHFLOW_FEATURE, CASHFLOW_METHODS),
  pricing: createIpcClient<PricingService>(ipcRenderer, PRICING_FEATURE, PRICING_METHODS),
  sharing: createIpcClient<SharingService>(ipcRenderer, SHARING_FEATURE, SHARING_METHODS),
  backup: createIpcClient<BackupService>(ipcRenderer, BACKUP_FEATURE, BACKUP_METHODS),
  updates: {
    ...createIpcClient<UpdatesService>(ipcRenderer, UPDATES_FEATURE, UPDATES_METHODS),
    onStatusChanged: subscribeIpcEvent<UpdateStatus>(ipcRenderer, UPDATES_FEATURE, UPDATES_STATUS_EVENT)
  },
  about: createIpcClient<AboutService>(ipcRenderer, ABOUT_FEATURE, ABOUT_METHODS),
  atelier: createIpcClient<AtelierService>(ipcRenderer, ATELIER_FEATURE, ATELIER_METHODS),
  selections: createIpcClient<SelectionsService>(ipcRenderer, SELECTIONS_FEATURE, SELECTIONS_METHODS)
};

contextBridge.exposeInMainWorld('makerCatalog', api);
