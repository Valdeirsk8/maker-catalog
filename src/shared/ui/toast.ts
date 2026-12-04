import { byId } from './dom';

export type ToastType = 'success' | 'emerald' | 'amber' | 'rose';

const COLORS: Record<ToastType, string> = {
  success: 'bg-slate-900 text-white border-slate-700',
  emerald: 'bg-emerald-600 text-white border-emerald-500',
  amber: 'bg-amber-600 text-white border-amber-500',
  rose: 'bg-rose-600 text-white border-rose-500'
};

const FADE_MS = 300;

function appendToast(className: string): HTMLDivElement {
  const toast = document.createElement('div');
  toast.className = `pointer-events-auto flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold transition-all duration-300 transform translate-y-2 opacity-0 ${className}`;
  byId('toast-container').appendChild(toast);
  requestAnimationFrame(() => toast.classList.remove('translate-y-2', 'opacity-0'));
  return toast;
}

function fadeOut(toast: HTMLElement): void {
  toast.classList.add('translate-y-2', 'opacity-0');
  setTimeout(() => toast.remove(), FADE_MS);
}

export function showToast(message: string, type: ToastType = 'success'): void {
  const toast = appendToast(COLORS[type]);
  const span = document.createElement('span');
  span.textContent = message;
  toast.appendChild(span);
  setTimeout(() => fadeOut(toast), 3000);
}

export interface ActionToast {
  message: string;
  actionLabel: string;
  onAction(): void;
  /** Some sozinho depois deste tempo (padrão: 8 s). */
  durationMs?: number;
  /** Um aviso novo com a mesma chave substitui o anterior (ex.: vários status mudados em sequência). */
  key?: string;
}

/** Aviso com um botão de ação; não bloqueia nada e some sozinho. Devolve a função que o fecha. */
export function showActionToast({ message, actionLabel, onAction, durationMs = 8000, key }: ActionToast): () => void {
  // O aviso anterior sai na hora: só o mais recente vale (o status mudou de novo).
  if (key) document.querySelectorAll<HTMLElement>(`[data-toast-key="${CSS.escape(key)}"]`).forEach((old) => old.remove());
  const toast = appendToast(`${COLORS.success} max-w-md`);
  toast.setAttribute('role', 'status');
  if (key) toast.dataset.toastKey = key;
  const span = document.createElement('span');
  span.textContent = message;
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.toastAction = '';
  button.className = 'shrink-0 px-3 py-1.5 rounded-lg bg-emerald-500 text-white font-bold hover:bg-emerald-400 transition';
  button.textContent = actionLabel;
  const close = () => {
    clearTimeout(timer);
    fadeOut(toast);
  };
  button.addEventListener(
    'click',
    () => {
      close();
      onAction();
    },
    { once: true }
  );
  toast.append(span, button);
  const timer = setTimeout(close, durationMs);
  return close;
}

/** Executa uma ação e mostra o erro (mensagem de regra de negócio) num toast vermelho. */
export async function attempt<T>(action: () => Promise<T>): Promise<T | undefined> {
  try {
    return await action();
  } catch (error) {
    showToast(error instanceof Error ? error.message : String(error), 'rose');
    return undefined;
  }
}
