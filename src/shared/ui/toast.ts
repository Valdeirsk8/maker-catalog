import { byId } from './dom';

export type ToastType = 'success' | 'emerald' | 'amber' | 'rose';

const COLORS: Record<ToastType, string> = {
  success: 'bg-slate-900 text-white border-slate-700',
  emerald: 'bg-emerald-600 text-white border-emerald-500',
  amber: 'bg-amber-600 text-white border-amber-500',
  rose: 'bg-rose-600 text-white border-rose-500'
};

export function showToast(message: string, type: ToastType = 'success'): void {
  const container = byId('toast-container');
  const toast = document.createElement('div');
  toast.className = `pointer-events-auto flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold transition-all duration-300 transform translate-y-2 opacity-0 ${COLORS[type]}`;
  const span = document.createElement('span');
  span.textContent = message;
  toast.appendChild(span);
  container.appendChild(toast);

  requestAnimationFrame(() => toast.classList.remove('translate-y-2', 'opacity-0'));
  setTimeout(() => {
    toast.classList.add('translate-y-2', 'opacity-0');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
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
