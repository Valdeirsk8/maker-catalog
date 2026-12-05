import { api } from '@shared/ui/api';
import { byId, hideModal, inputValue, setInputValue, showModal } from '@shared/ui/dom';
import { qrDataUrl } from '@shared/ui/qrCode';
import { attempt, showToast } from '@shared/ui/toast';
import type { PixInput } from '../application/AtelierService';

const MODAL = 'modal-atelier';
const CHECK_DELAY_MS = 200;

export interface AtelierProfileLinks {
  /** Os dados foram salvos (a prévia de uma mensagem aberta por baixo refaz o Pix). */
  saved(): void;
}

/** Configurações → Dados do ateliê: nome, WhatsApp, validade, Pix, sinal sugerido e assinatura. */
export class AtelierProfileModal {
  private visible = false;
  /**
   * O nome do recebedor do Pix acompanha o nome do ateliê enquanto não for digitado à parte
   * (vazio, ou igual ao que veio do nome do ateliê).
   */
  private pixNameFollowsBrand = false;
  private checkTimer: ReturnType<typeof setTimeout> | undefined;
  private checkRequest = 0;

  constructor(private readonly links: AtelierProfileLinks = { saved: () => undefined }) {}

  init(): void {
    document.querySelectorAll('[data-action="open-atelier"]').forEach((b) => b.addEventListener('click', () => void this.open()));
    document.querySelectorAll('[data-action="close-atelier"]').forEach((b) => b.addEventListener('click', () => this.close()));
    byId(MODAL).addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.visible || e.defaultPrevented) return;
      e.preventDefault(); // a prévia da mensagem, por baixo, continua aberta
      this.close();
    });
    byId('atelier-form').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.save();
    });
    for (const id of ['atelier-pix-type', 'atelier-pix-key', 'atelier-pix-name', 'atelier-pix-city']) {
      byId(id).addEventListener('input', () => this.scheduleCheck());
      byId(id).addEventListener('change', () => this.scheduleCheck());
    }
    byId('atelier-brand-name').addEventListener('input', () => this.brandNameChanged());
    byId('atelier-pix-name').addEventListener('input', () => {
      this.pixNameFollowsBrand = inputValue('atelier-pix-name').trim() === '';
    });
    byId('atelier-pix-test').addEventListener('click', () => void this.testPix());
    byId('atelier-pix-test-copy').addEventListener('click', () => void this.copyTestCode());
  }

  async open(): Promise<void> {
    const profile = await attempt(() => api.atelier.profile());
    if (!profile) return;
    setInputValue('atelier-brand-name', profile.brandName);
    setInputValue('atelier-whatsapp', profile.whatsappFormatted);
    setInputValue('atelier-validity', profile.quoteValidityDays);
    setInputValue('atelier-deposit', profile.depositPercent);
    setInputValue('atelier-signature', profile.signature);
    setInputValue('atelier-pix-type', profile.pixKeyType || 'random');
    setInputValue('atelier-pix-key', profile.pixKey);
    setInputValue('atelier-pix-name', profile.pixName);
    setInputValue('atelier-pix-city', profile.pixCity);
    this.pixNameFollowsBrand = profile.pixName === '' || profile.pixName === profile.brandPixName;
    if (profile.pixName === '' && profile.brandName) setInputValue('atelier-pix-name', profile.brandName);
    byId('atelier-pix-test-box').classList.add('hidden');
    this.visible = true;
    showModal(MODAL);
    await this.check();
    byId<HTMLInputElement>(profile.brandName ? 'atelier-whatsapp' : 'atelier-brand-name').focus();
  }

  /** Nome do ateliê digitado: o recebedor do Pix acompanha, se ainda não foi digitado à parte. */
  private brandNameChanged(): void {
    if (!this.pixNameFollowsBrand) return;
    setInputValue('atelier-pix-name', inputValue('atelier-brand-name'));
    this.scheduleCheck();
  }

  private close(): void {
    clearTimeout(this.checkTimer);
    this.visible = false;
    hideModal(MODAL);
  }

  private pixInput(): PixInput {
    return {
      pixKeyType: inputValue('atelier-pix-type') as PixInput['pixKeyType'],
      pixKey: inputValue('atelier-pix-key'),
      pixName: inputValue('atelier-pix-name'),
      pixCity: inputValue('atelier-pix-city')
    };
  }

  private scheduleCheck(): void {
    // O Pix de teste mostrado era dos dados de antes: some até testar de novo.
    byId('atelier-pix-test-box').classList.add('hidden');
    clearTimeout(this.checkTimer);
    this.checkTimer = setTimeout(() => void this.check(), CHECK_DELAY_MS);
  }

  /** Mostra como nome e cidade vão no Pix, o problema da chave e o aviso de CPF/Celular. */
  private async check(): Promise<void> {
    const request = ++this.checkRequest;
    const input = this.pixInput();
    const result = await attempt(() => api.atelier.checkPix(input));
    if (!result || request !== this.checkRequest) return;
    const preview = byId('atelier-pix-preview');
    preview.textContent = result.name || result.city ? `No Pix: ${result.name || '—'} · ${result.city || '—'}` : '';
    const error = byId('atelier-pix-error');
    error.textContent = result.error ?? '';
    error.classList.toggle('hidden', !result.error);
    const hasKey = input.pixKey.trim() !== '';
    // Avisa já ao escolher CPF ou Celular, antes de digitar a chave inteira.
    const warning = byId('atelier-pix-warning');
    warning.textContent = result.warning ?? '';
    warning.classList.toggle('hidden', !result.warning);
    byId<HTMLButtonElement>('atelier-pix-test').disabled = !hasKey || !!result.error;
    byId('atelier-pix-test').classList.toggle('opacity-50', !hasKey || !!result.error);
  }

  private async testPix(): Promise<void> {
    const test = await attempt(() => api.atelier.testPix(this.pixInput()));
    if (!test) return;
    byId<HTMLImageElement>('atelier-pix-test-qr').src = qrDataUrl(test.code);
    byId('atelier-pix-test-code').textContent = test.code;
    byId('atelier-pix-test-box').classList.remove('hidden');
  }

  private async copyTestCode(): Promise<void> {
    const code = byId('atelier-pix-test-code').textContent ?? '';
    const copied = code && (await attempt(async () => (await api.sharing.copyText(code), true)));
    if (copied) showToast('Código do Pix de teste copiado.', 'emerald');
  }

  private async save(): Promise<void> {
    const saved = await attempt(() =>
      api.atelier.saveProfile({
        brandName: inputValue('atelier-brand-name'),
        whatsappPhone: inputValue('atelier-whatsapp'),
        quoteValidityDays: Number(inputValue('atelier-validity')),
        depositPercent: Number(inputValue('atelier-deposit')),
        signature: inputValue('atelier-signature'),
        ...this.pixInput()
      })
    );
    if (!saved) return;
    this.close();
    showToast('Dados do ateliê salvos.', 'emerald');
    this.links.saved();
  }
}
