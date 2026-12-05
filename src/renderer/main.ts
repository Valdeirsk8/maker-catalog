import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import './styles.css';

import { initConfirmDialog } from '@shared/ui/confirmDialog';
import { initDropdownMenu } from '@shared/ui/dropdownMenu';
import { onDataChanged } from '@shared/ui/events';
import { formatBRL } from '@shared/ui/format';
import { initTabs, onTabActivated, switchTab } from '@shared/ui/tabs';
import { AboutModal } from '@features/about/ui/AboutModal';
import { AtelierProfileModal } from '@features/atelier/ui/AtelierProfileModal';
import { BrandName } from '@features/atelier/ui/BrandName';
import { BackupActions } from '@features/backup/ui/BackupActions';
import { CashCategoriesModal } from '@features/cashflow/ui/CashCategoriesModal';
import { CashFlowView } from '@features/cashflow/ui/CashFlowView';
import { CatalogCategoriesModal } from '@features/catalog/ui/CatalogCategoriesModal';
import { BulkTagPanel } from '@features/catalog/ui/BulkTagPanel';
import { CatalogView } from '@features/catalog/ui/CatalogView';
import { ProductTagsModal } from '@features/catalog/ui/ProductTagsModal';
import { CustomerModal } from '@features/customers/ui/CustomerModal';
import { CustomersView } from '@features/customers/ui/CustomersView';
import { avatarClass, initials } from '@features/customers/ui/customerStyle';
import { watchPhoneOwner } from '@features/customers/ui/phoneWarning';
import { ProductModal } from '@features/catalog/ui/ProductModal';
import { OrderMessageModal } from '@features/orders/ui/OrderMessageModal';
import { OrderModal } from '@features/orders/ui/OrderModal';
import { OrdersView } from '@features/orders/ui/OrdersView';
import { ApproveOrderDialog } from '@features/orders/ui/ApproveOrderDialog';
import { PricingView } from '@features/pricing/ui/PricingView';
import { SelectionModal } from '@features/selections/ui/SelectionModal';
import { SelectionsDrawer } from '@features/selections/ui/SelectionsDrawer';
import { UpdateBanner } from '@features/updates/ui/UpdateBanner';

/** Composição da interface: cria as telas de cada feature e conecta as interações entre elas. */
function bootstrap(): void {
  const renderAll = async () => {
    await Promise.all([catalog.render(), orders.render(), customers.render(), cashflow.render(), backup.refresh(), selectionsDrawer.render(), brand.render()]);
  };

  const productModal = new ProductModal(() => void renderAll());
  const bulkTags = new BulkTagPanel();
  const catalog = new CatalogView(productModal, bulkTags, {
    generatePdf: (request) => void selectionModal.open(request),
    openSelections: () => void selectionsDrawer.open()
  });
  const selectionModal = new SelectionModal({
    generated: () => catalog.exitSelection(),
    adjustingGone: () => catalog.cancelAdjusting(),
    adjust: (request) => {
      switchTab('catalogo');
      void catalog.enterSelectionMode(request);
    }
  });
  const customerModal = new CustomerModal(() => void renderAll());
  const orderModal = new OrderModal(() => void renderAll(), {
    editCustomer: (id) => customerModal.open(id),
    avatar: (name) => ({ initials: initials(name), className: avatarClass(name) }),
    watchPhoneOwner: (input, warning) => watchPhoneOwner(input, warning)
  });
  const orderMessage = new OrderMessageModal({
    editCustomer: (id) => customerModal.open(id),
    avatar: (name) => ({ initials: initials(name), className: avatarClass(name) })
  });
  const approveOrder = new ApproveOrderDialog();
  const orders = new OrdersView(orderModal, orderMessage, approveOrder);
  const selectionsDrawer = new SelectionsDrawer({
    reuse: (draft) => {
      catalog.cancelAdjusting();
      void selectionModal.open({
        productIds: draft.productIds,
        suggestedTitle: draft.title,
        adjustingId: null,
        orderBy: draft.orderBy,
        notice: draft.removedCount
          ? draft.removedCount === 1
            ? `1 item da ${draft.label} não existe mais no catálogo e saiu desta lista.`
            : `${draft.removedCount} itens da ${draft.label} não existem mais no catálogo e saíram desta lista.`
          : undefined
      });
    },
    removed: (selectionId) => catalog.cancelAdjusting(selectionId),
    openQuote: (draft) => {
      switchTab('pedidos');
      void orderModal.open(null, {
        customerId: draft.customerId ?? undefined,
        customerSearch: draft.customerSearch || undefined,
        status: 'Orçamento',
        dueToBeDefined: true,
        items: draft.items
      });
    }
  });
  const brand = new BrandName();
  const atelier = new AtelierProfileModal({
    saved: () => {
      void orderMessage.refresh();
      void brand.render();
    }
  });
  const customers = new CustomersView(customerModal, {
    newOrderFor: (customerId) => void orderModal.open(null, { customerId }),
    showOrdersOf: (customer) => {
      orders.showCustomer(customer); // filtro antes de abrir a aba, que renderiza a Fila
      switchTab('pedidos');
    }
  });
  const cashflow = new CashFlowView();
  const pricing = new PricingView(
    (draft) => {
      switchTab('catalogo');
      void productModal.open(null, draft);
    },
    // Calculadora → Orçamento: pedido novo em Orçamento, "A Definir", uma peça com o preço sugerido.
    (draft) => {
      switchTab('pedidos');
      void orderModal.open(null, {
        status: 'Orçamento',
        dueToBeDefined: true,
        items: [{ productId: null, description: 'Peça 3D sob encomenda', quantity: 1, unitPriceCents: draft.priceCents, hint: `Preço sugerido da Calculadora: ${formatBRL(draft.priceCents)} cada` }],
        notes: `Calculadora: ${draft.internalNotes}`
      });
    }
  );
  const backup = new BackupActions();
  const updateBanner = new UpdateBanner();
  const about = new AboutModal();
  const cashCategories = new CashCategoriesModal();
  const productCategories = new CatalogCategoriesModal();
  const productTags = new ProductTagsModal();

  initConfirmDialog();
  initTabs();
  initDropdownMenu('settings-menu', 'settings-menu-btn', 'settings-menu-panel');
  [productModal, catalog, bulkTags, selectionModal, selectionsDrawer, atelier, productCategories, productTags, customerModal, orderModal, orderMessage, approveOrder, orders, customers, cashflow, cashCategories, pricing, backup, updateBanner, about].forEach((part) => part.init());

  onTabActivated('catalogo', () => void catalog.render());
  onTabActivated('pedidos', () => void orders.render());
  onTabActivated('clientes', () => void customers.render());
  onTabActivated('caixa', () => void cashflow.render());
  onTabActivated('calculadora', () => void pricing.calculate());
  onDataChanged(renderAll);

  void renderAll();
  void pricing.calculate();
}

window.addEventListener('DOMContentLoaded', bootstrap);
