import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { initialSchema } from '../../src/shared/infrastructure/sqlite/migrations/0001_initial_schema';
import { LEGACY_BRAND_NAME } from '../../src/shared/infrastructure/sqlite/migrations/0011_brand_name';
import { DB_FILE, LEGACY_DB_FILE } from '../../src/shared/infrastructure/LegacyFolders';
import { brl, fromSettings, launch, PROJECT } from './support';

/** Substitui shell.openExternal para capturar os links do WhatsApp sem abrir o navegador. */
async function captureExternalLinks(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { openedUrls: string[] };
    g.openedUrls = [];
    shell.openExternal = async (url: string) => void g.openedUrls.push(url);
  });
}
/** No pedido: digita o nome no campo "Cliente" e escolhe "+ Cadastrar “X” como nova cliente". */
async function newCustomerInOrder(page: Page, name: string, phone = ''): Promise<void> {
  await page.fill('#order-customer-search', name);
  await page.locator('#order-customer-options [role="option"]', { hasText: `Cadastrar “${name}”` }).click();
  await expect(page.locator('#order-new-customer-name')).toHaveValue(name);
  if (phone) await page.fill('#order-new-customer-phone', phone);
}

/** Inclui no pedido um item de descrição livre, com o subtotal em reais. */
async function addFreeItem(page: Page, description: string, reais: string): Promise<void> {
  await page.fill('#order-item-search', description);
  await page.locator('#order-item-options [role="option"]', { hasText: `Incluir “${description}”` }).click();
  await page.locator('#order-items [data-item-key]').last().locator('[data-item-field="amount"]').fill(reais);
}

/** Inclui no pedido um produto do catálogo, buscando pelo nome. */
async function addCatalogItem(page: Page, search: string, productName: string): Promise<void> {
  await page.fill('#order-item-search', search);
  await page.locator('#order-item-options [role="option"]', { hasText: productName }).click();
}

/** "Cobrar / Avisar" do card abre a prévia; "Abrir no WhatsApp" abre a conversa (a prévia continua aberta). */
async function notifyFromCard(page: Page, card: ReturnType<Page['locator']>, stage?: string): Promise<void> {
  await card.locator('[data-order-action="notify"]').click();
  await expect(page.locator('#modal-order-message')).toBeVisible();
  if (stage) await page.selectOption('#order-message-stage', stage);
  await page.click('#order-message-open');
  await expect(page.locator('#order-message-status')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-order-message')).toBeHidden();
}

const openedUrls = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as unknown as { openedUrls: string[] }).openedUrls);

let dataDir: string;
let app: ElectronApplication;
let page: Page;

test.beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'maker-catalog-e2e-'));
  ({ app, page } = await launch(dataDir));
});

test.afterEach(async () => {
  await app?.close();
  rmSync(dataDir, { recursive: true, force: true });
});

