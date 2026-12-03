import { api } from '@shared/ui/api';
import { confirmAction } from '@shared/ui/confirmDialog';
import { byId, delegate, escapeHtml, inputValue, setInputValue } from '@shared/ui/dom';
import { notifyDataChanged } from '@shared/ui/events';
import { formatBRL, formatDateBR, reaisToCents, todayISO } from '@shared/ui/format';
import { attempt, showToast } from '@shared/ui/toast';
import type { CashFlowFilter } from '../application/CashFlowService';
import type { TransactionType } from '../domain/TransactionCategory';
import { renderCashCharts } from './cashCharts';

const selectedType = (): TransactionType =>
  (document.querySelector<HTMLInputElement>('input[name="tx-type"]:checked')?.value as TransactionType) ?? 'entrada';

/** Tela 3: Fluxo de Caixa & Reserva de Manutenção. */
export class CashFlowView {
  init(): void {
    setInputValue('tx-date', todayISO());
    document.querySelectorAll('input[name="tx-type"]').forEach((r) => r.addEventListener('change', () => void this.loadCategories()));
    void this.loadCategories();

    byId<HTMLFormElement>('tx-form').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.add();
    });
    byId('cash-filter-month').addEventListener('change', () => void this.render());
    byId('cash-filter-type').addEventListener('change', () => void this.render());
    byId('cash-filter-all').addEventListener('click', () => {
      setInputValue('cash-filter-month', '');
      void this.render();
    });
    delegate(byId('cash-history-tbody'), 'click', '[data-tx-delete]', (btn) => void this.remove(btn.dataset.txDelete!));
  }

  /** Preenche a lista de categorias do tipo marcado, mantendo a escolhida se ela ainda existir. */
  private async loadCategories(): Promise<void> {
    const categories = await attempt(() => api.cashflow.categories(selectedType()));
    if (!categories) return;
    const select = byId<HTMLSelectElement>('tx-category');
    const previous = select.value;
    select.innerHTML = categories
      .map((c) => `<option value="${escapeHtml(c.value)}">${escapeHtml(c.label)}</option>`)
      .join('');
    if (categories.some((c) => c.value === previous)) select.value = previous;
  }

  async render(): Promise<void> {
    void this.loadCategories(); // as categorias podem ter mudado no cadastro ou num backup
    const filter: CashFlowFilter = {
      month: inputValue('cash-filter-month'),
      type: inputValue('cash-filter-type') as CashFlowFilter['type']
    };
    const report = await attempt(() => api.cashflow.report(filter));
    if (!report) return;

    byId('cash-total-in').textContent = formatBRL(report.totalInCents);
    byId('cash-total-out').textContent = formatBRL(report.totalOutCents);
    const net = byId('cash-net-balance');
    net.textContent = formatBRL(report.netBalanceCents);
    net.className = `text-2xl font-extrabold mt-2 ${report.netBalanceCents >= 0 ? 'text-slate-900' : 'text-rose-600'}`;
    byId('cash-maintenance-reserve').textContent = formatBRL(report.maintenanceReserveCents);

    renderCashCharts(
      report.totalInCents / 100,
      report.totalOutCents / 100,
      report.expensesByCategory.map((e) => ({ category: e.category, amount: e.amountCents / 100 }))
    );

    const tbody = byId('cash-history-tbody');
    if (report.transactions.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-slate-400 text-xs">Nenhuma movimentação encontrada para este filtro.</td></tr>`;
      return;
    }
    tbody.innerHTML = report.transactions
      .map((t) => {
        const isIn = t.type === 'entrada';
        return `
        <tr class="hover:bg-slate-50/80 transition">
          <td class="py-3 px-4 text-xs font-medium text-slate-600 whitespace-nowrap">${formatDateBR(t.date)}</td>
          <td class="py-3 px-4 whitespace-nowrap">
            <span class="px-2 py-0.5 rounded-md text-[11px] font-bold ${isIn ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}">${isIn ? 'Entrada' : 'Saída'}</span>
          </td>
          <td class="py-3 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">${escapeHtml(t.category)}</td>
          <td class="py-3 px-4 text-xs text-slate-600">${escapeHtml(t.description)}</td>
          <td class="py-3 px-4 text-xs font-extrabold text-right whitespace-nowrap ${isIn ? 'text-emerald-600' : 'text-rose-600'}">${isIn ? '+' : '-'} ${formatBRL(t.amountCents)}</td>
          <td class="py-3 px-4 text-center">
            <button data-tx-delete="${escapeHtml(t.id)}" title="Excluir" class="p-1 text-slate-400 hover:text-rose-600 transition">
              <svg class="w-4 h-4 inline" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </td>
        </tr>`;
      })
      .join('');
  }

  private async add(): Promise<void> {
    const saved = await attempt(() =>
      api.cashflow.add({
        type: selectedType(),
        category: inputValue('tx-category'),
        description: inputValue('tx-desc'),
        amountCents: reaisToCents(inputValue('tx-amount')),
        date: inputValue('tx-date')
      })
    );
    if (!saved) return;
    setInputValue('tx-desc', '');
    setInputValue('tx-amount', '');
    showToast('Lançamento salvo no Fluxo de Caixa!', 'emerald');
    await notifyDataChanged();
  }

  private async remove(id: string): Promise<void> {
    const ok = await confirmAction({
      title: 'Excluir Lançamento',
      message: 'Deseja apagar esta movimentação financeira?',
      confirmText: 'Excluir',
      confirmClass: 'bg-rose-600 hover:bg-rose-700'
    });
    if (!ok) return;
    await attempt(() => api.cashflow.remove(id));
    showToast('Lançamento removido.', 'success');
    await notifyDataChanged();
  }
}
