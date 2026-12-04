import { byId, hideModal, inputValue, setInputValue, showModal } from '@shared/ui/dom';

const MODAL = 'modal-approve-order';

/**
 * "Cliente aprovou" num pedido ainda sem prazo: pergunta a data combinada.
 * Devolve a data (AAAA-MM-DD), `''` para deixar "A Definir", ou `null` se ela desistir.
 */
export class ApproveOrderDialog {
  private pending: ((answer: string | null) => void) | null = null;

  init(): void {
    byId('approve-order-date').addEventListener('input', () => this.refresh());
    byId('approve-order-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (inputValue('approve-order-date')) this.finish(inputValue('approve-order-date'));
    });
    byId('approve-order-tbd').addEventListener('click', () => this.finish(''));
    document.querySelectorAll('[data-action="close-approve-order"]').forEach((b) => b.addEventListener('click', () => this.finish(null)));
    byId(MODAL).addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.finish(null);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.pending || e.defaultPrevented) return;
      e.preventDefault();
      this.finish(null);
    });
  }

  ask(firstName: string): Promise<string | null> {
    if (this.pending) this.finish(null);
    byId('approve-order-question').textContent = `Qual o prazo de entrega combinado com ${firstName}?`;
    setInputValue('approve-order-date', '');
    this.refresh();
    showModal(MODAL);
    byId<HTMLInputElement>('approve-order-date').focus();
    return new Promise((resolve) => (this.pending = resolve));
  }

  private refresh(): void {
    const button = byId<HTMLButtonElement>('approve-order-ok');
    button.disabled = !inputValue('approve-order-date');
    button.classList.toggle('opacity-50', button.disabled);
  }

  private finish(answer: string | null): void {
    hideModal(MODAL);
    const resolve = this.pending;
    this.pending = null;
    resolve?.(answer);
  }
}