test('primeira execução mostra os exemplos e o botão Limpar Exemplos', async () => {
  await expect(page).toHaveTitle(/Maker Catalog/);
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

test('cadastra, renomeia e exclui categorias de produtos; filtros e cadastro de produto acompanham', async () => {
  const modal = page.locator('#modal-product-categories');
  const list = page.locator('#product-categories-list');
  const row = (name: string) => list.locator('li', { hasText: name });
  const filters = page.locator('#catalog-category-filters .cat-filter-btn');
  await expect(filters).toHaveText(['Todas', 'Chaveiros', 'Kits', 'Decoração', 'Utilidades']);

  // Pelo menu de Configurações.
  await fromSettings(page, 'open-product-categories');
  await expect(modal).toBeVisible();
  await expect(list.locator('li')).toHaveCount(4);
  await expect(row('Kits')).toContainText('Padrão');
  await expect(row('Kits')).toContainText('1 produto');
  await expect(row('Kits').locator('[data-category-delete]')).toHaveCount(0);
  await page.fill('#product-category-name', 'Brinquedos');
  await page.press('#product-category-name', 'Enter');
  await expect(page.locator('#toast-container')).toContainText('Categoria "Brinquedos" cadastrada!');
  await page.fill('#product-category-name', 'kits');
  await page.press('#product-category-name', 'Enter');
  await expect(page.locator('#toast-container')).toContainText('Já existe a categoria "Kits".');
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await expect(filters).toHaveText(['Todas', 'Chaveiros', 'Kits', 'Decoração', 'Utilidades', 'Brinquedos']);

  // Pelo atalho dentro do cadastro de produto: a categoria nova já aparece na lista.
  await page.click('[data-action="new-product"]');
  await expect(page.locator('#prod-category')).toHaveValue('Chaveiros');
  await page.click('#product-form [data-action="open-product-categories"]');
  await page.fill('#product-category-name', 'Luminárias');
  await page.press('#product-category-name', 'Enter');
  await expect(row('Luminárias')).toBeVisible();
  await page.keyboard.press('Escape'); // fecha só o cadastro de categorias
  await expect(modal).toBeHidden();
  await expect(page.locator('#modal-product')).toBeVisible();
  await page.fill('#prod-name', 'Pião Colorido');
  await page.selectOption('#prod-category', 'Brinquedos');
  await page.fill('#prod-price', '15');

  // Renomear com o cadastro de produto aberto mantém a categoria escolhida.
  await page.click('#product-form [data-action="open-product-categories"]');
  await row('Brinquedos').locator('[data-category-edit]').click();
  await list.locator('form input').fill('Brinquedos 3D');
  await list.locator('form button[type="submit"]').click();
  await expect(row('Brinquedos 3D')).toBeVisible();
  await page.click('[data-action="close-product-categories"]');
  await expect(page.locator('#prod-category')).toHaveValue('Brinquedos 3D');
  await page.click('#product-form button[type="submit"]');

  const card = page.locator('#catalog-grid [data-product-id]', { hasText: 'Pião Colorido' });
  await expect(card).toContainText('Brinquedos 3D');
  await page.click('.cat-filter-btn[data-cat="Brinquedos 3D"]');
  await expect(page.locator('#catalog-grid [data-product-id]')).toHaveCount(1);

  // Categoria em uso não pode ser excluída; vazia pode, com confirmação.
  await fromSettings(page, 'open-product-categories');
  await expect(row('Brinquedos 3D')).toContainText('1 produto');
  await row('Brinquedos 3D').locator('[data-category-delete]').click();
  await expect(page.locator('#toast-container')).toContainText('A categoria "Brinquedos 3D" tem 1 produto. Mude a categoria deles antes de excluir.');
  await expect(page.locator('#modal-confirm')).toBeHidden();
  await row('Luminárias').locator('[data-category-delete]').click();
  await expect(page.locator('#confirm-message')).toContainText('Excluir a categoria "Luminárias"?');
  await page.click('#confirm-ok-btn');
  await expect(row('Luminárias')).toHaveCount(0);
  await page.click('#product-categories-close-btn');
  await expect(filters).toHaveText(['Todas', 'Chaveiros', 'Kits', 'Decoração', 'Utilidades', 'Brinquedos 3D']);

  // Continua tudo lá depois de reiniciar.
  await app.close();
  ({ app, page } = await launch(dataDir));
  await expect(page.locator('#catalog-category-filters .cat-filter-btn')).toHaveText([
    'Todas',
    'Chaveiros',
    'Kits',
    'Decoração',
    'Utilidades',
    'Brinquedos 3D'
  ]);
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
  await newCustomerInOrder(page, 'Mariana Silva');
  await addCatalogItem(page, 'chaveiro', 'Chaveiro Nome Personalizado 3D');
  const row = page.locator('#order-items [data-item-key]').first();
  await expect(row.locator('[data-item-field="description"]')).toHaveValue('Chaveiro Nome Personalizado 3D');
  await expect(row.locator('[data-item-field="quantity"]')).toBeFocused();
  await row.locator('[data-item-field="quantity"]').fill('3');
  await expect(row.locator('[data-item-field="amount"]')).toHaveValue('36.00');
  expect(brl(await page.locator('#order-total-view').textContent())).toBe('R$ 36,00');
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
  await notifyFromCard(page, page.locator('[data-order-id]', { hasText: 'Camila Andrade' }), 'charge');
  await expect.poll(() => openedUrls(app)).toHaveLength(1);
  const [url] = await openedUrls(app);
  expect(url).toContain('https://api.whatsapp.com/send?phone=5511988887777');
  expect(decodeURIComponent(url!.split('text=')[1]!).replace(/\u00a0/g, ' ')).toContain('*Total:* R$ 76,00 (já pago: R$ 38,00)');
  expect(decodeURIComponent(url!.split('text=')[1]!).replace(/\u00a0/g, ' ')).toContain('*Valor pendente:* R$ 38,00');
});

const orderClients = (page: Page) => page.locator('#orders-list [data-order-id] h3').allTextContents();

test('fila: busca por cliente, produto e telefone, ordem por entrega e limpar filtros', async () => {
  await page.click('[data-tab="pedidos"]');
  // Exemplos: Juliana (atrasado, Pronto), Camila (hoje), Rafael (daqui a 3 dias).
  await expect.poll(() => orderClients(page)).toEqual(['Juliana Mendes', 'Camila Andrade', 'Rafael Costa']);
  await expect(page.locator('#orders-result-info')).toHaveText('3 pedidos · por entrega mais próxima');
  await expect(page.locator('#orders-clear-filters')).toBeHidden();

  await page.fill('#order-search', 'COLORIR');
  await expect.poll(() => orderClients(page)).toEqual(['Camila Andrade']);
  await expect(page.locator('#orders-result-info')).toHaveText('1 pedido com “COLORIR” · por entrega mais próxima');
  await page.fill('#order-search', 'heitor'); // observações
  await expect.poll(() => orderClients(page)).toEqual(['Juliana Mendes']);
  await page.fill('#order-search', '97777'); // telefone sem a máscara
  await expect.poll(() => orderClients(page)).toEqual(['Rafael Costa']);

  await page.fill('#order-search', 'unicórnio azul');
  await expect(page.locator('#orders-list')).toContainText('Nenhum pedido com “unicórnio azul”.');
  await page.click('#orders-list [data-action="clear-order-search"]');
  await expect.poll(() => orderClients(page)).toHaveLength(3);

  await page.selectOption('#filter-order-sort', 'due-desc');
  await expect.poll(() => orderClients(page)).toEqual(['Rafael Costa', 'Camila Andrade', 'Juliana Mendes']);
  await expect(page.locator('#orders-clear-filters')).toBeVisible();

  // Entregue vai para o fim da lista.
  await page.click('#orders-clear-filters');
  await page.locator('[data-order-id]', { hasText: 'Juliana Mendes' }).locator('[data-order-status]').selectOption('Entregue');
  await expect.poll(() => orderClients(page)).toEqual(['Camila Andrade', 'Rafael Costa', 'Juliana Mendes']);

  await page.selectOption('#filter-order-payment', 'Pago Total');
  await page.fill('#order-search', 'camila');
  await expect(page.locator('#orders-list')).toContainText('Nenhum pedido com “camila”.');
  await page.click('#orders-clear-filters');
  await expect(page.locator('#order-search')).toHaveValue('');
  await expect(page.locator('#filter-order-payment')).toHaveValue('Todos');
  await expect.poll(() => orderClients(page)).toHaveLength(3);
});

test('orçamento sem data fica com prazo "A Definir" no card e no WhatsApp', async () => {
  await captureExternalLinks(app);
  await page.click('[data-tab="pedidos"]');
  await expect(page.locator('#stat-orders-urgent')).toHaveText('2');

  await page.click('[data-action="new-order"]');
  await expect(page.locator('#order-due-tbd')).not.toBeChecked();
  await newCustomerInOrder(page, 'Paula Reis');
  await addFreeItem(page, 'Luminária Lua 15 cm', '90');
  await page.selectOption('#order-status', 'Orçamento'); // pedido novo, data intocada: marca "A definir"
  await expect(page.locator('#order-due-tbd')).toBeChecked();
  await expect(page.locator('#order-due')).toBeHidden();
  await expect(page.locator('#order-due-tbd-box')).toHaveText('A Definir');
  await page.click('#order-form button[type="submit"]');

  const card = page.locator('[data-order-id]', { hasText: 'Paula Reis' });
  await expect(card.locator('[data-due-tbd]')).toHaveText('📅 Entrega: A Definir');
  await expect(page.locator('#stat-orders-urgent')).toHaveText('2');
  await expect.poll(() => orderClients(page)).toEqual(['Juliana Mendes', 'Camila Andrade', 'Rafael Costa', 'Paula Reis']);

  // Paula está sem WhatsApp: a prévia mostra o texto, mas não abre a conversa (dá para copiar).
  await card.locator('[data-order-action="notify"]').click();
  await expect(page.locator('#order-message-text')).toHaveValue(/\*Previsão\/Prazo:\* A Definir/);
  await expect(page.locator('#order-message-open')).toBeDisabled();
  await page.keyboard.press('Escape');

  // Ao combinar a data, desmarca "A definir" e informa o prazo.
  await card.locator('[data-order-action="edit"]').click();
  await expect(page.locator('#order-due-tbd')).toBeChecked();
  await page.uncheck('#order-due-tbd');
  await expect(page.locator('#order-due')).toBeVisible();
  await page.fill('#order-due', '2030-01-15');
  await page.click('#order-form button[type="submit"]');
  await expect(card).toContainText('Entrega: 15/01/2030');
  await expect(card.locator('[data-due-tbd]')).toHaveCount(0);
});

test('corretor em português e menu do botão direito com as ações de edição', async () => {
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.session.getSpellCheckerLanguages())).toEqual(['pt-BR']);

  // Captura o menu em vez de abri-lo (o menu nativo fica fora da página).
  await app.evaluate(({ Menu }) => {
    const g = globalThis as unknown as { menus: string[][] };
    g.menus = [];
    Menu.buildFromTemplate = ((template: { label?: string; type?: string }[]) => {
      g.menus.push(template.map((i) => (i.type === 'separator' ? '---' : i.label ?? '')));
      return { popup: () => undefined };
    }) as unknown as typeof Menu.buildFromTemplate;
  });
  const menus = () => app.evaluate(() => (globalThis as unknown as { menus: string[][] }).menus);

  await page.click('[data-tab="pedidos"]');
  await page.click('[data-action="new-order"]');
  await page.click('#order-notes', { button: 'right' });
  await expect.poll(menus).toEqual([['Desfazer', 'Refazer', '---', 'Recortar', 'Copiar', 'Colar', '---', 'Selecionar tudo']]);

  await expect(page.locator('#order-notes')).not.toHaveAttribute('spellcheck', 'false');
  await expect(page.locator('#order-customer-search')).toHaveAttribute('spellcheck', 'false');
  await expect(page.locator('#customer-name')).toHaveAttribute('spellcheck', 'false');
  await expect(page.locator('#customer-address')).not.toHaveAttribute('spellcheck', 'false');
  await expect(page.locator('#order-search')).toHaveAttribute('spellcheck', 'false');
});

