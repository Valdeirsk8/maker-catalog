import { api } from '@shared/ui/api';
import { confirmAction } from '@shared/ui/confirmDialog';
import { byId, escapeHtml, hideModal, inputValue, setInputValue, showModal } from '@shared/ui/dom';
import { formatBRL, reaisToCents } from '@shared/ui/format';
import { notifyDataChanged } from '@shared/ui/events';
import { attempt, showToast } from '@shared/ui/toast';
import type { OrderMessageDTO, PixChoice } from '../application/OrdersService';
import { MESSAGE_STAGE_LABEL, MESSAGE_STAGES, type MessageStage, type PixKind } from '../domain/OrderMessages';
import { generateOrderImage } from './orderMessageImage';

const MODAL = 'modal-order-message';
/** "Copiar Pix" vira o botão principal no passo 2 (depois de abrir a conversa). */
const COPY_PIX_NORMAL = ['bg-white', 'text-emerald-700', 'border-emerald-300', 'hover:bg-emerald-50'];
const COPY_PIX_HIGHLIGHT = ['bg-emerald-600', 'text-white', 'border-emerald-600', 'hover:bg-emerald-700', 'ring-4', 'ring-emerald-200'];
/** Ao sair do "Outro valor" para um destes, quem aplica o valor é a própria ação (e ela desiste se ele não valer). */
const PIX_CUSTOM_HANDOFF =
  '#order-message-open, #order-message-copy-pix, #order-message-copy-text, #order-message-copy-image, #order-message-pix-options, [data-action="close-order-message"]';

function highlightCopyPix(on: boolean): void {
  const button = byId('order-message-copy-pix');
  button.classList.remove(...(on ? COPY_PIX_NORMAL : COPY_PIX_HIGHLIGHT));
  button.classList.add(...(on ? COPY_PIX_HIGHLIGHT : COPY_PIX_NORMAL));
}

export interface OrderMessageLinks {
  /** Abre o cadastro da cliente por cima da prévia; devolve a cliente salva ou null. */
  editCustomer(id: string): Promise<unknown>;
  /** Iniciais e cor do avatar. */
  avatar(name: string): { initials: string; className: string };
}

const TITLE: Partial<Record<MessageStage, string>> = { quote: 'Enviar orçamento', followUp: 'Retomar conversa', charge: 'Enviar cobrança' };

/**
 * Prévia antes de abrir o WhatsApp: destinatário, roteiro da etapa (editável só neste envio),
 * valor do Pix e a imagem. O app só abre a conversa; quem envia é sempre a dona.
 */
export class OrderMessageModal {
  private visible = false;
  private message: OrderMessageDTO | null = null;
  /** O texto foi mudado à mão: trocar a etapa ou o Pix pergunta antes de refazê-lo. */
  private edited = false;
  private request = 0;
  private imageRequest = 0;
  private imageUrl: string | null = null;
  /** Ações em fila: a troca de valor (blur do "Outro valor") termina antes de copiar ou abrir. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly links: OrderMessageLinks) {}

  init(): void {
    byId('order-message-stage').innerHTML = MESSAGE_STAGES.map((s) => `<option value="${s}">${MESSAGE_STAGE_LABEL[s]}</option>`).join('');
    document.querySelectorAll('[data-action="close-order-message"]').forEach((b) => b.addEventListener('click', () => this.close()));
    byId(MODAL).addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !this.visible || e.defaultPrevented) return;
      e.preventDefault();
      this.close();
    });
    byId('order-message-text').addEventListener('input', () => (this.edited = true));
    byId('order-message-stage').addEventListener('change', () => void this.run(() => this.changeStage()));
    byId('order-message-pix-options').addEventListener('click', (e) => {
      const chip = (e.target as HTMLElement).closest<HTMLElement>('[data-pix-kind]');
      if (chip) void this.run(() => this.choosePix(chip.dataset.pixKind as PixKind));
    });
    byId('order-message-pix-custom').addEventListener('blur', (e) => {
      const next = e.relatedTarget as HTMLElement | null;
      if (next?.closest(PIX_CUSTOM_HANDOFF)) return;
      void this.run(() => this.choosePix('custom'));
    });
    byId('order-message-pix-custom').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void this.run(() => this.choosePix('custom'));
      }
    });
    byId('order-message-image').addEventListener('change', () => {
      this.hideStatus();
      this.renderImageOptions();
    });
    byId('order-message-qr').addEventListener('change', () => {
      this.hideStatus();
      void this.renderImage();
    });
    byId('order-message-open').addEventListener('click', () => void this.run(() => this.whenSynced(() => this.openWhatsApp())));
    byId('order-message-copy-pix').addEventListener('click', () => void this.run(() => this.whenSynced(() => this.copyPix())));
    byId('order-message-copy-text').addEventListener('click', () => void this.run(() => this.whenSynced(() => this.copyText())));
    byId('order-message-copy-image').addEventListener('click', () => void this.run(() => this.whenSynced(() => this.copyImage())));
    byId('order-message-edit-customer').addEventListener('click', () => void this.editCustomer());
  }

  /** Abre na etapa pedida, ou na do status do pedido. */
  async open(orderId: string, stage?: MessageStage, pix?: PixChoice): Promise<void> {
    const request = ++this.request;
    const message = await attempt(() => api.orders.message({ orderId, stage, pix }));
    if (!message || request !== this.request) return;
    this.visible = true;
    showModal(MODAL);
    this.apply(message, { resetText: true, resetImage: true });
    // A mensagem é lida de cima: o cursor fica no começo.
    const text = byId<HTMLTextAreaElement>('order-message-text');
    text.focus();
    text.setSelectionRange(0, 0);
    text.scrollTop = 0;
  }

