import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { initialSchema } from '../../src/shared/infrastructure/sqlite/migrations/0001_initial_schema';

const PROJECT = join(__dirname, '..', '..');
const brl = (text: string | null) => (text ?? '').replace(/\u00a0/g, ' ');

async function launch(dataDir: string): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    args: [PROJECT],
    cwd: PROJECT,
    env: { ...process.env, NESSADAIA_DATA_DIR: dataDir, NESSADAIA_NO_MAXIMIZE: '1' }
  });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1366, 707));
  await page.waitForSelector('#catalog-grid > *');
  return { app, page };
}

/** Substitui shell.openExternal para capturar os links do WhatsApp sem abrir o navegador. */
async function captureExternalLinks(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { openedUrls: string[] };
    g.openedUrls = [];
    shell.openExternal = async (url: string) => void g.openedUrls.push(url);
  });
}
/** Os backups e o Modo Vitrine ficam no menu de Configurações. */
async function fromSettings(page: Page, action: string): Promise<void> {
  await page.click('#settings-menu-btn');
  await page.click(`#settings-menu-panel [data-action="${action}"]`);
}

const openedUrls = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as unknown as { openedUrls: string[] }).openedUrls);

let dataDir: string;
let app: ElectronApplication;
let page: Page;

test.beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'nessadaia-e2e-'));
  ({ app, page } = await launch(dataDir));
});

test.afterEach(async () => {
  await app?.close();
  rmSync(dataDir, { recursive: true, force: true });
});

test('primeira execução mostra os exemplos e o botão Limpar Exemplos', async () => {
  await expect(page).toHaveTitle(/nessadaia Maker 3D/);
  await expect(page.locator('#catalog-grid [data-product-id]')).toHaveCount(4);
  await expect(page.locator('#badge-pedidos-abertos')).toHaveText('3');
  await expect(page.locator('#btn-clear-demo')).toBeVisible();

  await page.click('[data-action="clear-demo"]');
  await page.click('#confirm-ok-btn');
  await expect(page.locator('#catalog-grid')).toContainText('Nenhum produto encontrado');
  await expect(page.locator('#badge-pedidos-abertos')).toHaveText('0');
  await expect(page.locator('#btn-clear-demo')).toBeHidden();
});

test('cadastra, busca, edita e exclui produto; dados persistem após reiniciar', async () => {
  await page.click('[data-action="new-product"]');
  await page.fill('#prod-name', 'Vaso Geométrico Low Poly');
  await page.selectOption('#prod-category', 'Decoração');
  await page.fill('#prod-price', '29.9');
  await page.fill('#prod-desc', 'Vaso <b>decorativo</b> para suculentas');
  await page.fill('#prod-internal', '2h | 60g PLA');
  await page.click('#product-form button[type="submit"]');

  const first = page.locator('#catalog-grid [data-product-id]').first();
  await expect(first).toContainText('Vaso Geométrico Low Poly');
  expect(brl(await first.textContent())).toContain('R$ 29,90');
  // texto digitado é exibido como texto, nunca como HTML
  await expect(first).toContainText('Vaso <b>decorativo</b> para suculentas');

  await page.fill('#catalog-search', 'suculentas');
  await expect(page.locator('#catalog-grid [data-product-id]')).toHaveCount(1);
  await page.fill('#catalog-search', '');
  await page.click('.cat-filter-btn[data-cat="Kits"]');
  await expect(page.locator('#catalog-grid [data-product-id]')).toHaveCount(1);
  await page.click('.cat-filter-btn[data-cat="Todas"]');

  // persiste no SQLite
  await app.close();
  ({ app, page } = await launch(dataDir));
  await expect(page.locator('#catalog-grid [data-product-id]').first()).toContainText('Vaso Geométrico Low Poly');

  await page.locator('#catalog-grid [data-product-id]').first().locator('[data-product-action="edit"]').click();
  await expect(page.locator('#modal-product-title')).toHaveText('Editar Produto / Kit');
  await page.fill('#prod-price', '34');
  await page.click('#product-form button[type="submit"]');
  expect(brl(await page.locator('#catalog-grid [data-product-id]').first().textContent())).toContain('R$ 34,00');

  await page.locator('#catalog-grid [data-product-id]').first().locator('[data-product-action="delete"]').click();
  await page.click('#confirm-ok-btn');
  await expect(page.locator('#catalog-grid [data-product-id]')).toHaveCount(4);
});

test('valida campos obrigatórios com mensagem amigável', async () => {
  await page.click('[data-action="new-product"]');
  await page.fill('#prod-name', '   ');
  await page.fill('#prod-price', '10');
  await page.click('#product-form button[type="submit"]');
  await expect(page.locator('#toast-container')).toContainText('Informe o nome do produto ou kit.');
  await expect(page.locator('#modal-product')).toBeVisible();
});

