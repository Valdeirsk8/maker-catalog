import { byId, hideModal, showModal } from './dom';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  confirmClass?: string;
}

let pending: ((confirmed: boolean) => void) | null = null;

function close(confirmed: boolean): void {
  hideModal('modal-confirm');
  const resolve = pending;
  pending = null;
  resolve?.(confirmed);
}

export function initConfirmDialog(): void {
  byId('confirm-ok-btn').addEventListener('click', () => close(true));
  byId('confirm-cancel-btn').addEventListener('click', () => close(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pending) {
      e.preventDefault(); // os modais por baixo não devem fechar junto
      close(false);
    }
  });
}

/** Modal de confirmação customizado (substitui confirm/alert). */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  if (pending) close(false);
  byId('confirm-title').textContent = options.title;
  byId('confirm-message').textContent = options.message;
  const ok = byId('confirm-ok-btn');
  ok.textContent = options.confirmText ?? 'Confirmar';
  ok.className = `px-4 py-2 rounded-xl text-white text-xs font-semibold transition ${options.confirmClass ?? 'bg-indigo-600 hover:bg-indigo-700'}`;
  showModal('modal-confirm');
  return new Promise((resolve) => (pending = resolve));
}