  /** Os Dados do ateliê mudaram (chave Pix cadastrada pelo atalho): refaz a prévia aberta. */
  async refresh(): Promise<void> {
    if (!this.visible || !this.message) return;
    await this.load({ stage: this.message.stage, pix: this.currentPix() }, { resetImage: false, resetText: !this.edited });
  }

  private close(): void {
    // Respostas ainda a caminho são de uma prévia que não existe mais.
    this.request++;
    this.imageRequest++;
    this.visible = false;
    this.message = null;
    hideModal(MODAL);
  }

  /**
   * A escolha de Pix em uso, para refazer a prévia. Sem chave cadastrada ainda vale a intenção
   * (ex.: o sinal pedido pelo "Cliente aprovou"): ao cadastrar a chave, continua o sinal.
   */
  private currentPix(): PixChoice | undefined {
    const m = this.message;
    if (!m || (!m.pix.offered && !m.pix.missingKey)) return undefined;
    return m.pix.kind === 'custom' ? { kind: 'custom', amountCents: m.pix.amountCents } : { kind: m.pix.kind };
  }

  /** Refaz o texto da etapa; se ele foi editado, pergunta antes de descartar a edição. */
  private async confirmRewrite(): Promise<boolean> {
    if (!this.edited) return true;
    return confirmAction({
      title: 'Refazer o texto?',
      message: 'Trocar a etapa ou o valor do Pix refaz o texto da mensagem, e o que você mudou nele se perde.',
      confirmText: 'Refazer o texto'
    });
  }

