import { api } from '@shared/ui/api';
import { byId } from '@shared/ui/dom';

export const APP_NAME = 'Maker Catalog';
const APP_TAGLINE = 'Gestão, Pedidos & Catálogo Inteligente';
const VITRINE_WITHOUT_NAME = 'Nosso catálogo';

/**
 * O nome do ateliê no cabeçalho do app e no banner do modo Vitrine. Sem nome, o cabeçalho
 * mostra "Maker Catalog" e a vitrine, "Nosso catálogo". Atualiza ao salvar os Dados do ateliê
 * e depois de importar um backup.
 */
export class BrandName {
  async render(): Promise<void> {
    let brandName = '';
    try {
      brandName = (await api.atelier.profile()).brandName;
    } catch {
      // Sem os Dados do ateliê, fica o nome do app (nada a avisar: a tela continua funcionando).
    }
    byId('app-brand-title').textContent = brandName || APP_NAME;
    byId('app-brand-subtitle').textContent = brandName ? `${APP_NAME} · ${APP_TAGLINE}` : APP_TAGLINE;
    byId('vitrine-brand').textContent = brandName || VITRINE_WITHOUT_NAME;
  }
}
