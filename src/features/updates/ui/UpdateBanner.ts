import { api } from '@shared/ui/api';
import { escapeHtml } from '@shared/ui/dom';
import { showToast } from '@shared/ui/toast';
import type { UpdateStatus } from '../domain/UpdateStatus';

/**
 * Aviso discreto de "nova versão pronta". Só aparece quando o download terminou;
 * a verificação e o download acontecem em segundo plano, sem nada na tela.
 * Fica fora do Modo Vitrine para não sair nos prints.
 */
export class UpdateBanner {
  private element: HTMLElement | null = null;
  private dismissedVersion: string | null = null;

  init(): void {
    api.updates.onStatusChanged((status) => this.render(status));
    void api.updates
      .status()
      .then((status) => this.render(status))
      .catch(() => undefined);
  }

  private render(status: UpdateStatus): void {
    if (status.state !== 'ready' || status.version === this.dismissedVersion) {
      this.remove();
      return;
    }
    if (this.element?.dataset['version'] === status.version) return;
    this.remove();
    this.element = this.build(status.version);
    document.body.appendChild(this.element);
  }

  private build(version: string): HTMLElement {
    const banner = document.createElement('div');
    banner.id = 'update-banner';
    banner.dataset['version'] = version;
    banner.setAttribute('role', 'status');
    banner.className =
      'no-vitrine fixed bottom-4 left-4 z-50 w-80 flex gap-3 p-4 bg-white border border-indigo-100 rounded-2xl shadow-lg shadow-indigo-100';
    banner.innerHTML = `
      <div class="w-9 h-9 shrink-0 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
        <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
        </svg>
      </div>
      <div class="flex-1 min-w-0">
        <p class="text-sm font-bold text-slate-800">Nova versão pronta <span class="text-indigo-600">v${escapeHtml(version)}</span></p>
        <p class="mt-0.5 text-xs leading-relaxed text-slate-500">Ao atualizar, o app fecha e abre de novo sozinho em cerca de 1 minuto. Se preferir, ela é instalada quando você fechar o app.</p>
        <div class="flex gap-2 mt-3">
          <button type="button" data-update-action="install" class="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 shadow-sm shadow-indigo-200 transition disabled:opacity-60">Atualizar agora</button>
          <button type="button" data-update-action="later" class="px-3 py-2 rounded-xl text-slate-500 text-xs font-semibold hover:bg-slate-100 hover:text-slate-700 transition disabled:opacity-60">Depois</button>
        </div>
      </div>`;

    banner.querySelector('[data-update-action="later"]')!.addEventListener('click', () => {
      this.dismissedVersion = version;
      this.remove();
    });
    const install = banner.querySelector<HTMLButtonElement>('[data-update-action="install"]')!;
    install.addEventListener('click', async () => {
      banner.querySelectorAll('button').forEach((button) => (button.disabled = true));
      install.textContent = 'Atualizando…';
      try {
        await api.updates.installNow(); // o app fecha, instala e abre de novo
      } catch (error) {
        showToast(error instanceof Error ? error.message : String(error), 'rose');
        banner.querySelectorAll('button').forEach((button) => (button.disabled = false));
        install.textContent = 'Atualizar agora';
      }
    });
    return banner;
  }

  private remove(): void {
    this.element?.remove();
    this.element = null;
  }
}