test('pedido puxado do catálogo, quitação e lançamento automático no caixa', async () => {
  await page.click('[data-tab="pedidos"]');
  await expect(page.locator('#stat-orders-open')).toHaveText('3');
  expect(brl(await page.locator('#stat-orders-receivable').textContent())).toBe('R$ 138,00');

  await page.click('[data-action="new-order"]');
  await page.fill('#order-client', 'Mariana Silva');
  await page.fill('#order-qty', '3');
  await page.selectOption('#order-catalog-quickfill', 'prod_1');
  await expect(page.locator('#order-item')).toHaveValue('Chaveiro Nome Personalizado 3D');
  await expect(page.locator('#order-total')).toHaveValue('36.00');
  await page.click('#order-form button[type="submit"]');

  await expect(page.locator('#stat-orders-open')).toHaveText('4');
  await expect(page.locator('#badge-pedidos-abertos')).toHaveText('4');
  expect(brl(await page.locator('#stat-orders-receivable').textContent())).toBe('R$ 174,00');

  const card = page.locator('[data-order-id]', { hasText: 'Mariana Silva' });
  await card.locator('[data-order-status]').selectOption('Imprimindo');
  await expect(page.locator('#toast-container')).toContainText('Status atualizado para "Imprimindo"!');

  await page.locator('[data-order-id]', { hasText: 'Mariana Silva' }).locator('[data-order-action="paid"]').click();
  await expect(page.locator('#confirm-message')).toContainText('R$');
  await page.click('#confirm-ok-btn');
  await expect(page.locator('[data-order-id]', { hasText: 'Mariana Silva' })).toContainText('Pagamento Quitado');

  await page.click('[data-tab="caixa"]');
  await expect(page.locator('#cash-history-tbody')).toContainText('Pedido: Mariana Silva (3x Chaveiro Nome Personalizado 3D)');
  expect(brl(await page.locator('#cash-total-in').textContent())).toBe('R$ 106,00');
  expect(brl(await page.locator('#cash-maintenance-reserve').textContent())).toBe('R$ 10,60');
});

test('cobrança abre o WhatsApp da cliente com o resumo do pedido', async () => {
  await captureExternalLinks(app);
  await page.click('[data-tab="pedidos"]');
  await page.locator('[data-order-id]', { hasText: 'Camila Andrade' }).locator('[data-order-action="notify"]').click();
  await expect.poll(() => openedUrls(app)).toHaveLength(1);
  const [url] = await openedUrls(app);
  expect(url).toContain('https://api.whatsapp.com/send?phone=5511988887777');
  expect(decodeURIComponent(url!.split('text=')[1]!).replace(/\u00a0/g, ' ')).toContain('*Valor pendente:* R$ 38,00 (Sinal 50% Pago)');
});

test('fluxo de caixa: lançamento manual, filtros e exclusão', async () => {
  await page.click('[data-tab="caixa"]');
  expect(brl(await page.locator('#cash-net-balance').textContent())).toBe('-R$ 63,40');

  await page.click('label:has(input[value="saida"])');
  await expect(page.locator('#tx-category option')).toHaveCount(4);
  await page.selectOption('#tx-category', 'Peças & Manutenção');
  await page.fill('#tx-desc', 'Placa PEI texturizada');
  await page.fill('#tx-amount', '89.90');
  await page.click('#tx-form button[type="submit"]');
  expect(brl(await page.locator('#cash-total-out').textContent())).toBe('R$ 223,30');

  await page.selectOption('#cash-filter-type', 'entrada');
  await expect(page.locator('#cash-history-tbody tr')).toHaveCount(2);
  await page.selectOption('#cash-filter-type', 'Todos');
  await page.fill('#cash-filter-month', '2000-01');
  await expect(page.locator('#cash-history-tbody')).toContainText('Nenhuma movimentação');
  await page.click('#cash-filter-all');
  await expect(page.locator('#cash-history-tbody tr')).toHaveCount(5);

  await page.locator('#cash-history-tbody tr', { hasText: 'Placa PEI' }).locator('[data-tx-delete]').click();
  await page.click('#confirm-ok-btn');
  await expect(page.locator('#cash-history-tbody tr')).toHaveCount(4);
});

test('calculadora reproduz o exemplo do manual e envia o preço ao catálogo', async () => {
  await page.click('[data-tab="calculadora"]');
  expect(brl(await page.locator('#res-suggested-price').textContent())).toBe('R$ 22,02');
  expect(brl(await page.locator('#res-total-cost').textContent())).toBe('R$ 10,01');

  await page.fill('#calc-margin-pct', '100');
  await expect(page.locator('#res-suggested-price')).toHaveText(/20,02/);

  await page.click('#calc-send-to-catalog');
  await expect(page.locator('#modal-product')).toBeVisible();
  await expect(page.locator('#prod-price')).toHaveValue('20.02');
  await expect(page.locator('#prod-internal')).toHaveValue('1.5h | 35g PLA');
  await expect(page.locator('#view-catalogo')).toBeVisible();
});