const customerNames = (page: Page) => page.locator('#customers-list [data-customer-name]').allTextContents();

test('clientes: cadastra pela aba, avisa telefone repetido, busca, copia o endereço e abre o WhatsApp', async () => {
  await captureExternalLinks(app);
  await page.click('[data-tab="clientes"]');
  await expect.poll(() => customerNames(page)).toEqual(['Camila Andrade', 'Juliana Mendes', 'Rafael Costa']);
  await expect(page.locator('#customers-summary')).toHaveText('3 clientes cadastradas · 3 com pedido em aberto');

  await page.click('[data-action="new-customer"]');
  await page.fill('#customer-name', 'Mariana Silva');
  await page.fill('#customer-phone', '(11) 98888-7777'); // o mesmo da Camila
  await expect(page.locator('#customer-phone-warning')).toContainText('já está cadastrado para Camila Andrade');
  await page.fill('#customer-phone', '11 99999-8888');
  await expect(page.locator('#customer-phone-warning')).toBeHidden();
  await page.fill('#customer-address', 'Rua das Acácias, 120 - Jd. Primavera');
  await page.click('#customer-form button[type="submit"]');
  await expect(page.locator('#modal-customer')).toBeHidden();

  const mariana = page.locator('[data-customer-id]', { hasText: 'Mariana Silva' });
  await expect(mariana).toContainText('(11) 99999-8888');
  await expect(mariana).toContainText('Sem pedidos');
  await expect(mariana.locator('[data-customer-action="orders"]')).toBeDisabled();

  await page.fill('#customer-search', 'primavera');
  await expect.poll(() => customerNames(page)).toEqual(['Mariana Silva']);
  await page.fill('#customer-search', '99999');
  await expect.poll(() => customerNames(page)).toEqual(['Mariana Silva']);
  await page.fill('#customer-search', '');

  await mariana.locator('[data-customer-action="copy-address"]').click();
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe('Rua das Acácias, 120 - Jd. Primavera');
  await mariana.locator('[data-customer-action="whatsapp"]').click();
  await expect.poll(() => openedUrls(app)).toEqual(['https://api.whatsapp.com/send?phone=5511999998888&text=']);

  // Excluir: só sem pedidos.
  const camilaDelete = page.locator('[data-customer-id]', { hasText: 'Camila Andrade' }).locator('[data-customer-action="delete"]');
  await expect(camilaDelete).toHaveAttribute('aria-disabled', 'true');
  await camilaDelete.click({ force: true }); // esmaecida, mas o clique explica por que não exclui
  await expect(page.locator('#toast-container')).toContainText('A cliente Camila Andrade tem 1 pedido.');
  await mariana.locator('[data-customer-action="delete"]').click();
  await page.click('#confirm-ok-btn');
  await expect.poll(() => customerNames(page)).toEqual(['Camila Andrade', 'Juliana Mendes', 'Rafael Costa']);
});

