import { contextBridge, ipcRenderer } from 'electron';
import { createIpcClient } from '@shared/infrastructure/ipc/createIpcClient';
import { CATALOG_FEATURE, CATALOG_METHODS, type CatalogService } from '@features/catalog/application/CatalogService';
import { ORDERS_FEATURE, ORDERS_METHODS, type OrdersService } from '@features/orders/application/OrdersService';
import { CASHFLOW_FEATURE, CASHFLOW_METHODS, type CashFlowService } from '@features/cashflow/application/CashFlowService';
import { PRICING_FEATURE, PRICING_METHODS, type PricingService } from '@features/pricing/application/PricingService';
import { SHARING_FEATURE, SHARING_METHODS, type SharingService } from '@features/sharing/application/SharingService';
import { BACKUP_FEATURE, BACKUP_METHODS, type BackupService } from '@features/backup/application/BackupService';
import type { NessadaiaApi } from './api';

const api: NessadaiaApi = {
  catalog: createIpcClient<CatalogService>(ipcRenderer, CATALOG_FEATURE, CATALOG_METHODS),
  orders: createIpcClient<OrdersService>(ipcRenderer, ORDERS_FEATURE, ORDERS_METHODS),
  cashflow: createIpcClient<CashFlowService>(ipcRenderer, CASHFLOW_FEATURE, CASHFLOW_METHODS),
  pricing: createIpcClient<PricingService>(ipcRenderer, PRICING_FEATURE, PRICING_METHODS),
  sharing: createIpcClient<SharingService>(ipcRenderer, SHARING_FEATURE, SHARING_METHODS),
  backup: createIpcClient<BackupService>(ipcRenderer, BACKUP_FEATURE, BACKUP_METHODS)
};

contextBridge.exposeInMainWorld('nessadaia', api);
