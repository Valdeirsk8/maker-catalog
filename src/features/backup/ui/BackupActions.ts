import { api } from '@shared/ui/api';
import { confirmAction } from '@shared/ui/confirmDialog';
import { byId } from '@shared/ui/dom';
import { notifyDataChanged } from '@shared/ui/events';
import { attempt, showToast } from '@shared/ui/toast';

/** Exportar/Importar Backup (menu de Configurações) e Limpar Exemplos (topo). */
export class BackupActions {
  init(): void {
    document.querySelector('[data-action="export-backup"]')?.addEventListener('click', () => void this.export());
    document.querySelector('[data-action="import-backup"]')?.addEventListener('click', () => void this.import());
    document.querySelector('[data-action="clear-demo"]')?.addEventListener('click', () => void this.clearDemo());
  }

  async refresh(): Promise<void> {
    const status = await attempt(() => api.backup.status());
    byId('btn-clear-demo').classList.toggle('hidden', !status?.isDemo);
  }

  private async export(): Promise<void> {
    const result = await attempt(() => api.backup.exportToFile());
    if (result?.path) showToast('Backup JSON salvo com sucesso!', 'emerald');
  }

  private async import(): Promise<void> {
    const ok = await confirmAction({
      title: 'Importar Backup',
      message: 'Os dados atuais (produtos, clientes, pedidos e lançamentos) serão substituídos pelos do arquivo escolhido. Deseja continuar?',
      confirmText: 'Escolher arquivo',
      confirmClass: 'bg-emerald-600 hover:bg-emerald-700'
    });
    if (!ok) return;
    const result = await attempt(() => api.backup.importFromFile());
    if (!result?.imported) return;
    showToast('Backup restaurado com sucesso!', 'emerald');
    await notifyDataChanged();
  }

  private async clearDemo(): Promise<void> {
    const ok = await confirmAction({
      title: 'Limpar Dados de Exemplo',
      message: 'Isso vai apagar os produtos, clientes, pedidos e lançamentos de exemplo para você começar seu cadastro do zero. Deseja continuar?',
      confirmText: 'Limpar Tudo',
      confirmClass: 'bg-amber-600 hover:bg-amber-700'
    });
    if (!ok) return;
    await attempt(() => api.backup.clearDemoData());
    showToast('Exemplos removidos! Pronto para seus dados reais.', 'emerald');
    await notifyDataChanged();
  }
}
