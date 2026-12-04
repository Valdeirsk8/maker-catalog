import { api } from '@shared/ui/api';
import { byId, hideModal, inputValue, setInputValue, showModal } from '@shared/ui/dom';
import { attempt, showToast } from '@shared/ui/toast';

const MODAL = 'modal-atelier';

/** Configurações → Dados do ateliê: WhatsApp que recebe as respostas e validade das seleções. */
export class AtelierProfileModal {
  private visible = false;

  init(): void {
    document.querySelectorAll('[data-action="open-atelier"]').forEach((b) => b.addEventListener('click', () => void this.open()));
    document.querySelectorAll('[data-action="close-atelier"]').forEach((b) => b.addEventListener('click', () => this.close()));
    byId(MODAL).addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.visible || e.defaultPrevented) return;
      e.preventDefault();
      this.close();
    });
    byId('atelier-form').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.save();
    });
  }

  async open(): Promise<void> {
    const profile = await attempt(() => api.atelier.profile());
    if (!profile) return;
    setInputValue('atelier-whatsapp', profile.whatsappFormatted);
    setInputValue('atelier-validity', profile.quoteValidityDays);
    this.visible = true;
    showModal(MODAL);
    byId<HTMLInputElement>('atelier-whatsapp').focus();
  }

  private close(): void {
    this.visible = false;
    hideModal(MODAL);
  }

  private async save(): Promise<void> {
    const saved = await attempt(() =>
      api.atelier.saveProfile({ whatsappPhone: inputValue('atelier-whatsapp'), quoteValidityDays: Number(inputValue('atelier-validity')) })
    );
    if (!saved) return;
    this.close();
    showToast('Dados do ateliê salvos.', 'emerald');
  }
}