  /** Uma ação por vez, na ordem em que a Vanessa fez. */
  private run(action: () => Promise<unknown>): Promise<unknown> {
    const next = this.queue.then(action, action);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /**
   * "Outro valor" digitado e ainda não aplicado (ela clicou direto num botão): aplica antes.
   * Se o valor for inválido ou ela não quiser refazer o texto, a ação não acontece.
   */
  private async whenSynced(action: () => Promise<void>): Promise<void> {
    const m = this.message;
    const input = byId<HTMLInputElement>('order-message-pix-custom');
    if (m && m.pix.kind === 'custom' && reaisToCents(input.value) !== m.pix.amountCents && !(await this.choosePix('custom'))) return;
    await action();
  }

  private hideStatus(): void {
    byId('order-message-status').classList.add('hidden');
  }

  private async changeStage(): Promise<void> {
    const select = byId<HTMLSelectElement>('order-message-stage');
    if (!this.message) return;
    if (!(await this.confirmRewrite())) {
      select.value = this.message.stage;
      return;
    }
    await this.load({ stage: select.value as MessageStage }, { resetImage: true, resetText: true });
  }

  /** Troca o valor do Pix. Devolve false se nada mudou por erro ou desistência (o campo volta ao valor em uso). */
  private async choosePix(kind: PixKind): Promise<boolean> {
    const m = this.message;
    if (!m) return false;
    const customInput = byId<HTMLInputElement>('order-message-pix-custom');
    const restore = () => {
      customInput.value = this.message?.pix.kind === 'custom' ? (this.message.pix.amountCents / 100).toFixed(2) : '';
    };
    if (kind === 'custom' && m.pix.kind !== 'custom' && !customInput.value) {
      customInput.value = ((m.pix.amountCents || m.pix.remainingCents) / 100).toFixed(2);
    }
    const pix: PixChoice = kind === 'custom' ? { kind, amountCents: reaisToCents(customInput.value) } : { kind };
    if (kind === m.pix.kind && (kind !== 'custom' || pix.amountCents === m.pix.amountCents)) return true;
    if (!(await this.confirmRewrite())) {
      restore();
      return false;
    }
    const loaded = await this.load({ stage: m.stage, pix }, { resetImage: false, resetText: true });
    if (!loaded) restore();
    // O cursor só volta para o valor ao entrar em "Outro valor" ou com erro (não tira ela de onde clicou).
    if (kind === 'custom' && (m.pix.kind !== 'custom' || !loaded)) customInput.focus();
    return loaded;
  }

  private async load(change: { stage: MessageStage; pix?: PixChoice }, reset: { resetImage: boolean; resetText: boolean }): Promise<boolean> {
    if (!this.message) return false;
    const request = ++this.request;
    const orderId = this.message.orderId;
    const message = await attempt(() => api.orders.message({ orderId, ...change }));
    if (!message || request !== this.request || !this.visible) return false;
    this.apply(message, reset);
    return true;
  }

  private apply(message: OrderMessageDTO, { resetText, resetImage }: { resetText: boolean; resetImage: boolean }): void {
    this.message = message;
    // A imagem copiada antes pode não valer mais: o aviso do passo 1 sai.
    this.hideStatus();
    byId('order-message-title').textContent = TITLE[message.stage] ?? 'Avisar no WhatsApp';
    setInputValue('order-message-stage', message.stage);
    byId('order-message-text-hint').textContent = `(roteiro de “${message.stageLabel}”, pode editar só neste envio)`;
    if (resetText) {
      setInputValue('order-message-text', message.text);
      this.edited = false;
    }

    // Destinatário sempre visível antes de abrir a conversa.
    const { recipient } = message;
    const avatar = this.links.avatar(recipient.name);
    const avatarEl = byId('order-message-avatar');
    avatarEl.textContent = avatar.initials;
    avatarEl.className = `w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-sm font-bold ${avatar.className}`;
    byId('order-message-recipient-name').textContent = recipient.phone ? `${recipient.name} · ${recipient.phoneFormatted}` : recipient.name;
    const noPhone = !recipient.hasWhatsApp;
    byId('order-message-recipient').className = `flex items-center gap-3 p-3 rounded-xl border ${noPhone ? 'border-amber-300 bg-amber-50' : 'border-emerald-200 bg-emerald-50'}`;
    byId('order-message-no-phone').classList.toggle('hidden', !noPhone);
    byId('order-message-edit-customer').classList.toggle('hidden', !noPhone);
    const open = byId<HTMLButtonElement>('order-message-open');
    open.disabled = noPhone;
    open.title = noPhone ? 'A cliente está sem WhatsApp no cadastro: use "Editar cliente".' : '';

    this.renderPix();
    if (resetImage) {
      byId<HTMLInputElement>('order-message-image').checked = message.includeImage;
      byId<HTMLInputElement>('order-message-qr').checked = true;
    }
    this.renderImageOptions();
  }

  private renderPix(): void {
    const { pix } = this.message!;
    const chip = (kind: PixKind, label: string) => {
      const active = pix.kind === kind;
      const cls = active ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50';
      return `<button type="button" data-pix-kind="${kind}" aria-pressed="${active}" class="px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${cls}">${escapeHtml(label)}</button>`;
    };
    const chips = [];
    if (pix.depositCents > 0) chips.push(chip('deposit', `Sinal sugerido (${pix.depositPercent}%) · ${formatBRL(pix.depositCents)}`));
    chips.push(chip('remaining', `Restante · ${formatBRL(pix.remainingCents)}`), chip('custom', 'Outro valor'), chip('none', 'Sem Pix'));
    byId('order-message-pix-options').innerHTML = pix.offered ? chips.join('') : '';
    const customBox = byId('order-message-pix-custom-box');
    const custom = pix.offered && pix.kind === 'custom';
    customBox.classList.toggle('hidden', !custom);
    customBox.classList.toggle('flex', custom);
    if (!custom) setInputValue('order-message-pix-custom', '');
    else setInputValue('order-message-pix-custom', (pix.amountCents / 100).toFixed(2));
    const warning = byId('order-message-pix-warning');
    warning.textContent = pix.warning ?? '';
    warning.classList.toggle('hidden', !pix.warning);
    byId('order-message-pix-none').classList.toggle('hidden', pix.offered || pix.missingKey);
    byId('order-message-pix-missing').classList.toggle('hidden', !pix.missingKey);

    const copyPix = byId<HTMLButtonElement>('order-message-copy-pix');
    copyPix.classList.toggle('hidden', !pix.code);
    highlightCopyPix(false);
  }

  private renderImageOptions(): void {
    const m = this.message;
    if (!m) return;
    const withImage = byId<HTMLInputElement>('order-message-image').checked;
    const hasPix = m.pix.code !== '';
    const canOpen = m.recipient.hasWhatsApp;
    byId('order-message-qr-box').classList.toggle('hidden', !withImage || !hasPix);
    byId('order-message-preview-box').classList.toggle('hidden', !withImage);

    // A área de transferência guarda um item por vez: primeiro a imagem, depois o Pix.
    const howto = byId('order-message-howto');
    const steps = !canOpen
      ? '<b>Como enviar:</b> use os botões de copiar e cole na conversa, ou clique em <b>Editar cliente</b> para informar o WhatsApp dela.'
      : withImage && hasPix
        ? '<b>Como enviar:</b> 1) Abrir no WhatsApp e colar a imagem (Ctrl+V). 2) Copiar Pix e colar numa mensagem separada, para a cliente copiar com um toque.'
        : withImage
          ? '<b>Como enviar:</b> Abrir no WhatsApp e colar a imagem na conversa (Ctrl+V).'
          : hasPix
            ? '<b>Como enviar:</b> 1) Abrir no WhatsApp. 2) Copiar Pix e colar numa mensagem separada, para a cliente copiar com um toque.'
            : '';
    howto.innerHTML = steps;
    howto.classList.toggle('hidden', !steps);
    void this.renderImage();
  }

  private qrIncluded(): boolean {
    return byId<HTMLInputElement>('order-message-qr').checked;
  }

  private async renderImage(): Promise<void> {
    const m = this.message;
    this.imageUrl = null;
    // Invalida antes: uma imagem ainda sendo gerada não volta depois de desmarcar.
    const request = ++this.imageRequest;
    if (!m || !byId<HTMLInputElement>('order-message-image').checked) return;
    const url = await this.buildImage(m);
    if (request !== this.imageRequest) return;
    this.imageUrl = url;
    byId<HTMLImageElement>('order-message-preview').src = url;
  }

  private buildImage(m: OrderMessageDTO): Promise<string> {
    return generateOrderImage({ image: m.image, pixCents: m.pix.amountCents, pixCode: m.pix.code, includeQr: this.qrIncluded() });
  }

  private text(): string {
    return inputValue('order-message-text');
  }

  private status(html: string): void {
    const el = byId('order-message-status');
    el.innerHTML = html;
    el.classList.remove('hidden');
  }

  /** Copia a imagem (se marcada) e abre a conversa da cliente com o texto. A prévia continua aberta. */
  private async openWhatsApp(): Promise<void> {
    const m = this.message;
    if (!m || !m.recipient.hasWhatsApp) return;
    const withImage = byId<HTMLInputElement>('order-message-image').checked;
    const done = await attempt(async () => {
      if (withImage) await api.sharing.copyImage(this.imageUrl ?? (await this.buildImage(m)));
      await api.sharing.openWhatsApp(this.text(), m.recipient.phone);
      return true;
    });
    if (!done) return;
    // Entra na linha do tempo (o app só sabe que a conversa foi aberta) e a Fila se atualiza por trás.
    if (await attempt(async () => (await api.orders.messageOpened({ orderId: m.orderId, stage: m.stage, amountCents: m.pix.amountCents }), true))) {
      void notifyDataChanged();
    }
    const hasPix = m.pix.code !== '';
    const next = hasPix ? ' Depois, clique em <b>Copiar Pix</b> e cole numa mensagem separada.' : '';
    this.status(withImage ? `Imagem copiada: cole na conversa com Ctrl+V.${next}` : `Conversa aberta com a mensagem.${next}`);
    if (hasPix) highlightCopyPix(true);
  }

  /** Só o código, sem nenhum outro caractere. */
  private async copyPix(): Promise<void> {
    const code = this.message?.pix.code;
    if (!code) return;
    if (await attempt(async () => (await api.sharing.copyText(code), true))) {
      highlightCopyPix(false);
      showToast('Pix copiado: cole numa mensagem separada.', 'emerald');
    }
  }

  private async copyText(): Promise<void> {
    if (await attempt(async () => (await api.sharing.copyText(this.text()), true))) showToast('Texto copiado.', 'emerald');
  }

  private async copyImage(): Promise<void> {
    const m = this.message;
    if (!m) return;
    if (await attempt(async () => (await api.sharing.copyImage(this.imageUrl ?? (await this.buildImage(m))), true))) {
      showToast('Imagem copiada: cole com Ctrl+V.', 'emerald');
    }
  }

  /** Cliente sem WhatsApp: corrige o cadastro sem sair da prévia (o texto editado fica). */
  private async editCustomer(): Promise<void> {
    const m = this.message;
    if (!m) return;
    await this.links.editCustomer(m.recipient.customerId);
    if (!this.visible || this.message?.orderId !== m.orderId) return;
    await this.load({ stage: m.stage, pix: this.currentPix() }, { resetText: !this.edited, resetImage: false });
  }
}