test('compartilhamento: copia o card como imagem e abre o WhatsApp com o texto', async () => {
  await captureExternalLinks(app);
  await app.evaluate(({ clipboard }) => clipboard.clear());
  await page.locator('#catalog-grid [data-product-id="prod_2"] [data-product-action="share"]').click();
  await expect(page.locator('#toast-container')).toContainText('Ctrl+V');
  expect(await app.evaluate(({ clipboard }) => clipboard.has('image/png'))).toBe(true);
  const [url] = await openedUrls(app);
  expect(decodeURIComponent(url!.split('text=')[1]!)).toContain('*Kit de Colorir Reutilizável (4 Peças + Giz)*');

  await page.click('[data-action="copy-catalog"]');
  await expect(page.locator('#toast-container')).toContainText('Lista completa do catálogo copiada');
  expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toContain('*CATÁLOGO — nessadaia Maker 3D*');
});

test('modo vitrine esconde controles internos', async () => {
  const exit = page.locator('button.vitrine-only.sm\\:inline-flex');
  await expect(exit).toBeHidden();
  await fromSettings(page, 'toggle-vitrine');
  await expect(exit).toBeVisible();
  await expect(page.locator('nav[aria-label="Abas principais"]')).toBeHidden();
  await expect(page.locator('#catalog-grid [data-product-action="edit"]').first()).toBeHidden();
  await expect(page.locator('#catalog-grid p', { hasText: 'Interno:' }).first()).toBeHidden();
  await exit.click();
  await expect(page.locator('nav[aria-label="Abas principais"]')).toBeVisible();
});

test('exporta e importa backup compatível com o protótipo web', async () => {
  const backupFile = join(dataDir, 'backup.json');
  await app.evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = (async () => ({ canceled: false, filePath: file })) as typeof dialog.showSaveDialog;
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [file] })) as typeof dialog.showOpenDialog;
  }, backupFile);

  await fromSettings(page, 'export-backup');
  await expect(page.locator('#toast-container')).toContainText('Backup JSON salvo');
  const exported = JSON.parse(readFileSync(backupFile, 'utf-8'));
  expect(exported.products).toHaveLength(4);
  expect(exported.products[0]).toMatchObject({ id: 'prod_1', price: 12, desc: expect.any(String), internal: '35min | 12g PLA' });

  // Simula um backup vindo da versão web com apenas 1 produto
  writeFileSync(backupFile, JSON.stringify({ isDemo: false, products: [exported.products[3]], orders: [], transactions: [] }));
  await fromSettings(page, 'import-backup');
  await page.click('#confirm-ok-btn');
  await expect(page.locator('#toast-container')).toContainText('Backup restaurado com sucesso!');
  await expect(page.locator('#catalog-grid [data-product-id]')).toHaveCount(1);
  await expect(page.locator('#badge-pedidos-abertos')).toHaveText('0');
  await expect(page.locator('#btn-clear-demo')).toBeHidden();
});

test('ao abrir, atualiza o banco da versão 1.0.0 sem perder dados e guarda uma cópia', async () => {
  await app.close();
  rmSync(dataDir, { recursive: true, force: true });
  dataDir = mkdtempSync(join(tmpdir(), 'nessadaia-e2e-'));

  // Banco exatamente como a versão 1.0.0 deixava, com um produto da usuária.
  const v1 = new DatabaseSync(join(dataDir, 'nessadaia.db'));
  initialSchema.up(v1);
  v1.exec(`PRAGMA user_version = 1;
    INSERT INTO app_settings (key, value) VALUES ('initialized', 'true'), ('is_demo', 'false');
    INSERT INTO products (id, name, category, price_cents, description, position)
      VALUES ('p1', 'Vaso Geométrico Sob Medida', 'Decoração', 4590, 'Feito sob medida', 1);`);
  v1.close();

  ({ app, page } = await launch(dataDir));
  await expect(page.locator('#catalog-grid [data-product-id]')).toHaveCount(1);
  await expect(page.locator('#catalog-grid')).toContainText('Vaso Geométrico Sob Medida');
  await expect(page.locator('#catalog-grid')).toContainText('R$ 45,90');
  await app.close();

  expect(readdirSync(join(dataDir, 'backups'))).toEqual([expect.stringMatching(/^pre-migration-.*-v1\.db$/)]);
  const db = new DatabaseSync(join(dataDir, 'nessadaia.db'), { readOnly: true });
  expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: 2 });
  expect(db.prepare('SELECT version FROM schema_migrations ORDER BY version').all()).toEqual([{ version: 1 }, { version: 2 }]);
  db.close();
  expect(readFileSync(join(dataDir, 'logs', 'main.log'), 'utf-8')).toContain('Banco atualizado da versão 1 para 2');

  ({ app, page } = await launch(dataDir)); // reabrir não migra nem copia de novo
  expect(readdirSync(join(dataDir, 'backups'))).toHaveLength(1);
});