test('pedido com cliente nova pelo campo Cliente; a busca acha as cadastradas pelo teclado', async () => {
  await page.click('[data-tab="pedidos"]');
  await page.click('[data-action="new-order"]');
  await addFreeItem(page, 'Vaso', '45');
  await page.click('#order-form button[type="submit"]');
  await expect(page.locator('#toast-container')).toContainText('Escolha a cliente do pedido ou cadastre uma nova.');

  // O campo Cliente busca só nome e telefone: "vila" está só no endereço da Camila.
  await page.fill('#order-customer-search', 'vila');
  await expect(page.locator('#order-customer-options [role="option"]')).toHaveText(['+ Cadastrar “vila” como nova cliente']);

  // Cliente já cadastrada, pelo teclado: busca sem acento, seta e Enter.
  await page.fill('#order-customer-search', 'julia');
  await expect(page.locator('#order-customer-options [role="option"]').first()).toContainText('Juliana Mendes');
  await expect(page.locator('#order-customer-options')).toContainText('(11) 96666-5555 · 1 pedido');
  await page.press('#order-customer-search', 'Enter');
  await expect(page.locator('#order-customer-summary')).toBeVisible();
  await expect(page.locator('#order-customer-name')).toHaveText('Juliana Mendes');
  await expect(page.locator('#order-customer-address')).toContainText('Retira no ateliê');

  // Trocar por uma cliente nova, com WhatsApp e endereço.
  await page.click('#order-customer-summary [data-action="change-order-customer"]');
  await newCustomerInOrder(page, 'Paula Reis', '(11) 98888-7777'); // o número da Camila
  await expect(page.locator('#order-new-customer-warning')).toContainText('já está cadastrado para Camila Andrade');
  // Com o bloco de cliente nova e o aviso, o modal passa da tela: o topo continua alcançável.
  await page.locator('#modal-order').evaluate((el) => (el.scrollTop = 0));
  expect((await page.locator('#modal-order-title').boundingBox())!.y).toBeGreaterThanOrEqual(0);
  await page.fill('#order-new-customer-phone', '(21) 98888-7777');
  await page.fill('#order-new-customer-address', 'Retira no ateliê');
  await page.click('#order-form button[type="submit"]');

  const card = page.locator('[data-order-id]', { hasText: 'Paula Reis' });
  await expect(card).toContainText('Vaso');
  await page.click('[data-tab="clientes"]');
  const paula = page.locator('[data-customer-id]', { hasText: 'Paula Reis' });
  await expect(paula).toContainText('(21) 98888-7777');
  await expect(paula).toContainText('1 pedido');
  await expect(paula).toContainText('1 em aberto');
});

test('editar o telefone da cliente por cima do pedido muda o WhatsApp de todos os pedidos dela', async () => {
  await captureExternalLinks(app);
  await page.click('[data-tab="clientes"]');
  // Mais um pedido da Camila, pelo atalho "+ Pedido" do card.
  await page.locator('[data-customer-id]', { hasText: 'Camila Andrade' }).locator('[data-customer-action="new-order"]').click();
  await expect(page.locator('#modal-order')).toBeVisible();
  await expect(page.locator('#order-customer-name')).toHaveText('Camila Andrade');
  await addFreeItem(page, 'Luminária Lua', '32');
  await page.click('#order-form button[type="submit"]');

  await page.click('[data-tab="pedidos"]');
  await page.locator('[data-order-id]', { hasText: 'Luminária Lua' }).locator('[data-order-action="edit"]').click();
  await page.click('[data-action="edit-order-customer"]');
  await expect(page.locator('#modal-customer')).toBeVisible();
  await expect(page.locator('#customer-phone')).toHaveValue('(11) 98888-7777');

  // Esc fecha só o cadastro da cliente; o pedido continua aberto.
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-customer')).toBeHidden();
  await expect(page.locator('#modal-order')).toBeVisible();

  await page.click('[data-action="edit-order-customer"]');
  await page.fill('#customer-phone', '(11) 91234-5678');
  await page.click('#customer-form button[type="submit"]');
  await expect(page.locator('#order-customer-phone')).toHaveText('(11) 91234-5678');
  await page.click('#order-form button[type="submit"]');

  for (const item of ['Luminária Lua', 'Kit de Colorir']) {
    await notifyFromCard(page, page.locator('[data-order-id]', { hasText: item }));
  }
  await expect.poll(() => openedUrls(app)).toHaveLength(2);
  for (const url of await openedUrls(app)) expect(url).toContain('phone=5511912345678');
});

