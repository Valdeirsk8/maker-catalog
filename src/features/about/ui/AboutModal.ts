import { api } from '@shared/ui/api';
import { byId, hideModal, showModal } from '@shared/ui/dom';
import { attempt } from '@shared/ui/toast';
import type { UpdateStatus } from '@features/updates/domain/UpdateStatus';

const DOT: Record<UpdateStatus['state'], string> = {
  disabled: 'bg-slate-300',
  idle: 'bg-slate-300',
  checking: 'bg-indigo-400 animate-pulse',
  'up-to-date': 'bg-emerald-500',
  downloading: 'bg-indigo-500 animate-pulse',
  ready: 'bg-amber-500',
  error: 'bg-slate-400'
};

/** Frase da situação da atualização, para quem usa o app (sem termos técnicos). */
export function describeUpdateStatus(status: UpdateStatus): string {
  switch (status.state) {
    case 'disabled':
      return 'Atualização automática desligada nesta cópia (versão de desenvolvimento).';
    case 'idle':
      return 'O app procura versões novas sozinho enquanto está aberto.';
    case 'checking':
      return 'Procurando uma versão nova…';
    case 'up-to-date':
      return 'Você está usando a versão mais recente.';
    case 'downloading':
      return `Baixando a versão ${status.version} em segundo plano (${status.percent}%)…`;
    case 'ready':
      return `A versão ${status.version} já foi baixada e será instalada quando você fechar o app.`;
    case 'error':
      return 'Não foi possível procurar atualizações agora (sem internet?). O app tenta de novo mais tarde.';
  }
}

/** Tela "Sobre": nome, versão instalada e situação da atualização automática. */
export class AboutModal {
  private visible = false;

  init(): void {
    document.querySelectorAll('[data-action="open-about"]').forEach((b) => b.addEventListener('click', () => void this.open()));
    byId('about-close-btn').addEventListener('click', () => this.close());
    byId('modal-about').addEventListener('click', (event) => {
      if (event.target === event.currentTarget) this.close();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.visible) this.close();
    });
    api.updates.onStatusChanged((status) => {
      if (this.visible) this.renderStatus(status);
    });
  }

  async open(): Promise<void> {
    const info = await attempt(() => api.about.info());
    if (!info) return;
    byId('about-title').textContent = info.name;
    byId('about-version').textContent = `Versão ${info.version}`;
    byId('about-runtime').textContent = `Electron ${info.electron} · Chromium ${info.chrome.split('.')[0]} · Node ${info.node}`;
    this.renderStatus(await api.updates.status().catch((): UpdateStatus => ({ state: 'idle' })));
    showModal('modal-about');
    this.visible = true;
    byId('about-close-btn').focus();
  }

  close(): void {
    if (!this.visible) return;
    hideModal('modal-about');
    this.visible = false;
  }

  private renderStatus(status: UpdateStatus): void {
    byId('about-update-status').textContent = describeUpdateStatus(status);
    byId('about-update-dot').className = `mt-1.5 w-2 h-2 shrink-0 rounded-full ${DOT[status.state]}`;
  }
}
