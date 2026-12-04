export type TabName = 'catalogo' | 'pedidos' | 'clientes' | 'caixa' | 'calculadora';

const activators = new Map<TabName, () => void>();
const ACTIVE = ['bg-indigo-600', 'text-white', 'shadow-sm'];
const INACTIVE = ['text-slate-600', 'hover:bg-slate-100'];

/** Registra o que fazer quando a aba é aberta (normalmente: renderizar). */
export function onTabActivated(tab: TabName, activate: () => void): void {
  activators.set(tab, activate);
}

export function switchTab(tab: TabName): void {
  document.querySelectorAll('.tab-view').forEach((el) => el.classList.add('hidden'));
  document.getElementById(`view-${tab}`)?.classList.remove('hidden');

  document.querySelectorAll<HTMLElement>('.tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.remove(...(active ? INACTIVE : ACTIVE));
    btn.classList.add(...(active ? ACTIVE : INACTIVE));
  });

  activators.get(tab)?.();
}

export function initTabs(): void {
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab as TabName));
  });
}
