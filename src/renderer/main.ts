import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import './styles.css';

import { initConfirmDialog } from '@shared/ui/confirmDialog';
import { onDataChanged } from '@shared/ui/events';
import { initTabs, onTabActivated, switchTab } from '@shared/ui/tabs';
import { BackupActions } from '@features/backup/ui/BackupActions';
import { CashFlowView } from '@features/cashflow/ui/CashFlowView';
import { CatalogView } from '@features/catalog/ui/CatalogView';
import { ProductModal } from '@features/catalog/ui/ProductModal';
import { OrderModal } from '@features/orders/ui/OrderModal';
import { OrdersView } from '@features/orders/ui/OrdersView';
import { PricingView } from '@features/pricing/ui/PricingView';
import { UpdateBanner } from '@features/updates/ui/UpdateBanner';

/** Composição da interface: cria as telas de cada feature e conecta as interações entre elas. */
function bootstrap(): void {
  const renderAll = async () => {
    await Promise.all([catalog.render(), orders.render(), cashflow.render(), backup.refresh()]);
  };

  const productModal = new ProductModal(() => void renderAll());
  const catalog = new CatalogView(productModal);
  const orderModal = new OrderModal(() => void renderAll());
  const orders = new OrdersView(orderModal);
  const cashflow = new CashFlowView();
  const pricing = new PricingView((draft) => {
    switchTab('catalogo');
    void productModal.open(null, draft);
  });
  const backup = new BackupActions();
  const updateBanner = new UpdateBanner();

  initConfirmDialog();
  initTabs();
  [productModal, catalog, orderModal, orders, cashflow, pricing, backup, updateBanner].forEach((part) => part.init());

  onTabActivated('catalogo', () => void catalog.render());
  onTabActivated('pedidos', () => void orders.render());
  onTabActivated('caixa', () => void cashflow.render());
  onTabActivated('calculadora', () => void pricing.calculate());
  onDataChanged(renderAll);

  void renderAll();
  void pricing.calculate();
}

window.addEventListener('DOMContentLoaded', bootstrap);