test('avisa quando uma nova versão está pronta e some em "Depois"', async () => {
  // Fora do instalador a atualização fica desativada; simulamos o aviso do processo principal.
  expect(await page.evaluate(() => window.nessadaia.updates.status())).toEqual({ state: 'disabled' });
  const announce = (version: string) =>
    app.evaluate(({ BrowserWindow }, v) => {
      BrowserWindow.getAllWindows()[0]!.webContents.send('updates:event:status-changed', { state: 'ready', version: v });
    }, version);
  const banner = page.locator('#update-banner');

  await expect(banner).toBeHidden();
  await announce('1.2.0');
  await expect(banner).toBeVisible();
  await expect(banner).toContainText('Nova versão pronta v1.2.0');

  // "Atualizar agora" passa pelo processo principal, que recusa: aqui não há nada baixado de verdade.
  await banner.getByRole('button', { name: 'Atualizar agora' }).click();
  await expect(page.locator('#toast-container')).toContainText('Nenhuma atualização pronta para instalar.');
  await expect(banner.getByRole('button', { name: 'Atualizar agora' })).toBeEnabled();

  // Não aparece nos prints do Modo Vitrine.
  await fromSettings(page, 'toggle-vitrine');
  await expect(banner).toBeHidden();
  await page.click('button.vitrine-only.sm\\:inline-flex');
  await expect(banner).toBeVisible();

  await banner.getByRole('button', { name: 'Depois' }).click();
  await expect(banner).toBeHidden();
  await announce('1.2.0');
  await expect(banner).toBeHidden(); // já dispensada nesta sessão
  await announce('1.3.0');
  await expect(banner).toContainText('v1.3.0');
});

test('menu de Configurações reúne backup, Modo Vitrine e Sobre', async () => {
  const button = page.locator('#settings-menu-btn');
  const panel = page.locator('#settings-menu-panel');
  // Os botões saíram do topo e da barra do catálogo.
  await expect(page.locator('header [data-action="export-backup"]:visible')).toHaveCount(0);
  await expect(page.locator('#view-catalogo [data-action="toggle-vitrine"]')).toHaveCount(0);
  await expect(panel).toBeHidden();

  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.getByRole('menuitem')).toHaveText([/Exportar Backup/, /Importar Backup/, /Modo Vitrine/, /Sobre o app/]);
  await expect(panel.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(panel.getByRole('menuitem').nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(panel.getByRole('menuitem').last()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute('aria-expanded', 'false');

  await button.click();
  await page.mouse.click(700, 500); // clique fora fecha
  await expect(panel).toBeHidden();

  // Modo Vitrine pode ser ligado de outra aba: volta para o catálogo.
  await page.click('[data-tab="pedidos"]');
  await fromSettings(page, 'toggle-vitrine');
  await expect(panel).toBeHidden();
  await expect(page.locator('#view-catalogo')).toBeVisible();
  await expect(page.locator('nav[aria-label="Abas principais"]')).toBeHidden();
  await expect(page.locator('#settings-menu-btn')).toBeHidden();
  await page.click('button.vitrine-only.sm\\:inline-flex');
  await expect(page.locator('#settings-menu-btn')).toBeVisible();
});

test('Sobre mostra a versão instalada do app', async () => {
  const { version } = JSON.parse(readFileSync(join(PROJECT, 'package.json'), 'utf-8')) as { version: string };
  const modal = page.locator('#modal-about');
  await expect(modal).toBeHidden();

  await fromSettings(page, 'open-about');
  await expect(modal).toBeVisible();
  await expect(page.locator('#about-title')).toHaveText('nessadaia Maker 3D');
  await expect(page.locator('#about-version')).toHaveText(`Versão ${version}`);
  await expect(page.locator('#about-runtime')).toContainText('Electron 45');
  // Fora do instalador a atualização automática fica desligada.
  await expect(page.locator('#about-update-status')).toContainText('desligada');
  await page.screenshot({ path: test.info().outputPath('sobre.png') });

  // A situação acompanha o processo principal enquanto a tela está aberta.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]!.webContents.send('updates:event:status-changed', { state: 'ready', version: '9.9.9' })
  );
  await expect(page.locator('#about-update-status')).toContainText('A versão 9.9.9 já foi baixada');

  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await fromSettings(page, 'open-about');
  await page.click('#about-close-btn');
  await expect(modal).toBeHidden();
  await fromSettings(page, 'open-about');
  await page.mouse.click(10, 10); // fundo escuro
  await expect(modal).toBeHidden();
});