test('"Ver pedidos" abre a fila só com os pedidos da cliente, inclusive os entregues', async () => {
  await page.click('[data-tab="pedidos"]');
  await page.locator('[data-order-id]', { hasText: 'Rafael Costa' }).locator('[data-order-status]').selectOption('Entregue');
  await page.selectOption('#filter-order-status', 'Ativos');
  await page.click('[data-tab="clientes"]');
  await page.locator('[data-customer-id]', { hasText: 'Rafael Costa' }).locator('[data-customer-action="orders"]').click();

  await expect(page.locator('#view-pedidos')).toBeVisible();
  await expect(page.locator('#orders-customer-filter')).toHaveText(/Cliente: Rafael Costa/);
  await expect(page.locator('#filter-order-status')).toHaveValue('Todos');
  await expect.poll(() => orderClients(page)).toEqual(['Rafael Costa']);

  await page.click('#orders-customer-filter-clear');
  await expect(page.locator('#orders-customer-filter')).toBeHidden();
  await expect.poll(() => orderClients(page)).toHaveLength(3);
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

test('cadastra, renomeia e exclui categorias financeiras; as padrão ficam protegidas', async () => {
  const modal = page.locator('#modal-cash-categories');
  const list = page.locator('#cash-categories-list');
  const row = (name: string) => list.locator('li', { hasText: name });

  // Abre pelo atalho do lançamento rápido, já na aba do tipo marcado (Saída).
  await page.click('[data-tab="caixa"]');
  await page.click('label:has(input[value="saida"])');
  await page.click('#tx-form [data-action="open-cash-categories"]');
  await expect(modal).toBeVisible();
  await expect(page.locator('input[name="category-type"][value="saida"]')).toBeChecked();
  await expect(list.locator('li')).toHaveCount(4);
  await expect(row('Filamento PLA/PETG')).toContainText('Padrão');
  await expect(row('Filamento PLA/PETG')).toContainText('1 lançamento');
  await expect(row('Filamento PLA/PETG').locator('[data-category-delete]')).toHaveCount(0);

  await page.fill('#cash-category-name', 'Frete');
  await page.click('#cash-category-form button[type="submit"]');
  await expect(page.locator('#toast-container')).toContainText('Categoria "Frete" cadastrada!');
  await expect(list.locator('li')).toHaveCount(5);
  await page.fill('#cash-category-name', 'energia / outros');
  await page.press('#cash-category-name', 'Enter');
  await expect(page.locator('#toast-container')).toContainText('Já existe a categoria de saída "Energia / Outros"');

  // A nova categoria já aparece no lançamento rápido.
  await page.click('#cash-categories-close-btn');
  await expect(modal).toBeHidden();
  await expect(page.locator('#tx-category option')).toHaveCount(5);
  await page.selectOption('#tx-category', 'Frete');
  await page.fill('#tx-desc', 'Sedex cliente');
  await page.fill('#tx-amount', '22.90');
  await page.click('#tx-form button[type="submit"]');
  await expect(page.locator('#cash-history-tbody tr', { hasText: 'Sedex cliente' })).toContainText('Frete');

  // Renomear leva os lançamentos junto; Esc cancela a edição sem fechar o cadastro.
  await fromSettings(page, 'open-cash-categories');
  await page.click('label:has(input[name="category-type"][value="saida"])');
  await row('Frete').locator('[data-category-edit]').click();
  await page.keyboard.press('Escape');
  await expect(modal).toBeVisible();
  await row('Frete').locator('[data-category-edit]').click();
  await expect(list.locator('li:has(form)')).toContainText('1 lançamento também passará a usar o novo nome.');
  await expect(list.locator('form input')).toHaveValue('Frete');
  await list.locator('form input').fill('Frete / Correios');
  await list.locator('form button[type="submit"]').click();
  await expect(row('Frete / Correios')).toContainText('1 lançamento');
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await expect(page.locator('#cash-history-tbody tr', { hasText: 'Sedex cliente' })).toContainText('Frete / Correios');

  // Categorias de entrada ficam na outra aba.
  await fromSettings(page, 'open-cash-categories');
  await page.click('label:has(input[name="category-type"][value="entrada"])');
  await expect(list.locator('li')).toHaveCount(3);
  await page.fill('#cash-category-name', 'Aulas de Modelagem');
  await page.click('#cash-category-form button[type="submit"]');
  await expect(row('Aulas de Modelagem')).toBeVisible();

  // Excluir pede confirmação; Esc fecha só a confirmação.
  await page.click('label:has(input[name="category-type"][value="saida"])');
  await row('Frete / Correios').locator('[data-category-delete]').click();
  await expect(page.locator('#confirm-message')).toContainText('1 lançamento continua no histórico com este nome.');
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal-confirm')).toBeHidden();
  await expect(modal).toBeVisible();
  await row('Frete / Correios').locator('[data-category-delete]').click();
  await page.click('#confirm-ok-btn');
  await expect(list.locator('li')).toHaveCount(4);
  await page.click('[data-action="close-cash-categories"]');
  await expect(page.locator('#tx-category option')).toHaveCount(4);
  await expect(page.locator('#cash-history-tbody tr', { hasText: 'Sedex cliente' })).toContainText('Frete / Correios');

  // As categorias continuam depois de reiniciar.
  await app.close();
  ({ app, page } = await launch(dataDir));
  await page.click('[data-tab="caixa"]');
  await expect(page.locator('#tx-category option', { hasText: 'Aulas de Modelagem' })).toHaveCount(1);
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
  // Sem nome do ateliê, o título fica só "CATÁLOGO".
  expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toMatch(/^🛍️ \*CATÁLOGO\* 🛍️\n/);
});

test('nome do ateliê: configurado nos Dados do ateliê, vai para o cabeçalho, a vitrine e o texto do catálogo', async () => {
  await expect(page.locator('#app-brand-title')).toHaveText('Maker Catalog');
  await expect(page.locator('#vitrine-brand')).toHaveText('Nosso catálogo', { useInnerText: false });

  await fromSettings(page, 'open-atelier');
  await page.fill('#atelier-brand-name', '  Ateliê   Exemplo 3D ');
  await page.click('#atelier-form button[type="submit"]');
  await expect(page.locator('#modal-atelier')).toBeHidden();

  await expect(page.locator('#app-brand-title')).toHaveText('Ateliê Exemplo 3D');
  await expect(page.locator('#app-brand-subtitle')).toHaveText('Maker Catalog · Gestão, Pedidos & Catálogo Inteligente');
  await expect(page.locator('#vitrine-brand')).toHaveText('Ateliê Exemplo 3D', { useInnerText: false });
  expect(await page.evaluate(() => window.makerCatalog.atelier.profile())).toMatchObject({ brandName: 'Ateliê Exemplo 3D', pixName: 'ATELIE EXEMPLO 3D' });

  await app.evaluate(({ clipboard }) => clipboard.clear());
  await page.click('[data-action="copy-catalog"]');
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toContain('*CATÁLOGO — Ateliê Exemplo 3D*');
  await expect(page).toHaveTitle(/Maker Catalog/); // o nome do app não muda

  // Apagar o nome volta ao nome do app no cabeçalho e ao "Nosso catálogo" na vitrine.
  await fromSettings(page, 'open-atelier');
  await expect(page.locator('#atelier-brand-name')).toHaveValue('Ateliê Exemplo 3D');
  await page.fill('#atelier-brand-name', '');
  await page.click('#atelier-form button[type="submit"]');
  await expect(page.locator('#app-brand-title')).toHaveText('Maker Catalog');
  await expect(page.locator('#vitrine-brand')).toHaveText('Nosso catálogo', { useInnerText: false });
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
  expect(exported.products[0]).toMatchObject({ id: 'prod_1', price: 12, desc: expect.any(String), internal: '35min | 12g PLA', tags: ['Lembrancinha', 'Aniversário'] });

  // Simula um backup vindo da versão web com apenas 1 produto
  writeFileSync(backupFile, JSON.stringify({ isDemo: false, products: [exported.products[3]], orders: [], transactions: [] }));
  await fromSettings(page, 'import-backup');
  await page.click('#confirm-ok-btn');
  await expect(page.locator('#toast-container')).toContainText('Backup restaurado com sucesso!');
  await expect(page.locator('#catalog-grid [data-product-id]')).toHaveCount(1);
  await expect(page.locator('#badge-pedidos-abertos')).toHaveText('0');
  await expect(page.locator('#btn-clear-demo')).toBeHidden();
});

test('ao abrir, atualiza o banco da versão 1.0.0 (com o nome de arquivo antigo) sem perder dados e guarda uma cópia', async () => {
  await app.close();
  rmSync(dataDir, { recursive: true, force: true });
  dataDir = mkdtempSync(join(tmpdir(), 'maker-catalog-e2e-'));

  // Banco exatamente como a versão 1.0.0 deixava (até a 1.10.0 o arquivo era "nessadaia.db"), com um produto da usuária.
  const v1 = new DatabaseSync(join(dataDir, LEGACY_DB_FILE));
  initialSchema.up(v1);
  v1.exec(`PRAGMA user_version = 1;
    INSERT INTO app_settings (key, value) VALUES ('initialized', 'true'), ('is_demo', 'false');
    INSERT INTO products (id, name, category, price_cents, description, position)
      VALUES ('p1', 'Vaso Geométrico Sob Medida', 'Decoração', 4590, 'Feito sob medida', 1);
    INSERT INTO orders (id, client, phone, item, quantity, total_cents, due_date, production_status, payment_status, notes, position)
      VALUES ('o1', 'Luana Prado', '11955554444', 'Vaso Geométrico Sob Medida', 1, 4590, '2026-12-20', 'Imprimindo', 'Sinal 50% Pago', '', 1);`);
  v1.close();

  ({ app, page } = await launch(dataDir));
  await expect(page.locator('#catalog-grid [data-product-id]')).toHaveCount(1);
  await expect(page.locator('#catalog-grid')).toContainText('Vaso Geométrico Sob Medida');
  await expect(page.locator('#catalog-grid')).toContainText('R$ 45,90');
  await page.click('[data-tab="pedidos"]');
  await expect(page.locator('[data-order-id="o1"]')).toContainText('Entrega: 20/12/2026');
  await expect(page.locator('[data-order-id="o1"]')).toContainText('Luana Prado');
  // O pedido antigo vira um item; o "Sinal 50% Pago" vira metade do total recebida.
  await expect(page.locator('[data-order-id="o1"] [data-order-items]')).toHaveText('1x Vaso Geométrico Sob Medida');
  await expect(page.locator('[data-order-id="o1"] [data-order-payment]')).toHaveText('Sinal Pago');
  expect(brl(await page.locator('[data-order-id="o1"] [data-order-pending]').textContent())).toBe('falta R$ 22,95');
  await page.click('[data-tab="clientes"]');
  const luana = page.locator('[data-customer-id]', { hasText: 'Luana Prado' });
  await expect(luana).toContainText('(11) 95555-4444');
  await expect(luana).toContainText('1 pedido');
  await app.close();

  expect(readdirSync(join(dataDir, 'backups'))).toEqual([expect.stringMatching(/^pre-migration-.*-v1\.db$/)]);
  // O arquivo antigo virou maker-catalog.db (nada sobrou com o nome antigo).
  expect(existsSync(join(dataDir, LEGACY_DB_FILE))).toBe(false);
  const db = new DatabaseSync(join(dataDir, DB_FILE), { readOnly: true });
  expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: 11 });
  expect(db.prepare('SELECT version FROM schema_migrations ORDER BY version').all()).toEqual([
    { version: 1 },
    { version: 2 },
    { version: 3 },
    { version: 4 },
    { version: 5 },
    { version: 6 },
    { version: 7 },
    { version: 8 },
    { version: 9 },
    { version: 10 },
    { version: 11 }
  ]);
  // Quem já usava o app continua com o nome do ateliê nas mensagens.
  const profile = db.prepare("SELECT value FROM app_settings WHERE key = 'atelier_profile'").get() as { value: string };
  expect(JSON.parse(profile.value)).toEqual({ brandName: LEGACY_BRAND_NAME });
  // A linha do tempo começa vazia num banco antigo.
  expect(db.prepare('SELECT COUNT(*) AS n FROM order_events').get()).toEqual({ n: 0 });
  expect(db.prepare('SELECT COUNT(*) AS n FROM cash_categories WHERE is_default = 1').get()).toEqual({ n: 7 });
  expect(db.prepare('SELECT COUNT(*) AS n FROM product_categories WHERE is_default = 1').get()).toEqual({ n: 4 });
  db.close();
  expect(readFileSync(join(dataDir, 'logs', 'main.log'), 'utf-8')).toContain('Banco atualizado da versão 1 para 11');

  ({ app, page } = await launch(dataDir)); // reabrir não migra nem copia de novo
  expect(readdirSync(join(dataDir, 'backups'))).toHaveLength(1);
});

