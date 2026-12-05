import type { AsyncService } from '@shared/infrastructure/ipc/ipcContract';
import type { CatalogService } from '@features/catalog/application/CatalogService';
import type { CustomersService } from '@features/customers/application/CustomersService';
import type { OrdersService } from '@features/orders/application/OrdersService';
import type { CashFlowService } from '@features/cashflow/application/CashFlowService';
import type { PricingService } from '@features/pricing/application/PricingService';
import type { SharingService } from '@features/sharing/application/SharingService';
import type { BackupService } from '@features/backup/application/BackupService';
import type { AboutService } from '@features/about/application/AboutService';
import type { UpdatesService } from '@features/updates/application/UpdatesService';
import type { UpdateStatus } from '@features/updates/domain/UpdateStatus';
import type { AtelierService } from '@features/atelier/application/AtelierService';
import type { SelectionsService } from '@features/selections/application/SelectionsService';

/** API exposta pela ponte segura (contextBridge) em `window.makerCatalog`. */
export interface MakerCatalogApi {
  catalog: AsyncService<CatalogService>;
  customers: AsyncService<CustomersService>;
  orders: AsyncService<OrdersService>;
  cashflow: AsyncService<CashFlowService>;
  pricing: AsyncService<PricingService>;
  sharing: AsyncService<SharingService>;
  backup: AsyncService<BackupService>;
  updates: AsyncService<UpdatesService> & {
    /** Avisa quando a situação da atualização muda. Devolve a função que cancela o aviso. */
    onStatusChanged(listener: (status: UpdateStatus) => void): () => void;
  };
  about: AsyncService<AboutService>;
  atelier: AsyncService<AtelierService>;
  selections: AsyncService<SelectionsService>;
}
