import { api } from '@shared/ui/api';
import { byId, hideModal, inputValue, setInputValue, showModal } from '@shared/ui/dom';
import { attempt, showToast } from '@shared/ui/toast';
import type { CustomerDTO } from '../application/CustomersService';
import { watchPhoneOwner } from './phoneWarning';

const MODAL = 'modal-customer';

/**
 * Cadastro/edição de cliente. Abre também por cima do pedido ("Editar" no
 * resumo da cliente): Esc fecha só este cadastro. `open` devolve a cliente
 * salva, ou null se a usuária cancelar.
 */
export class CustomerModal {
  private visible = false;
  private resolve: ((customer: CustomerDTO | null) => void) | null = null;
  private resetWarning: () => void = () => undefined;
  /** Quem tinha o foco antes (ex.: "Editar" no pedido): recebe o foco de volta ao fechar. */
  private returnFocus: HTMLElement | null = null;

  constructor(private readonly onSaved: () => void) {}

  init(): void {
    document.querySelectorAll('[data-action="close-customer-modal"]').forEach((b) => b.addEventListener('click', () => this.close(null)));
    byId(MODAL).addEventListener('click', (event) => {
      if (event.target === event.currentTarget) this.close(null);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !this.visible || event.defaultPrevented) return;
      event.preventDefault(); // o pedido, por baixo, continua aberto
      this.close(null);
    });
    byId<HTMLFormElement>('customer-form').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.save();
    });
    this.resetWarning = watchPhoneOwner(byId<HTMLInputElement>('customer-phone'), byId('customer-phone-warning'), () => inputValue('customer-id') || null);
  }

  async open(id: string | null = null): Promise<CustomerDTO | null> {
    this.close(null);
    this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setInputValue('customer-id', '');
    setInputValue('customer-name', '');
    setInputValue('customer-phone', '');
    setInputValue('customer-address', '');
    this.resetWarning();
    byId('modal-customer-title').textContent = 'Nova Cliente';

    if (id) {
      const customer = await attempt(() => api.customers.get(id));
      if (customer === undefined) return null; // o erro já apareceu
      if (customer === null) {
        showToast('Cliente não encontrada. Ela pode ter sido excluída.', 'rose');
        return null;
      }
      byId('modal-customer-title').textContent = 'Editar Cliente';
      setInputValue('customer-id', customer.id);
      setInputValue('customer-name', customer.name);
      setInputValue('customer-phone', customer.phoneFormatted);
      setInputValue('customer-address', customer.address);
    }

    showModal(MODAL);
    this.visible = true;
    byId<HTMLInputElement>('customer-name').focus();
    return new Promise((resolve) => (this.resolve = resolve));
  }

  private close(result: CustomerDTO | null): void {
    if (!this.visible) return;
    hideModal(MODAL);
    this.visible = false;
    this.resetWarning();
    if (this.returnFocus?.isConnected) this.returnFocus.focus();
    this.returnFocus = null;
    const resolve = this.resolve;
    this.resolve = null;
    resolve?.(result);
  }

  private async save(): Promise<void> {
    const id = inputValue('customer-id');
    const saved = await attempt(() =>
      api.customers.save({
        id: id || null,
        name: inputValue('customer-name'),
        phone: inputValue('customer-phone'),
        address: inputValue('customer-address')
      })
    );
    if (!saved) return;
    showToast(id ? 'Cliente atualizada!' : 'Cliente cadastrada!', 'emerald');
    this.close(saved);
    this.onSaved();
  }
}