test('avisa quando uma nova versão está pronta e some em "Depois"', async () => {
  // Fora do instalador a atualização fica desativada; simulamos o aviso do processo principal.
  expect(await page.evaluate(() => window.makerCatalog.updates.status())).toEqual({ state: 'disabled' });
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

test('menu de Configurações reúne backup, Modo Vitrine, Dados do ateliê e Sobre', async () => {
  const button = page.locator('#settings-menu-btn');
  const panel = page.locator('#settings-menu-panel');
  // Os botões saíram do topo e da barra do catálogo.
  await expect(page.locator('header [data-action="export-backup"]:visible')).toHaveCount(0);
  await expect(page.locator('#view-catalogo [data-action="toggle-vitrine"]')).toHaveCount(0);
  await expect(panel).toBeHidden();

  await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(panel.getByRole('menuitem')).toHaveText([
    /Exportar Backup/,
    /Importar Backup/,
    /Modo Vitrine/,
    /Categorias de Produtos/,
    /Etiquetas de Produtos/,
    /Categorias Financeiras/,
    /Dados do ateliê/,
    /Sobre o app/
  ]);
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
  await expect(page.locator('#about-title')).toHaveText('Maker Catalog');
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

test('pedido com vários itens: sinal, "+ Item" depois e receber o restante no caixa', async () => {
  await page.click('[data-tab="pedidos"]');
  await page.click('[data-action="new-order"]');
  await newCustomerInOrder(page, 'Bruna Lima');
  // Um item do catálogo e um de descrição livre.
  await addCatalogItem(page, 'topo', 'Topo de Bolo Temático Personalizado');
  await addFreeItem(page, 'Chaveiro de brinde', '38');
  const rows = page.locator('#order-items [data-item-key]');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Catálogo: R$ 32,00 cada');
  await expect(rows.last()).toContainText('Descrição livre');
  // Desconto no topo: o subtotal à mão fica marcado.
  await rows.first().locator('[data-item-field="quantity"]').fill('2');
  await expect(rows.first().locator('[data-item-field="amount"]')).toHaveValue('64.00'); // preço × quantidade
  await rows.first().locator('[data-item-field="amount"]').fill('30');
  await expect(rows.first()).toContainText('Valor alterado à mão (catálogo: R$ 64,00)');
  await expect(rows.first().locator('[data-item-field="amount"]')).toHaveClass(/bg-amber-50/);
  await expect(rows.first().locator('[data-item-field="amount"]')).not.toHaveClass(/bg-white/);
  await rows.first().locator('[data-item-field="quantity"]').fill('3');
  await expect(rows.first().locator('[data-item-field="amount"]')).toHaveValue('30'); // à mão: não recalcula
  await rows.first().locator('[data-item-field="quantity"]').fill('2');
  await rows.first().locator('[data-item-field="amount"]').fill('32');
  expect(brl(await page.locator('#order-total-view').textContent())).toBe('R$ 70,00');

  // Sinal de 50%.
  await page.click('[data-paid-shortcut="50"]');
  await expect(page.locator('#order-paid')).toHaveValue('35.00');
  expect(brl(await page.locator('#order-pending-view').textContent())).toBe('R$ 35,00');
  await expect(page.locator('#order-payment-view')).toHaveText('Sinal Pago');
  await page.click('#order-form button[type="submit"]');
  await expect(page.locator('#confirm-message')).toContainText('R$ 35,00 recebidos de Bruna Lima');
  await page.click('#confirm-ok-btn');
  await expect(page.locator('#toast-container')).toContainText('Entrada registrada no Fluxo de Caixa!');

  const card = page.locator('[data-order-id]', { hasText: 'Bruna Lima' });
  await expect(card.locator('[data-order-items] li')).toHaveCount(2);
  await expect(card.locator('[data-order-payment]')).toHaveText('Sinal Pago');
  expect(brl(await card.locator('[data-order-pending]').textContent())).toBe('falta R$ 35,00');

  // Dias depois: "+ Item" no card, R$ 25 a mais.
  await card.locator('[data-order-action="add-item"]').click();
  await expect(page.locator('#order-item-search')).toBeFocused();
  // Texto digitado sem escolher a opção não some calado ao salvar.
  await page.fill('#order-item-search', 'Chaveiro extra');
  await page.click('#order-form button[type="submit"]');
  await expect(page.locator('#toast-container')).toContainText('Escolha o item na lista');
  await expect(page.locator('#modal-order')).toBeVisible();
  await addFreeItem(page, 'Chaveiro extra', '25');
  await expect(rows.last()).toContainText('incluído hoje');
  expect(brl(await page.locator('#order-total-view').textContent())).toBe('R$ 95,00');
  expect(brl(await page.locator('#order-pending-view').textContent())).toBe('R$ 60,00');
  await page.click('#order-form button[type="submit"]');
  await expect(page.locator('#modal-confirm')).toBeHidden(); // recebido não mudou: não oferece o caixa
  await expect(card.locator('[data-order-items] li')).toHaveCount(3);
  expect(brl(await card.locator('[data-order-pending]').textContent())).toBe('falta R$ 60,00');

  // Receber o restante pelo card.
  await card.locator('[data-order-action="paid"]').click();
  await expect(page.locator('#confirm-message')).toContainText('R$ 60,00');
  await page.click('#confirm-ok-btn');
  await expect(card).toContainText('Pagamento Quitado');
  await expect(card.locator('[data-order-payment]')).toHaveText('Pago Total');

  await page.click('[data-tab="caixa"]');
  await expect(page.locator('#cash-history-tbody')).toContainText('Pedido: Bruna Lima (2x Topo de Bolo Temático Personalizado, 1x Chaveiro de brinde)');
  await expect(page.locator('#cash-history-tbody')).toContainText('Pedido: Bruna Lima (2x Topo de Bolo Temático Personalizado, 1x Chaveiro de brinde, 1x Chaveiro extra)');
});

test('brinde de R$ 0,00 fica Pendente, sem "Receber" nem "Quitado"', async () => {
  await page.click('[data-tab="pedidos"]');
  await page.click('[data-action="new-order"]');
  await newCustomerInOrder(page, 'Lia Souza');
  await addFreeItem(page, 'Chaveiro de brinde', '0');
  await expect(page.locator('#order-payment-view')).toHaveText('Pendente');
  await expect(page.locator('#order-pending-view')).toHaveClass(/text-slate-600/);
  await page.click('#order-form button[type="submit"]');
  const card = page.locator('[data-order-id]', { hasText: 'Lia Souza' });
  await expect(card.locator('[data-order-payment]')).toHaveText('Pendente');
  await expect(card.locator('[data-order-action="paid"]')).toHaveCount(0);
  await expect(card).not.toContainText('Pagamento Quitado');
});

test('pedido entregue trava os itens; voltar o status libera', async () => {
  await page.click('[data-tab="pedidos"]');
  const card = page.locator('[data-order-id]', { hasText: 'Juliana Mendes' });
  await card.locator('[data-order-status]').selectOption('Entregue');
  await expect(card.locator('[data-order-action="add-item"]')).toHaveCount(0);
  await card.locator('[data-order-action="edit"]').click();
  await expect(page.locator('#order-items-locked')).toBeVisible();
  await expect(page.locator('#order-item-add')).toBeHidden();
  await expect(page.locator('#order-items [data-item-field="description"]')).toBeDisabled();
  await expect(page.locator('#order-paid')).toBeFocused();
  await page.selectOption('#order-status', 'Pronto');
  await expect(page.locator('#order-item-add')).toBeVisible();
  await expect(page.locator('#order-items [data-item-field="description"]')).toBeEnabled();
});
