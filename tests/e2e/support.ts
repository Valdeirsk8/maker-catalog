import { join } from 'node:path';
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';

export const PROJECT = join(__dirname, '..', '..');

/** Valores em reais com espaço comum no lugar do espaço inseparável do Intl. */
export const brl = (text: string | null) => (text ?? '').replace(/ /g, ' ');

/** Abre o app com os dados numa pasta própria, na tela do notebook da Vanessa (1366×768). */
export async function launch(dataDir: string, env: Record<string, string> = {}): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    args: [PROJECT],
    cwd: PROJECT,
    env: { ...process.env, MAKER_CATALOG_DATA_DIR: dataDir, MAKER_CATALOG_NO_MAXIMIZE: '1', ...env }
  });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1366, 707));
  await page.waitForSelector('#catalog-grid > *');
  return { app, page };
}

/** Os backups, o Modo Vitrine e os cadastros ficam no menu de Configurações. */
export async function fromSettings(page: Page, action: string): Promise<void> {
  await page.click('#settings-menu-btn');
  await page.click(`#settings-menu-panel [data-action="${action}"]`);
}
